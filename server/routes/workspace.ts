import { Router } from 'express';
import { all, get, json, run, update } from '../db/index.ts';
import { requireStaff } from '../lib/auth.ts';
import { audit, emit } from '../lib/events.ts';
import { iso } from '../lib/time.ts';

export const workspaceRouter = Router();
workspaceRouter.use(requireStaff);

/* ── unified inbox ────────────────────────────────────────────────────────── */

workspaceRouter.get('/inbox', (req, res) => {
  const { channel, filter } = req.query as Record<string, string>;
  const where: string[] = [];
  const params: unknown[] = [];
  if (channel && channel !== 'all') { where.push('l.channel = ?'); params.push(channel); }
  if (filter === 'unanswered') where.push('l.first_response_at IS NULL');
  if (filter === 'ai') where.push('l.ai_handled = 1');
  if (filter === 'escalated') where.push('l.escalated = 1');
  if (filter === 'mine') { where.push('l.owner_id = ?'); params.push(req.user!.id); }

  const threads = all<any>(
    `SELECT l.id, l.ref, l.contact_name, l.company, l.country, l.channel, l.subject, l.stage,
            l.priority, l.ai_handled, l.escalated, l.first_response_at, l.sla_due_at,
            l.last_activity_at, l.intent, u.initials AS owner_initials, u.name AS owner_name,
            (SELECT COUNT(*) FROM messages m WHERE m.lead_id = l.id) AS message_count,
            (SELECT body FROM messages m WHERE m.lead_id = l.id ORDER BY m.created_at DESC LIMIT 1) AS preview,
            (SELECT direction FROM messages m WHERE m.lead_id = l.id ORDER BY m.created_at DESC LIMIT 1) AS last_direction,
            (SELECT delivery FROM messages m WHERE m.lead_id = l.id ORDER BY m.created_at DESC LIMIT 1) AS last_delivery
       FROM leads l LEFT JOIN users u ON u.id = l.owner_id
      ${where.length ? `WHERE ${where.join(' AND ')}` : ''}
      ORDER BY l.last_activity_at DESC LIMIT 60`,
    ...params,
  );

  const counts = get<any>(
    `SELECT COUNT(*) total,
            SUM(CASE WHEN first_response_at IS NULL THEN 1 ELSE 0 END) unanswered,
            SUM(ai_handled) ai, SUM(escalated) escalated,
            SUM(CASE WHEN channel='whatsapp' THEN 1 ELSE 0 END) whatsapp,
            SUM(CASE WHEN channel='email' THEN 1 ELSE 0 END) email,
            SUM(CASE WHEN channel='webform' THEN 1 ELSE 0 END) webform
       FROM leads`,
  );

  res.json({ threads, counts });
});

/* ── tickets ──────────────────────────────────────────────────────────────── */

workspaceRouter.get('/tickets', (req, res) => {
  const { status, category, severity } = req.query as Record<string, string>;
  const where: string[] = [];
  const params: unknown[] = [];
  if (status && status !== 'all') { where.push('t.status = ?'); params.push(status); }
  if (category) { where.push('t.category = ?'); params.push(category); }
  if (severity) { where.push('t.severity = ?'); params.push(severity); }

  res.json({
    tickets: all(
      `SELECT t.*, a.name AS account_name, a.country, a.region, u.name AS assignee_name, u.initials AS assignee_initials
         FROM tickets t LEFT JOIN accounts a ON a.id = t.account_id LEFT JOIN users u ON u.id = t.assignee_id
        ${where.length ? `WHERE ${where.join(' AND ')}` : ''}
        ORDER BY CASE t.severity WHEN 'critical' THEN 0 WHEN 'high' THEN 1 WHEN 'normal' THEN 2 ELSE 3 END,
                 t.created_at DESC`,
      ...params,
    ),
    summary: get(
      `SELECT COUNT(*) total,
              SUM(CASE WHEN status='open' THEN 1 ELSE 0 END) open,
              SUM(CASE WHEN status='in_progress' THEN 1 ELSE 0 END) in_progress,
              SUM(CASE WHEN status='awaiting_customer' THEN 1 ELSE 0 END) awaiting,
              SUM(CASE WHEN status IN ('resolved','closed') THEN 1 ELSE 0 END) resolved,
              SUM(CASE WHEN qms_flag=1 AND status NOT IN ('resolved','closed') THEN 1 ELSE 0 END) qms_open,
              SUM(CASE WHEN breached=1 AND status NOT IN ('resolved','closed') THEN 1 ELSE 0 END) breached
         FROM tickets`,
    ),
  });
});

workspaceRouter.patch('/tickets/:id', (req, res) => {
  const t = get<any>('SELECT * FROM tickets WHERE id = ?', req.params.id);
  if (!t) return res.status(404).json({ error: 'Ticket not found' });
  const patch: Record<string, unknown> = { updated_at: iso() };
  for (const k of ['status', 'severity', 'assignee_id', 'category', 'capa_ref'] as const) {
    if (k in (req.body ?? {})) patch[k] = req.body[k];
  }
  if (patch.status === 'resolved' || patch.status === 'closed') patch.resolved_at = iso();
  update('tickets', t.id, patch);
  audit({ actor: req.user!.name, actor_role: req.user!.role, action: 'ticket.updated', entity: 'ticket', entity_id: t.id, meta: patch });
  emit({ type: 'ticket.updated', ticket: { id: t.id, ...patch } });
  res.json({ ticket: get('SELECT * FROM tickets WHERE id = ?', t.id) });
});

/* ── accounts ─────────────────────────────────────────────────────────────── */

workspaceRouter.get('/accounts', (_req, res) => {
  res.json({
    accounts: all(
      `SELECT a.*, u.name AS owner_name, u.initials AS owner_initials,
              (SELECT COUNT(*) FROM leads l WHERE l.account_id = a.id AND l.status='open') AS open_deals,
              (SELECT COALESCE(SUM(l.value_usd),0) FROM leads l WHERE l.account_id = a.id AND l.status='open') AS open_usd,
              (SELECT COUNT(*) FROM tickets t WHERE t.account_id = a.id AND t.status NOT IN ('resolved','closed')) AS open_tickets,
              (SELECT MAX(created_at) FROM orders o WHERE o.account_id = a.id) AS last_order_at
         FROM accounts a LEFT JOIN users u ON u.id = a.owner_id
        ORDER BY a.lifetime_value_usd DESC`,
    ),
  });
});

workspaceRouter.get('/accounts/:id', (req, res) => {
  const account = get('SELECT * FROM accounts WHERE id = ?', req.params.id);
  if (!account) return res.status(404).json({ error: 'Account not found' });
  res.json({
    account,
    contacts: all('SELECT * FROM contacts WHERE account_id = ?', req.params.id),
    leads: all('SELECT * FROM leads WHERE account_id = ? ORDER BY created_at DESC', req.params.id).map((l: any) => ({ ...l, products: json(l.products, []), tags: json(l.tags, []) })),
    orders: all('SELECT * FROM orders WHERE account_id = ? ORDER BY created_at DESC', req.params.id).map((o: any) => ({ ...o, items: json(o.items, []) })),
    tickets: all('SELECT * FROM tickets WHERE account_id = ? ORDER BY created_at DESC', req.params.id),
    documents: all('SELECT * FROM documents WHERE account_id = ? ORDER BY issued_at DESC', req.params.id),
  });
});

/* ── orders ───────────────────────────────────────────────────────────────── */

workspaceRouter.get('/orders', (req, res) => {
  const { status, type } = req.query as Record<string, string>;
  const where: string[] = [];
  const params: unknown[] = [];
  if (status && status !== 'all') { where.push('o.status = ?'); params.push(status); }
  if (type && type !== 'all') { where.push('o.type = ?'); params.push(type); }
  res.json({
    orders: all(
      `SELECT o.*, a.name AS account_name, a.country, a.region
         FROM orders o LEFT JOIN accounts a ON a.id = o.account_id
        ${where.length ? `WHERE ${where.join(' AND ')}` : ''}
        ORDER BY o.created_at DESC`,
      ...params,
    ).map((o: any) => ({ ...o, items: json(o.items, []) })),
    summary: get(
      `SELECT COUNT(*) total,
              COALESCE(SUM(CASE WHEN type='order' THEN total_usd ELSE 0 END),0) order_usd,
              COALESCE(SUM(CASE WHEN type IN ('proforma','quotation') AND status IN ('sent','draft') THEN total_usd ELSE 0 END),0) quoted_usd,
              SUM(CASE WHEN status='shipped' THEN 1 ELSE 0 END) in_transit,
              SUM(CASE WHEN status='in_production' THEN 1 ELSE 0 END) in_production
         FROM orders`,
    ),
  });
});

/* ── documents ────────────────────────────────────────────────────────────── */

workspaceRouter.get('/documents', (_req, res) => {
  res.json({
    documents: all(
      `SELECT d.*, a.name AS account_name FROM documents d LEFT JOIN accounts a ON a.id = d.account_id
        ORDER BY d.type, d.issued_at DESC`,
    ),
  });
});

/* ── automation control ───────────────────────────────────────────────────── */

workspaceRouter.patch('/automations/:id', (req, res) => {
  const a = get<any>('SELECT * FROM automations WHERE id = ?', req.params.id);
  if (!a) return res.status(404).json({ error: 'Automation not found' });
  if (!['admin', 'manager'].includes(req.user!.role)) {
    return res.status(403).json({ error: 'Only a manager can change automation rules' });
  }
  const enabled = req.body?.enabled ? 1 : 0;
  update('automations', a.id, { enabled });
  audit({ actor: req.user!.name, actor_role: req.user!.role, action: enabled ? 'automation.enabled' : 'automation.disabled', entity: 'automation', entity_id: a.id, meta: { name: a.name } });
  res.json({ automation: { ...a, enabled } });
});

/* ── AI agent configuration ───────────────────────────────────────────────── */

workspaceRouter.patch('/ai-config', (req, res) => {
  if (!['admin', 'manager'].includes(req.user!.role)) {
    return res.status(403).json({ error: 'Only a manager can change the agent configuration' });
  }
  const current = json<Record<string, unknown>>(
    get<{ value: string }>("SELECT value FROM settings WHERE key = 'ai_config'")?.value,
    {},
  );
  const next = { ...current, ...(req.body ?? {}) };
  run(
    `INSERT INTO settings (key, value, updated_at) VALUES ('ai_config', ?, ?)
       ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`,
    JSON.stringify(next),
    iso(),
  );
  audit({ actor: req.user!.name, actor_role: req.user!.role, action: 'ai_config.updated', meta: req.body });
  res.json({ aiConfig: next });
});
