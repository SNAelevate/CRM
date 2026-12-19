import type { Response } from 'express';
import { insert } from '../db/index.ts';
import { uid } from './ids.ts';
import { iso } from './time.ts';

export type CrmEvent =
  | { type: 'lead.created'; lead: unknown }
  | { type: 'lead.updated'; lead: unknown }
  | { type: 'message.created'; message: unknown; leadId: string }
  | { type: 'automation.fired'; automation: string; leadRef: string; outcome: string; detail: string }
  | { type: 'ticket.created'; ticket: unknown }
  | { type: 'ticket.updated'; ticket: unknown }
  | { type: 'sla.warning'; leadRef: string; minutesLeft: number }
  | { type: 'metrics.refresh' };

const clients = new Set<Response>();

export function subscribe(res: Response): () => void {
  clients.add(res);
  return () => clients.delete(res);
}

/** Push an event to every connected dashboard (server-sent events). */
export function emit(event: CrmEvent): void {
  const payload = `data: ${JSON.stringify({ ...event, at: iso() })}\n\n`;
  for (const res of clients) {
    try {
      res.write(payload);
    } catch {
      clients.delete(res);
    }
  }
}

export const connectionCount = () => clients.size;

/* ── audit trail ──────────────────────────────────────────────────────────── */

export function audit(entry: {
  actor: string;
  actor_role?: string;
  action: string;
  entity?: string;
  entity_id?: string;
  meta?: Record<string, unknown>;
  ip?: string;
}): void {
  insert('audit_log', {
    id: uid('aud'),
    actor: entry.actor,
    actor_role: entry.actor_role ?? null,
    action: entry.action,
    entity: entry.entity ?? null,
    entity_id: entry.entity_id ?? null,
    meta: JSON.stringify(entry.meta ?? {}),
    ip: entry.ip ?? null,
    created_at: iso(),
  });
}

/* ── activity timeline ────────────────────────────────────────────────────── */

export function logActivity(entry: {
  lead_id?: string | null;
  account_id?: string | null;
  ticket_id?: string | null;
  type: string;
  actor_type: 'user' | 'ai' | 'system' | 'contact';
  actor_name: string;
  summary: string;
  detail?: string | null;
  meta?: Record<string, unknown>;
  created_at?: string;
}): string {
  const id = uid('act');
  insert('activities', {
    id,
    lead_id: entry.lead_id ?? null,
    account_id: entry.account_id ?? null,
    ticket_id: entry.ticket_id ?? null,
    type: entry.type,
    actor_type: entry.actor_type,
    actor_name: entry.actor_name,
    summary: entry.summary,
    detail: entry.detail ?? null,
    meta: JSON.stringify(entry.meta ?? {}),
    created_at: entry.created_at ?? iso(),
  });
  return id;
}
