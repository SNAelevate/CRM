import { Router } from 'express';
import { wrap } from '../lib/wrap.ts';
import { all, get, insert, json, update } from '../db/index.ts';
import { requireAuth } from '../lib/auth.ts';
import { audit, emit, logActivity } from '../lib/events.ts';
import { iso, slaTarget } from '../lib/time.ts';
import { nextRef, uid } from '../lib/ids.ts';
import { fire } from '../automation/engine.ts';
import { classify } from '../ai/agent.ts';

export const portalRouter = Router();
portalRouter.use(requireAuth);

/** Resolve the account this request may see. Staff may pass ?account=. */
function scope(req: Parameters<typeof requireAuth>[0]): string | null {
  if (req.user!.role === 'client') return req.user!.account_id ?? null;
  return (req.query.account as string) ?? null;
}

portalRouter.get('/overview', (req, res) => {
  const accountId = scope(req);
  if (!accountId) return res.status(403).json({ error: 'No partner account linked to this login' });

  const account = get<any>('SELECT * FROM accounts WHERE id = ?', accountId);
  const owner = account?.owner_id ? get<any>('SELECT name, title, email, phone, initials FROM users WHERE id = ?', account.owner_id) : null;

  res.json({
    account,
    owner,
    stats: get(
      `SELECT (SELECT COUNT(*) FROM leads WHERE account_id = ? AND status='open') open_enquiries,
              (SELECT COUNT(*) FROM orders WHERE account_id = ? AND status IN ('in_production','shipped')) active_shipments,
              (SELECT COUNT(*) FROM tickets WHERE account_id = ? AND status NOT IN ('resolved','closed')) open_tickets,
              (SELECT COALESCE(SUM(total_usd),0) FROM orders WHERE account_id = ? AND type='order') ordered_usd`,
      accountId, accountId, accountId, accountId,
    ),
    enquiries: all(
      `SELECT id, ref, subject, stage, status, created_at, last_activity_at, value_usd, next_action
         FROM leads WHERE account_id = ? ORDER BY created_at DESC LIMIT 10`,
      accountId,
    ),
    orders: all(
      `SELECT ref, type, status, total_usd, incoterm, destination, carrier, awb, eta, shipped_at, created_at, valid_until, items
         FROM orders WHERE account_id = ? ORDER BY created_at DESC LIMIT 10`,
      accountId,
    ).map((o: any) => ({ ...o, items: json(o.items, []) })),
    tickets: all(
      `SELECT ref, subject, category, severity, status, created_at, sla_due_at, capa_ref
         FROM tickets WHERE account_id = ? ORDER BY created_at DESC LIMIT 10`,
      accountId,
    ),
    documents: all(
      `SELECT id, name, type, product_sku, size_kb, issued_at, expires_at
         FROM documents WHERE (account_id = ? OR account_id IS NULL) AND visible_to_client = 1
        ORDER BY CASE type WHEN 'certificate' THEN 0 WHEN 'coa' THEN 1 WHEN 'ifu' THEN 2 ELSE 3 END, issued_at DESC`,
      accountId,
    ),
  });
});

/** A partner raises a new enquiry — it enters the same intake pipeline as WhatsApp. */
portalRouter.post('/enquiries', wrap(async (req, res) => {
  const accountId = scope(req);
  if (!accountId) return res.status(403).json({ error: 'No partner account linked to this login' });
  const account = get<any>('SELECT * FROM accounts WHERE id = ?', accountId);
  const subject = String(req.body?.subject ?? '').trim();
  const body = String(req.body?.body ?? '').trim();
  if (!subject || !body) return res.status(400).json({ error: 'Subject and message are required' });

  const c = classify(body, { country: account.country, company: account.name });
  const id = uid('led');
  const ref = nextRef('leads', 'ENQ');
  const now = iso();

  insert('leads', {
    id, ref, account_id: accountId, contact_name: req.user!.name, company: account.name,
    email: req.user!.email, phone: account.phone, country: account.country, region: account.region,
    buyer_type: account.type, channel: 'portal', source_detail: 'Partner portal',
    subject, requirement: body,
    products: JSON.stringify(c.products.map((p) => p.sku)),
    quantity: c.quantity, value_usd: estimateValue(c), stage: 'new', status: 'open',
    score: 0, intent: c.intent, priority: c.urgency === 'high' ? 'high' : 'normal',
    owner_id: account.owner_id, tags: JSON.stringify(['portal']),
    created_at: now, sla_due_at: slaTarget(new Date(), 4).toISOString(), last_activity_at: now,
  });

  insert('messages', {
    id: uid('msg'), lead_id: id, channel: 'portal', direction: 'in', author_type: 'contact',
    author_name: req.user!.name, subject, body, delivery: 'delivered', created_at: now,
  });

  logActivity({
    lead_id: id, account_id: accountId, type: 'note', actor_type: 'contact', actor_name: req.user!.name,
    summary: 'Enquiry raised from the partner portal', detail: body.slice(0, 200),
  });

  audit({ actor: req.user!.name, actor_role: req.user!.role, action: 'portal.enquiry_raised', entity: 'lead', entity_id: id });
  const lead = get<any>('SELECT * FROM leads WHERE id = ?', id);
  emit({ type: 'lead.created', lead });
  await fire('lead.created', { lead });

  res.json({ ref, id });
}));

/** A partner raises a support ticket. */
portalRouter.post('/tickets', (req, res) => {
  const accountId = scope(req);
  if (!accountId) return res.status(403).json({ error: 'No partner account linked to this login' });
  const subject = String(req.body?.subject ?? '').trim();
  const category = String(req.body?.category ?? 'documentation');
  const description = String(req.body?.description ?? '').trim();
  if (!subject) return res.status(400).json({ error: 'Subject is required' });

  const severity = category === 'product_complaint' ? 'high' : String(req.body?.severity ?? 'normal');
  const ref = nextRef('tickets', 'TKT');
  const n = Number(ref.slice(-4));
  const id = uid('tkt');
  const account = get<any>('SELECT owner_id FROM accounts WHERE id = ?', accountId);
  const qa = get<{ id: string }>(`SELECT id FROM users WHERE title LIKE '%Quality%' LIMIT 1`);

  insert('tickets', {
    id, ref, account_id: accountId, contact_name: req.user!.name,
    subject, description, category, severity, status: 'open', channel: 'portal',
    assignee_id: category === 'product_complaint' ? qa?.id ?? account?.owner_id : account?.owner_id,
    batch_ref: req.body?.batch_ref ?? null,
    capa_ref: category === 'product_complaint' ? `CAPA-${new Date().getFullYear()}-${String(n).padStart(3, '0')}` : null,
    qms_flag: category === 'product_complaint' ? 1 : 0,
    sla_due_at: slaTarget(new Date(), severity === 'high' ? 8 : 24).toISOString(),
    created_at: iso(), updated_at: iso(),
  });

  audit({ actor: req.user!.name, actor_role: req.user!.role, action: 'portal.ticket_raised', entity: 'ticket', entity_id: id, meta: { category } });
  emit({ type: 'ticket.created', ticket: { id, ref, subject } });
  res.json({ ref, id, capa: category === 'product_complaint' });
});

/** Thread view for a partner's own enquiry. */
portalRouter.get('/enquiries/:id', (req, res) => {
  const accountId = scope(req);
  const lead = get<any>('SELECT * FROM leads WHERE id = ? AND account_id = ?', req.params.id, accountId ?? '');
  if (!lead) return res.status(404).json({ error: 'Enquiry not found' });
  res.json({
    lead: { ...lead, products: json(lead.products, []), tags: json(lead.tags, []) },
    messages: all(
      `SELECT id, channel, direction, author_type, author_name, subject, body, created_at
         FROM messages WHERE lead_id = ? ORDER BY created_at`,
      lead.id,
    ),
  });
});

/** Partner replies inside the thread. */
portalRouter.post('/enquiries/:id/messages', wrap(async (req, res) => {
  const accountId = scope(req);
  const lead = get<any>('SELECT * FROM leads WHERE id = ? AND account_id = ?', req.params.id, accountId ?? '');
  if (!lead) return res.status(404).json({ error: 'Enquiry not found' });
  const body = String(req.body?.body ?? '').trim();
  if (!body) return res.status(400).json({ error: 'Message is required' });

  const id = uid('msg');
  insert('messages', {
    id, lead_id: lead.id, channel: 'portal', direction: 'in', author_type: 'contact',
    author_name: req.user!.name, subject: `Re: ${lead.subject}`, body,
    delivery: 'delivered', created_at: iso(),
  });
  update('leads', lead.id, { last_activity_at: iso() });
  emit({ type: 'message.created', message: { id }, leadId: String(lead.id) });
  await fire('message.received', { lead: get('SELECT * FROM leads WHERE id = ?', lead.id) as Record<string, unknown>, message: { body } });
  res.json({ ok: true });
}));

function estimateValue(c: ReturnType<typeof classify>): number {
  if (!c.products.length) return 25_000;
  const unit = c.products[0].indicativeUsd || 0.6;
  const qty = c.quantity ?? c.products[0].moq;
  return Math.round(unit * qty);
}
