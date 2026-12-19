/**
 * Channel simulator.
 *
 * In production these endpoints are replaced by the real webhooks:
 *   POST /api/webhooks/whatsapp  — WhatsApp Business Cloud API
 *   POST /api/webhooks/email     — mailbox poller / SES inbound
 *   POST /api/webhooks/webform   — the smbcorpn.com Business Enquiry Form
 *
 * The intake path below is the same one those webhooks would use, so what a
 * demo audience sees is the real pipeline, not a mock-up.
 */

import { Router } from 'express';
import { wrap } from '../lib/wrap.ts';
import { all, get, insert, json } from '../db/index.ts';
import { requireStaff } from '../lib/auth.ts';
import { nextRef, uid } from '../lib/ids.ts';
import { iso, slaTarget } from '../lib/time.ts';
import { audit, emit, logActivity } from '../lib/events.ts';
import { classify } from '../ai/agent.ts';
import { fire } from '../automation/engine.ts';
import { CATALOGUE } from '../ai/knowledge.ts';

export const simulateRouter = Router();

/* ── scripted inbound scenarios for a live walkthrough ────────────────────── */

export const SCENARIOS = [
  {
    id: 'whatsapp_price',
    label: 'WhatsApp — distributor price enquiry',
    channel: 'whatsapp',
    name: 'Ricardo Alves',
    company: 'Atlântico Med Importação',
    country: 'Brazil',
    text: 'Hello, we are a medical device importer in Recife. We need pricing for 500,000 pcs of TCu 380A and 60,000 pcs of the Silver IUD. Please send your best CIF Santos price and lead time.',
    expect: 'Classified as a price enquiry, assigned to the LATAM desk, 1-hour SLA, indicative offer drafted and auto-sent.',
  },
  {
    id: 'email_tender',
    label: 'Email — ministry tender',
    channel: 'email',
    name: 'Dr. Amina Yusuf',
    company: 'Federal Ministry of Health, Nigeria',
    country: 'Nigeria',
    text: 'Dear Sir/Madam, please find attached ITB/FMOH/2026/031 for the supply of 1,800,000 intrauterine devices across three lots. Closing date is 28 February. Bid security of 2% is required and UNFPA prequalification is accepted.',
    expect: 'Tender guardrail fires — no auto-reply. Escalated to the Export Head, tagged, and the tender countdown sequence starts.',
  },
  {
    id: 'whatsapp_complaint',
    label: 'WhatsApp — product complaint',
    channel: 'whatsapp',
    name: 'Sister Beatrice Okafor',
    company: 'Saint Mary Teaching Hospital',
    country: 'Nigeria',
    text: 'Urgent — we found 4 pouches with damaged seals in batch IUD-25-1140 delivered last week. The packaging appears torn. Please advise immediately, we have suspended use.',
    expect: 'Complaint guardrail fires. QA ticket raised with a CAPA reference, acknowledgement only — never a conclusion.',
  },
  {
    id: 'webform_distributor',
    label: 'Website form — distribution enquiry',
    channel: 'webform',
    name: 'Chayanit Wong',
    company: 'Siam Health Distribution Co.',
    country: 'Thailand',
    text: 'We are interested in becoming your distributor in Thailand. We hold Thai FDA registrations for several device categories and serve 400 hospitals. Please share your partner terms and MOQ.',
    expect: 'Partner questionnaire drafted, territory check flagged, 3-touch nurture sequence starts.',
  },
  {
    id: 'email_registration',
    label: 'Email — regulatory document request',
    channel: 'email',
    name: 'Elif Demir',
    company: 'Anadolu Medikal A.Ş.',
    country: 'Turkey',
    text: 'We need the ISO 13485 certificate, the CE certificate under MDR and a legalised Free Sale Certificate for the ÜTS registration. Can you also confirm your UDI-DI assignments?',
    expect: 'Document pack listed from the certification library. No approval date promised — regulatory guardrail holds that line.',
  },
  {
    id: 'whatsapp_clinical',
    label: 'WhatsApp — clinical question',
    channel: 'whatsapp',
    name: 'Dr. Priya Menon',
    company: 'Wellspring Clinic',
    country: 'India',
    text: 'A patient of mine has had spotting for 3 weeks after insertion of the TCu 380A. Is this expected and should the device be removed?',
    expect: 'Clinical guardrail fires. Routed to Medical Affairs with an IFU referral — the agent gives no clinical advice.',
  },
  {
    id: 'email_reorder',
    label: 'Email — existing partner reorder',
    channel: 'email',
    name: 'Emily Trudeau',
    company: 'Northgate Medical Supply Inc.',
    country: 'Canada',
    text: 'Hi Rohan, we need to place our Q2 reorder: 25,000 insertion kits and 40,000 probes CH12. Same terms as last time please, and confirm the production slot.',
    expect: 'Matched to the existing account, deal coach scores it high on relationship and market access, reorder sequence available.',
  },
] as const;

simulateRouter.get('/scenarios', requireStaff, (_req, res) => {
  res.json({ scenarios: SCENARIOS });
});

/* ── the intake path ──────────────────────────────────────────────────────── */

export async function intake(input: {
  channel: string;
  name: string;
  company?: string | null;
  country?: string | null;
  text: string;
  sourceDetail?: string;
}) {
  const c = classify(input.text, { country: input.country, company: input.company });
  const country = c.country ?? input.country ?? 'Unknown';

  // Match an existing account by name so repeat buyers are recognised.
  const account = input.company
    ? get<any>('SELECT * FROM accounts WHERE lower(name) = lower(?)', input.company) ??
      get<any>('SELECT * FROM accounts WHERE lower(name) LIKE lower(?)', `%${input.company.split(' ')[0]}%`)
    : null;

  const region = account?.region ?? regionFor(country);
  const ref = nextRef('leads', 'ENQ');
  const id = uid('led');
  const now = iso();

  const slaHours = c.intent === 'tender' || c.intent === 'complaint' ? 2 : input.channel === 'whatsapp' ? 1 : 4;

  insert('leads', {
    id, ref,
    account_id: account?.id ?? null,
    contact_name: input.name,
    company: input.company ?? null,
    email: `${input.name.toLowerCase().split(' ').pop()}@${(input.company ?? 'example').toLowerCase().replace(/[^a-z]+/g, '').slice(0, 16)}.com`,
    phone: null,
    country, region,
    buyer_type: c.buyerType,
    channel: input.channel,
    source_detail: input.sourceDetail ??
      (input.channel === 'whatsapp' ? 'WhatsApp Business +91 98191 69632'
        : input.channel === 'email' ? 'sales@smbcorpn.com'
          : 'smbcorpn.com — Business Enquiry Form'),
    subject: subjectFor(c.intent, c.products[0]?.name),
    requirement: input.text,
    products: JSON.stringify(c.products.map((p) => p.sku)),
    quantity: c.quantity,
    value_usd: estimate(c),
    stage: 'new', status: 'open', score: 0,
    intent: c.intent,
    priority: c.urgency === 'high' ? 'high' : 'normal',
    owner_id: null,
    tags: JSON.stringify([]),
    created_at: now,
    sla_due_at: slaTarget(new Date(), slaHours).toISOString(),
    last_activity_at: now,
  });

  insert('messages', {
    id: uid('msg'), lead_id: id,
    channel: input.channel === 'webform' ? 'email' : input.channel,
    direction: 'in', author_type: 'contact', author_name: input.name,
    subject: subjectFor(c.intent, c.products[0]?.name),
    body: input.text, language: c.language, delivery: 'delivered', created_at: now,
  });

  logActivity({
    lead_id: id, account_id: account?.id ?? null, type: 'note', actor_type: 'contact',
    actor_name: input.name,
    summary: `Enquiry received via ${input.channel}`,
    detail: input.text.slice(0, 200),
  });

  const lead = get<any>('SELECT * FROM leads WHERE id = ?', id);
  emit({ type: 'lead.created', lead: { ...lead, products: json(lead.products, []), tags: json(lead.tags, []) } });

  await fire('lead.created', { lead });

  const final = get<any>('SELECT * FROM leads WHERE id = ?', id);
  return {
    id, ref,
    classification: c,
    lead: { ...final, products: json(final.products, []), tags: json(final.tags, []) },
    runs: all(
      `SELECT r.outcome, r.detail, r.duration_ms, a.name AS automation_name
         FROM automation_runs r LEFT JOIN automations a ON a.id = r.automation_id
        WHERE r.lead_id = ? ORDER BY r.created_at`,
      id,
    ),
    messages: all('SELECT * FROM messages WHERE lead_id = ? ORDER BY created_at', id),
    activities: all('SELECT * FROM activities WHERE lead_id = ? ORDER BY created_at', id),
  };
}

simulateRouter.post('/inbound', requireStaff, wrap(async (req, res) => {
  const scenarioId = req.body?.scenario as string | undefined;
  const scenario = scenarioId ? SCENARIOS.find((s) => s.id === scenarioId) : undefined;

  const payload = scenario
    ? { channel: scenario.channel, name: scenario.name, company: scenario.company, country: scenario.country, text: scenario.text }
    : {
        channel: String(req.body?.channel ?? 'whatsapp'),
        name: String(req.body?.name ?? 'Prospect'),
        company: req.body?.company ?? null,
        country: req.body?.country ?? null,
        text: String(req.body?.text ?? ''),
      };

  if (!payload.text.trim()) return res.status(400).json({ error: 'Message text is required' });

  const started = Date.now();
  const result = await intake(payload);
  audit({ actor: req.user!.name, actor_role: req.user!.role, action: 'simulator.inbound', entity: 'lead', entity_id: result.id, meta: { channel: payload.channel, scenario: scenarioId } });
  emit({ type: 'metrics.refresh' });

  res.json({ ...result, elapsedMs: Date.now() - started, scenario: scenario ?? null });
}));

/* ── production webhook stubs (same intake path) ──────────────────────────── */

simulateRouter.post('/webhooks/whatsapp', wrap(async (req, res) => {
  if (process.env.WHATSAPP_VERIFY_TOKEN && req.headers['x-verify-token'] !== process.env.WHATSAPP_VERIFY_TOKEN) {
    return res.status(401).json({ error: 'Invalid verify token' });
  }
  const entry = req.body?.entry?.[0]?.changes?.[0]?.value;
  const msg = entry?.messages?.[0];
  if (!msg) return res.json({ ok: true, ignored: 'no message in payload' });
  const result = await intake({
    channel: 'whatsapp',
    name: entry?.contacts?.[0]?.profile?.name ?? msg.from,
    company: null, country: null,
    text: msg.text?.body ?? '',
    sourceDetail: `WhatsApp Business ${entry?.metadata?.display_phone_number ?? ''}`.trim(),
  });
  res.json({ ok: true, ref: result.ref });
}));

simulateRouter.get('/webhooks/whatsapp', (req, res) => {
  // Meta's webhook verification handshake.
  if (req.query['hub.verify_token'] === process.env.WHATSAPP_VERIFY_TOKEN) {
    return res.send(String(req.query['hub.challenge'] ?? ''));
  }
  res.sendStatus(403);
});

simulateRouter.post('/webhooks/webform', wrap(async (req, res) => {
  const { name, email, company, country, message, products } = req.body ?? {};
  if (!message) return res.status(400).json({ error: 'message is required' });
  const result = await intake({
    channel: 'webform',
    name: String(name ?? email ?? 'Website visitor'),
    company: company ?? null,
    country: country ?? null,
    text: [message, products ? `Products of interest: ${products}` : ''].filter(Boolean).join('\n'),
    sourceDetail: 'smbcorpn.com — Business Enquiry Form',
  });
  res.json({ ok: true, ref: result.ref });
}));

/* ── helpers ──────────────────────────────────────────────────────────────── */

function estimate(c: ReturnType<typeof classify>): number {
  if (!c.products.length) return 25_000;
  const unit = c.products[0].indicativeUsd || 0.6;
  const qty = c.quantity ?? c.products[0].moq;
  return Math.round(Math.min(unit * qty, 5_000_000));
}

function subjectFor(intent: string, product?: string): string {
  const map: Record<string, string> = {
    price_enquiry: `Price enquiry${product ? ` — ${product}` : ''}`,
    sample_request: `Sample request${product ? ` — ${product}` : ''}`,
    distributor_application: 'Distribution partnership enquiry',
    registration_docs: 'Regulatory document request',
    tender: 'Tender / procurement opportunity',
    order_status: 'Shipment status enquiry',
    complaint: 'Product complaint',
    clinical: 'Clinical question',
    training: 'Training request',
    general: 'General enquiry',
  };
  return map[intent] ?? 'General enquiry';
}

function regionFor(country: string): string {
  const map: Record<string, string> = {
    Brazil: 'LATAM', Mexico: 'LATAM', Peru: 'LATAM', Colombia: 'LATAM',
    Canada: 'North America', 'United States': 'North America',
    'Saudi Arabia': 'GCC', 'United Arab Emirates': 'GCC', Qatar: 'GCC', Kuwait: 'GCC',
    Egypt: 'MENA', Morocco: 'MENA', Turkey: 'MENA', Tunisia: 'MENA',
    Nigeria: 'Africa', Kenya: 'Africa', Ethiopia: 'Africa', Ghana: 'Africa', Tanzania: 'Africa',
    Portugal: 'EU', Spain: 'EU', France: 'EU', Italy: 'EU', Germany: 'EU',
    Ukraine: 'Europe (non-EU)', Uzbekistan: 'Europe (non-EU)', Azerbaijan: 'Europe (non-EU)',
    Vietnam: 'APAC', Indonesia: 'APAC', Philippines: 'APAC', Thailand: 'APAC', Bangladesh: 'APAC', Pakistan: 'APAC',
    India: 'Domestic', Denmark: 'Donor',
  };
  return map[country] ?? 'Export';
}

export { CATALOGUE };
