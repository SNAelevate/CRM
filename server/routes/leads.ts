import { Router } from 'express';
import { wrap } from '../lib/wrap.ts';
import { all, get, json, update } from '../db/index.ts';
import { requireStaff } from '../lib/auth.ts';
import { audit, emit, logActivity } from '../lib/events.ts';
import { iso } from '../lib/time.ts';
import { uid } from '../lib/ids.ts';
import { insert } from '../db/index.ts';
import { buildSnapshot } from '../lib/snapshot.ts';
import { coachDeal, rollUpForecast, STAGES, stageDef, sequenceById } from '../ai/salesAgent.ts';
import { draftReply } from '../ai/agent.ts';
import { fire } from '../automation/engine.ts';

export const leadsRouter = Router();
leadsRouter.use(requireStaff);

const hydrate = (row: any) => ({
  ...row,
  products: json<string[]>(row.products, []),
  tags: json<string[]>(row.tags, []),
});

/* ── list / filter ────────────────────────────────────────────────────────── */

leadsRouter.get('/', (req, res) => {
  const { stage, owner, channel, region, status, q, priority } = req.query as Record<string, string>;
  const where: string[] = [];
  const params: unknown[] = [];
  if (stage) { where.push('l.stage = ?'); params.push(stage); }
  if (owner) { where.push('l.owner_id = ?'); params.push(owner); }
  if (channel) { where.push('l.channel = ?'); params.push(channel); }
  if (region) { where.push('l.region = ?'); params.push(region); }
  if (status) { where.push('l.status = ?'); params.push(status); }
  if (priority) { where.push('l.priority = ?'); params.push(priority); }
  if (q) {
    where.push('(l.company LIKE ? OR l.contact_name LIKE ? OR l.ref LIKE ? OR l.subject LIKE ? OR l.country LIKE ?)');
    const like = `%${q}%`;
    params.push(like, like, like, like, like);
  }
  const sql = `
    SELECT l.*, u.name AS owner_name, u.initials AS owner_initials, a.tier AS account_tier,
           a.registration_status, (SELECT COUNT(*) FROM messages m WHERE m.lead_id = l.id) AS message_count
      FROM leads l
      LEFT JOIN users u ON u.id = l.owner_id
      LEFT JOIN accounts a ON a.id = l.account_id
     ${where.length ? `WHERE ${where.join(' AND ')}` : ''}
     ORDER BY CASE l.priority WHEN 'high' THEN 0 WHEN 'normal' THEN 1 ELSE 2 END,
              l.last_activity_at DESC`;
  res.json({ leads: all(sql, ...params).map(hydrate) });
});

/* ── pipeline board, coached ──────────────────────────────────────────────── */

leadsRouter.get('/board', (_req, res) => {
  const leads = all<any>(
    `SELECT l.*, u.name AS owner_name, u.initials AS owner_initials, a.tier AS account_tier
       FROM leads l LEFT JOIN users u ON u.id = l.owner_id LEFT JOIN accounts a ON a.id = l.account_id
      WHERE l.status = 'open' OR l.closed_at > datetime('now','-30 day')
      ORDER BY l.value_usd DESC`,
  ).map(hydrate);

  const coached = leads.map((l) => {
    const snap = buildSnapshot(l.id);
    const coaching = snap ? coachDeal(snap) : null;
    return { ...l, coaching };
  });

  const columns = STAGES.map((s) => {
    const items = coached.filter((l) => l.stage === s.id);
    return {
      ...s,
      count: items.length,
      valueUsd: items.reduce((t, l) => t + Number(l.value_usd ?? 0), 0),
      weightedUsd: items.reduce((t, l) => t + Number(l.coaching?.weightedUsd ?? 0), 0),
      leads: items,
    };
  });

  const forecast = rollUpForecast(
    coached.filter((l) => l.status === 'open' && l.coaching).map((l) => ({ coaching: l.coaching!, valueUsd: Number(l.value_usd ?? 0) })),
  );

  res.json({ columns, forecast });
});

/* ── coaching digest across the whole pipeline ────────────────────────────── */

leadsRouter.get('/coaching', (_req, res) => {
  const leads = all<any>(
    `SELECT l.*, u.name AS owner_name, u.initials AS owner_initials
       FROM leads l LEFT JOIN users u ON u.id = l.owner_id WHERE l.status = 'open'`,
  ).map(hydrate);

  const rows = leads
    .map((l) => {
      const snap = buildSnapshot(l.id);
      if (!snap) return null;
      const coaching = coachDeal(snap);
      return {
        id: l.id, ref: l.ref, company: l.company, country: l.country, stage: l.stage,
        owner_name: l.owner_name, owner_initials: l.owner_initials,
        value_usd: Number(l.value_usd ?? 0), next_action: l.next_action, next_action_at: l.next_action_at,
        coaching,
      };
    })
    .filter(Boolean) as Array<{ coaching: ReturnType<typeof coachDeal>; value_usd: number } & Record<string, unknown>>;

  const atRisk = rows.filter((r) => r.coaching.risks.length).sort((a, b) => b.value_usd - a.value_usd);
  const stalled = rows.filter((r) => r.coaching.stalled);
  const actionsToday = rows
    .flatMap((r) => r.coaching.actions.slice(0, 1).map((a) => ({ ...a, ref: r.ref, company: r.company, id: r.id, valueUsd: r.value_usd, score: r.coaching.score })))
    .sort((a, b) => b.valueUsd - a.valueUsd)
    .slice(0, 12);

  res.json({
    deals: rows.sort((a, b) => b.coaching.score - a.coaching.score),
    forecast: rollUpForecast(rows.map((r) => ({ coaching: r.coaching, valueUsd: r.value_usd }))),
    atRisk: atRisk.slice(0, 10),
    stalled: stalled.length,
    actionsToday,
    objectionsOpen: rows.flatMap((r) => r.coaching.objections.map((o) => ({ ...o, ref: r.ref, company: r.company, id: r.id }))).slice(0, 8),
  });
});

/* ── single deal ──────────────────────────────────────────────────────────── */

leadsRouter.get('/:id', (req, res) => {
  const lead = get<any>(
    `SELECT l.*, u.name AS owner_name, u.initials AS owner_initials, u.title AS owner_title,
            a.name AS account_name, a.tier AS account_tier, a.registration_status,
            a.lifetime_value_usd, a.payment_terms, a.health
       FROM leads l LEFT JOIN users u ON u.id = l.owner_id LEFT JOIN accounts a ON a.id = l.account_id
      WHERE l.id = ?`,
    req.params.id,
  );
  if (!lead) return res.status(404).json({ error: 'Enquiry not found' });

  const snap = buildSnapshot(lead.id);
  res.json({
    lead: hydrate(lead),
    messages: all('SELECT * FROM messages WHERE lead_id = ? ORDER BY created_at', lead.id),
    activities: all('SELECT * FROM activities WHERE lead_id = ? ORDER BY created_at DESC', lead.id).map((a: any) => ({
      ...a, meta: json(a.meta, {}),
    })),
    orders: all('SELECT * FROM orders WHERE account_id = ? ORDER BY created_at DESC LIMIT 6', lead.account_id ?? ''),
    tickets: all('SELECT * FROM tickets WHERE account_id = ? ORDER BY created_at DESC LIMIT 6', lead.account_id ?? ''),
    coaching: snap ? coachDeal(snap) : null,
    stage: stageDef(String(lead.stage)),
  });
});

/* ── update ───────────────────────────────────────────────────────────────── */

leadsRouter.patch('/:id', (req, res) => {
  const lead = get<any>('SELECT * FROM leads WHERE id = ?', req.params.id);
  if (!lead) return res.status(404).json({ error: 'Enquiry not found' });

  const allowed = ['stage', 'status', 'owner_id', 'priority', 'value_usd', 'quantity', 'next_action', 'next_action_at', 'lost_reason', 'requirement'] as const;
  const patch: Record<string, unknown> = { last_activity_at: iso() };
  for (const k of allowed) if (k in (req.body ?? {})) patch[k] = req.body[k];

  if (patch.stage && patch.stage !== lead.stage) {
    logActivity({
      lead_id: lead.id, type: 'stage_change', actor_type: 'user', actor_name: req.user!.name,
      summary: `Stage moved from ${stageDef(lead.stage).label} to ${stageDef(String(patch.stage)).label}`,
      detail: `Exit criterion for the new stage: ${stageDef(String(patch.stage)).exitCriteria}`,
    });
    if (patch.stage === 'won' || patch.stage === 'lost') {
      patch.status = patch.stage;
      patch.closed_at = iso();
    }
  }

  update('leads', lead.id, patch);
  audit({ actor: req.user!.name, actor_role: req.user!.role, action: 'lead.updated', entity: 'lead', entity_id: lead.id, meta: patch });

  const fresh = get<any>('SELECT * FROM leads WHERE id = ?', lead.id);
  emit({ type: 'lead.updated', lead: hydrate(fresh) });
  if (patch.stage) void fire('stage.changed', { lead: fresh, actorName: req.user!.name });

  const snap = buildSnapshot(lead.id);
  res.json({ lead: hydrate(fresh), coaching: snap ? coachDeal(snap) : null });
});

/* ── AI draft on demand ───────────────────────────────────────────────────── */

leadsRouter.post('/:id/draft', wrap(async (req, res) => {
  const lead = get<any>('SELECT * FROM leads WHERE id = ?', req.params.id);
  if (!lead) return res.status(404).json({ error: 'Enquiry not found' });

  const lastInbound = get<{ body: string }>(
    `SELECT body FROM messages WHERE lead_id = ? AND direction = 'in' ORDER BY created_at DESC LIMIT 1`,
    lead.id,
  );
  const instruction = String(req.body?.instruction ?? '');
  const text = [lastInbound?.body ?? String(lead.requirement ?? ''), instruction].filter(Boolean).join('\n\n');

  const draft = await draftReply({
    text,
    contactName: String(lead.contact_name),
    company: lead.company,
    country: lead.country,
    agentName: req.user!.name,
    leadRef: String(lead.ref),
  });
  res.json({ draft });
}));

/* ── send a reply ─────────────────────────────────────────────────────────── */

leadsRouter.post('/:id/messages', (req, res) => {
  const lead = get<any>('SELECT * FROM leads WHERE id = ?', req.params.id);
  if (!lead) return res.status(404).json({ error: 'Enquiry not found' });

  const { body, subject, channel, aiGenerated, aiConfidence } = req.body ?? {};
  if (!body || !String(body).trim()) return res.status(400).json({ error: 'Message body is required' });

  const id = uid('msg');
  insert('messages', {
    id, lead_id: lead.id, channel: String(channel ?? lead.channel ?? 'email'),
    direction: 'out', author_type: aiGenerated ? 'ai' : 'agent',
    author_name: aiGenerated ? 'SMB Assist' : req.user!.name,
    subject: subject ?? `Re: ${lead.subject}`, body: String(body),
    delivery: 'sent', ai_generated: aiGenerated ? 1 : 0,
    ai_confidence: aiConfidence ?? null,
    approved_by: aiGenerated ? req.user!.name : null,
    created_at: iso(),
  });

  const patch: Record<string, unknown> = { last_activity_at: iso() };
  if (!lead.first_response_at) patch.first_response_at = iso();
  update('leads', lead.id, patch);

  logActivity({
    lead_id: lead.id, type: lead.channel === 'whatsapp' ? 'whatsapp' : 'email',
    actor_type: aiGenerated ? 'ai' : 'user',
    actor_name: aiGenerated ? `SMB Assist (approved by ${req.user!.name})` : req.user!.name,
    summary: aiGenerated ? 'AI draft approved and sent' : 'Reply sent',
    detail: String(body).slice(0, 200),
  });

  audit({ actor: req.user!.name, actor_role: req.user!.role, action: aiGenerated ? 'message.ai_approved' : 'message.sent', entity: 'lead', entity_id: lead.id });
  emit({ type: 'message.created', message: { id }, leadId: String(lead.id) });

  res.json({ message: get('SELECT * FROM messages WHERE id = ?', id) });
});

/* ── note ─────────────────────────────────────────────────────────────────── */

leadsRouter.post('/:id/notes', (req, res) => {
  const lead = get<any>('SELECT id FROM leads WHERE id = ?', req.params.id);
  if (!lead) return res.status(404).json({ error: 'Enquiry not found' });
  const text = String(req.body?.body ?? '').trim();
  if (!text) return res.status(400).json({ error: 'Note is required' });
  logActivity({ lead_id: lead.id, type: 'note', actor_type: 'user', actor_name: req.user!.name, summary: 'Note added', detail: text });
  update('leads', lead.id, { last_activity_at: iso() });
  res.json({ ok: true });
});

/* ── enrol in a follow-up sequence ────────────────────────────────────────── */

leadsRouter.post('/:id/sequence', (req, res) => {
  const lead = get<any>('SELECT * FROM leads WHERE id = ?', req.params.id);
  if (!lead) return res.status(404).json({ error: 'Enquiry not found' });
  const seq = sequenceById(String(req.body?.sequence ?? ''));
  if (!seq) return res.status(400).json({ error: 'Unknown sequence' });

  const firstStep = seq.steps[0];
  update('leads', lead.id, {
    next_action: `${seq.name} — ${firstStep.label}`,
    next_action_at: iso(new Date(Date.now() + firstStep.day * 86_400_000)),
    last_activity_at: iso(),
  });
  logActivity({
    lead_id: lead.id, type: 'automation', actor_type: 'user', actor_name: req.user!.name,
    summary: `Enrolled in “${seq.name}”`,
    detail: `${seq.steps.length} steps over ${seq.steps[seq.steps.length - 1].day} days. Stops on: ${seq.stopOn}.`,
  });
  audit({ actor: req.user!.name, actor_role: req.user!.role, action: 'sequence.started', entity: 'lead', entity_id: lead.id, meta: { sequence: seq.id } });
  res.json({ ok: true, sequence: seq });
});
