import { Router } from 'express';
import { all, get, json } from '../db/index.ts';
import { requireStaff } from '../lib/auth.ts';
import { buildSnapshot } from '../lib/snapshot.ts';
import { coachDeal, rollUpForecast, STAGES } from '../ai/salesAgent.ts';

export const analyticsRouter = Router();
analyticsRouter.use(requireStaff);

analyticsRouter.get('/overview', (_req, res) => {
  const today = new Date().toISOString().slice(0, 10);

  const newToday = get<{ n: number }>(
    `SELECT COUNT(*) n FROM leads WHERE date(created_at) = date('now')`,
  )?.n ?? 0;

  const open = get<{ n: number; v: number }>(
    `SELECT COUNT(*) n, COALESCE(SUM(value_usd),0) v FROM leads WHERE status = 'open'`,
  );

  const won30 = get<{ n: number; v: number }>(
    `SELECT COUNT(*) n, COALESCE(SUM(value_usd),0) v FROM leads
      WHERE status = 'won' AND closed_at > datetime('now','-30 day')`,
  );

  const resp = get<{ avg: number }>(
    `SELECT AVG((julianday(first_response_at) - julianday(created_at)) * 24 * 60) avg
       FROM leads WHERE first_response_at IS NOT NULL AND created_at > datetime('now','-30 day')`,
  );

  const sla = get<{ met: number; total: number }>(
    `SELECT SUM(CASE WHEN first_response_at IS NOT NULL AND first_response_at <= sla_due_at THEN 1 ELSE 0 END) met,
            COUNT(*) total
       FROM leads WHERE sla_due_at IS NOT NULL AND created_at > datetime('now','-30 day')`,
  );

  const ai = get<{ ai: number; total: number }>(
    `SELECT SUM(ai_generated) ai, COUNT(*) total FROM messages
      WHERE direction = 'out' AND created_at > datetime('now','-30 day')`,
  );

  const tickets = get<{ open: number; breached: number }>(
    `SELECT SUM(CASE WHEN status NOT IN ('resolved','closed') THEN 1 ELSE 0 END) open,
            SUM(CASE WHEN breached = 1 AND status NOT IN ('resolved','closed') THEN 1 ELSE 0 END) breached
       FROM tickets`,
  );

  const winRate = get<{ won: number; closed: number }>(
    `SELECT SUM(CASE WHEN status='won' THEN 1 ELSE 0 END) won,
            SUM(CASE WHEN status IN ('won','lost') THEN 1 ELSE 0 END) closed FROM leads`,
  );

  const openLeads = all<{ id: string; value_usd: number }>(`SELECT id, value_usd FROM leads WHERE status = 'open'`);
  const coachings = openLeads
    .map((l) => { const s = buildSnapshot(l.id); return s ? { coaching: coachDeal(s), valueUsd: Number(l.value_usd ?? 0) } : null; })
    .filter(Boolean) as Array<{ coaching: ReturnType<typeof coachDeal>; valueUsd: number }>;

  res.json({
    today,
    newToday,
    openDeals: open?.n ?? 0,
    pipelineUsd: open?.v ?? 0,
    weightedUsd: coachings.reduce((t, c) => t + c.coaching.weightedUsd, 0),
    won30Count: won30?.n ?? 0,
    won30Usd: won30?.v ?? 0,
    avgFirstResponseMins: Math.round(resp?.avg ?? 0),
    slaMet: sla?.met ?? 0,
    slaTotal: sla?.total ?? 0,
    slaPct: sla?.total ? Math.round(((sla.met ?? 0) / sla.total) * 100) : 0,
    aiReplies: ai?.ai ?? 0,
    totalReplies: ai?.total ?? 0,
    aiPct: ai?.total ? Math.round(((ai.ai ?? 0) / ai.total) * 100) : 0,
    openTickets: tickets?.open ?? 0,
    breachedTickets: tickets?.breached ?? 0,
    winRatePct: winRate?.closed ? Math.round(((winRate.won ?? 0) / winRate.closed) * 100) : 0,
    stalled: coachings.filter((c) => c.coaching.stalled).length,
    atRisk: coachings.filter((c) => c.coaching.risks.some((r) => r.severity !== 'medium')).length,
    forecast: rollUpForecast(coachings),
  });
});

analyticsRouter.get('/timeseries', (req, res) => {
  const days = Math.min(Number(req.query.days ?? 60), 90);
  res.json({
    series: all(
      `SELECT day, leads_new, whatsapp_in, email_in, webform_in, ai_replies, human_replies,
              avg_first_response_mins, sla_met, sla_total, pipeline_usd, won_usd, leads_won
         FROM metrics_daily ORDER BY day DESC LIMIT ?`,
      days,
    ).reverse(),
  });
});

analyticsRouter.get('/breakdown', (_req, res) => {
  res.json({
    byChannel: all(
      `SELECT channel, COUNT(*) leads, COALESCE(SUM(value_usd),0) value_usd,
              SUM(CASE WHEN status='won' THEN 1 ELSE 0 END) won,
              ROUND(AVG((julianday(COALESCE(first_response_at, datetime('now'))) - julianday(created_at)) * 1440)) avg_response_mins
         FROM leads GROUP BY channel ORDER BY leads DESC`,
    ),
    byRegion: all(
      `SELECT region, COUNT(*) leads, COALESCE(SUM(value_usd),0) value_usd,
              SUM(CASE WHEN status='won' THEN 1 ELSE 0 END) won
         FROM leads GROUP BY region ORDER BY value_usd DESC`,
    ),
    byStage: STAGES.map((s) => {
      const r = get<{ n: number; v: number }>(
        'SELECT COUNT(*) n, COALESCE(SUM(value_usd),0) v FROM leads WHERE stage = ?',
        s.id,
      );
      return { stage: s.id, label: s.label, short: s.short, colour: s.colour, probability: s.probability, count: r?.n ?? 0, valueUsd: r?.v ?? 0 };
    }),
    byProduct: topProducts(),
    byOwner: all(
      `SELECT u.id, u.name, u.initials, u.territory,
              COUNT(l.id) leads,
              SUM(CASE WHEN l.status='open' THEN 1 ELSE 0 END) open,
              SUM(CASE WHEN l.status='won' THEN 1 ELSE 0 END) won,
              COALESCE(SUM(CASE WHEN l.status='open' THEN l.value_usd ELSE 0 END),0) pipeline_usd,
              ROUND(AVG((julianday(l.first_response_at) - julianday(l.created_at)) * 1440)) avg_response_mins
         FROM users u LEFT JOIN leads l ON l.owner_id = u.id
        WHERE u.role IN ('agent','manager') GROUP BY u.id ORDER BY pipeline_usd DESC`,
    ),
    lostReasons: all(
      `SELECT lost_reason, COUNT(*) n FROM leads WHERE status='lost' AND lost_reason IS NOT NULL GROUP BY lost_reason`,
    ),
  });
});

function topProducts() {
  const rows = all<{ products: string; value_usd: number; quantity: number | null }>(
    `SELECT products, value_usd, quantity FROM leads WHERE status != 'lost'`,
  );
  const tally = new Map<string, { sku: string; enquiries: number; valueUsd: number; units: number }>();
  for (const r of rows) {
    for (const sku of json<string[]>(r.products, [])) {
      const cur = tally.get(sku) ?? { sku, enquiries: 0, valueUsd: 0, units: 0 };
      cur.enquiries += 1;
      cur.valueUsd += Number(r.value_usd ?? 0);
      cur.units += Number(r.quantity ?? 0);
      tally.set(sku, cur);
    }
  }
  const names = new Map(all<{ sku: string; name: string }>('SELECT sku, name FROM products').map((p) => [p.sku, p.name]));
  return [...tally.values()]
    .map((t) => ({ ...t, name: names.get(t.sku) ?? t.sku }))
    .sort((a, b) => b.valueUsd - a.valueUsd)
    .slice(0, 8);
}

analyticsRouter.get('/automations', (_req, res) => {
  res.json({
    automations: all('SELECT * FROM automations ORDER BY sort_order').map((a: any) => ({
      ...a,
      conditions: json(a.conditions, []),
      actions: json(a.actions, []),
    })),
    recentRuns: all(
      `SELECT r.*, a.name AS automation_name, l.ref AS lead_ref, l.company
         FROM automation_runs r
         LEFT JOIN automations a ON a.id = r.automation_id
         LEFT JOIN leads l ON l.id = r.lead_id
        ORDER BY r.created_at DESC LIMIT 40`,
    ),
  });
});
