import { all, get, json } from '../db/index.ts';
import type { DealSnapshot } from '../ai/salesAgent.ts';
import { minutesBetween } from './time.ts';

/** Assemble everything the deal coach needs about one lead. */
export function buildSnapshot(leadId: string): DealSnapshot | null {
  const lead = get<Record<string, any>>('SELECT * FROM leads WHERE id = ?', leadId);
  if (!lead) return null;

  const account = lead.account_id
    ? get<Record<string, any>>('SELECT * FROM accounts WHERE id = ?', lead.account_id)
    : undefined;

  const msgs = all<{ direction: string; body: string; created_at: string }>(
    'SELECT direction, body, created_at FROM messages WHERE lead_id = ? ORDER BY created_at',
    leadId,
  );

  const inbound = msgs.filter((m) => m.direction === 'in');
  const outbound = msgs.filter((m) => m.direction === 'out');
  const inboundText = inbound.map((m) => m.body).join('\n\n');

  const priorOrders = account
    ? get<{ total: number; n: number }>(
        `SELECT COALESCE(SUM(total_usd),0) AS total, COUNT(*) AS n FROM orders
          WHERE account_id = ? AND status IN ('delivered','closed','shipped')`,
        account.id,
      )
    : undefined;

  const stageEntered = get<{ created_at: string }>(
    `SELECT created_at FROM activities
      WHERE lead_id = ? AND type = 'stage_change' ORDER BY created_at DESC LIMIT 1`,
    leadId,
  );

  const firstResponseMins = lead.first_response_at
    ? minutesBetween(lead.created_at, lead.first_response_at)
    : null;

  const title = String(lead.contact_title ?? '');
  const decisionMakerKnown =
    /director|head|chief|owner|manager|procurement|ceo|md\b|partner|principal|purchas/i.test(
      `${title} ${inboundText}`,
    );

  // How wide the relationship is. One mapped contact means the deal rests on a
  // single person; two or more means there is someone to call when they go quiet.
  const contactCount = account
    ? (get<{ n: number }>('SELECT COUNT(*) AS n FROM contacts WHERE account_id = ?', account.id)?.n ?? 0)
    : 0;

  return {
    ref: String(lead.ref),
    stage: String(lead.stage),
    valueUsd: Number(lead.value_usd ?? 0),
    quantity: lead.quantity ? Number(lead.quantity) : null,
    products: json<string[]>(lead.products, []),
    country: String(lead.country),
    countryCode: countryCode(String(lead.country)),
    buyerType: String(lead.buyer_type ?? 'prospect'),
    channel: String(lead.channel),
    accountTier: account?.tier ?? null,
    registrationStatus: account?.registration_status ?? null,
    isExistingCustomer: Boolean(priorOrders?.n),
    priorOrdersUsd: Number(priorOrders?.total ?? 0),
    createdAt: String(lead.created_at),
    lastActivityAt: lead.last_activity_at ?? null,
    stageEnteredAt: stageEntered?.created_at ?? lead.created_at,
    firstResponseMins,
    slaBreached: Boolean(
      lead.sla_due_at &&
        (!lead.first_response_at
          ? Date.parse(lead.sla_due_at) < Date.now()
          : Date.parse(lead.first_response_at) > Date.parse(lead.sla_due_at)),
    ),
    inboundCount: inbound.length,
    outboundCount: outbound.length,
    contactTitle: title || null,
    decisionMakerKnown,
    contactCount,
    competitorMentioned: /another supplier|competitor|chinese supplier|other manufacturer|quotes from|also considering/i.test(inboundText),
    messagesText: inboundText,
    nextActionAt: lead.next_action_at ?? null,
  };
}

const CODES: Record<string, string> = {
  brazil: 'BR', mexico: 'MX', canada: 'CA', 'saudi arabia': 'SA', 'united arab emirates': 'AE',
  nigeria: 'NG', kenya: 'KE', ethiopia: 'ET', egypt: 'EG', portugal: 'PT', spain: 'ES',
  france: 'FR', ukraine: 'UA', vietnam: 'VN', indonesia: 'ID', philippines: 'PH', india: 'IN',
};

export const countryCode = (name: string): string | null => CODES[name.toLowerCase()] ?? null;
