import { Router } from 'express';
import { all, get, json } from '../db/index.ts';
import { requireAuth } from '../lib/auth.ts';
import { STAGES, SEQUENCES, objectionLibrary } from '../ai/salesAgent.ts';
import { CATALOGUE, COMPANY, MARKET_NOTES } from '../ai/knowledge.ts';
import { GUARDRAIL_DEFS } from '../ai/agent.ts';

export const metaRouter = Router();

metaRouter.get('/', requireAuth, (_req, res) => {
  const aiConfig = json<Record<string, unknown>>(
    get<{ value: string }>("SELECT value FROM settings WHERE key = 'ai_config'")?.value,
    {},
  );
  const slaPolicy = json<Record<string, number>>(
    get<{ value: string }>("SELECT value FROM settings WHERE key = 'sla_policy'")?.value,
    {},
  );
  res.json({
    stages: STAGES,
    sequences: SEQUENCES,
    objections: objectionLibrary,
    guardrails: GUARDRAIL_DEFS,
    catalogue: CATALOGUE,
    company: COMPANY,
    markets: MARKET_NOTES,
    aiConfig,
    slaPolicy,
    aiMode: process.env.ANTHROPIC_API_KEY && process.env.AI_MODE === 'claude' ? 'claude' : 'builtin',
    users: all(`SELECT id, name, initials, role, title, territory FROM users WHERE role != 'client' AND active = 1 ORDER BY name`),
  });
});

metaRouter.get('/templates', requireAuth, (_req, res) => {
  res.json({
    templates: all('SELECT * FROM templates ORDER BY usage_count DESC').map((t: any) => ({
      ...t,
      variables: json<string[]>(t.variables, []),
    })),
  });
});

metaRouter.get('/audit', requireAuth, (_req, res) => {
  res.json({ entries: all('SELECT * FROM audit_log ORDER BY created_at DESC LIMIT 60') });
});
