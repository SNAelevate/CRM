/**
 * Automation engine.
 *
 * Rules are stored as data (trigger / conditions / actions) so the sales head
 * can change routing without a deploy. Each run is recorded, so the Automation
 * Studio can show what actually fired and what it did.
 */

import { all, get, insert, json, run as exec, update } from '../db/index.ts';
import { nextRef, uid } from '../lib/ids.ts';
import { iso, slaTarget } from '../lib/time.ts';
import { emit, logActivity } from '../lib/events.ts';
import { draftReply } from '../ai/agent.ts';
import { classify } from '../ai/agent.ts';
import { coachDeal } from '../ai/salesAgent.ts';
import { buildSnapshot } from '../lib/snapshot.ts';

export interface AutomationRow {
  id: string;
  name: string;
  description: string | null;
  trigger: string;
  conditions: string;
  actions: string;
  channel: string | null;
  enabled: number;
  runs: number;
  success: number;
}

export interface Condition { field: string; op: 'eq' | 'neq' | 'in' | 'gte' | 'lte' | 'contains' | 'exists'; value: unknown }
export interface Action { type: string; [k: string]: unknown }

export type TriggerName =
  | 'lead.created'
  | 'message.received'
  | 'stage.changed'
  | 'sla.at_risk'
  | 'ticket.created'
  | 'deal.stalled';

interface Ctx {
  lead?: Record<string, unknown>;
  message?: Record<string, unknown>;
  ticket?: Record<string, unknown>;
  actorName?: string;
}

/* ── condition evaluation ─────────────────────────────────────────────────── */

function resolve(field: string, ctx: Ctx): unknown {
  const [root, ...path] = field.split('.');
  let cur: unknown = (ctx as Record<string, unknown>)[root];
  for (const key of path) {
    if (cur && typeof cur === 'object') cur = (cur as Record<string, unknown>)[key];
    else return undefined;
  }
  return cur;
}

function test(cond: Condition, ctx: Ctx): boolean {
  const actual = resolve(cond.field, ctx);
  switch (cond.op) {
    case 'eq': return actual === cond.value;
    case 'neq': return actual !== cond.value;
    case 'in': return Array.isArray(cond.value) && (cond.value as unknown[]).includes(actual);
    case 'gte': return Number(actual) >= Number(cond.value);
    case 'lte': return Number(actual) <= Number(cond.value);
    case 'contains': return String(actual ?? '').toLowerCase().includes(String(cond.value).toLowerCase());
    case 'exists': return actual !== undefined && actual !== null && actual !== '';
    default: return false;
  }
}

/* ── the runner ───────────────────────────────────────────────────────────── */

export async function fire(trigger: TriggerName, ctx: Ctx): Promise<void> {
  const rules = all<AutomationRow>(
    'SELECT * FROM automations WHERE trigger = ? AND enabled = 1 ORDER BY sort_order',
    trigger,
  );

  for (const rule of rules) {
    const started = Date.now();
    const conditions = json<Condition[]>(rule.conditions, []);
    if (!conditions.every((c) => test(c, ctx))) {
      record(rule, ctx, 'skipped', 'Conditions not met', Date.now() - started);
      continue;
    }

    const actions = json<Action[]>(rule.actions, []);
    const notes: string[] = [];
    let outcome: 'executed' | 'escalated' | 'failed' = 'executed';

    try {
      for (const action of actions) {
        const note = await perform(action, ctx, rule);
        if (note) notes.push(note);
        if (action.type === 'escalate') outcome = 'escalated';
      }
    } catch (err) {
      outcome = 'failed';
      notes.push(`Error: ${(err as Error).message}`);
    }

    const detail = notes.join(' · ') || 'No action taken';
    record(rule, ctx, outcome, detail, Date.now() - started);

    emit({
      type: 'automation.fired',
      automation: rule.name,
      leadRef: String((ctx.lead?.ref as string) ?? (ctx.ticket?.ref as string) ?? '—'),
      outcome,
      detail,
    });
  }
}

function record(rule: AutomationRow, ctx: Ctx, outcome: string, detail: string, ms: number) {
  insert('automation_runs', {
    id: uid('run'),
    automation_id: rule.id,
    lead_id: (ctx.lead?.id as string) ?? null,
    ticket_id: (ctx.ticket?.id as string) ?? null,
    outcome,
    detail,
    duration_ms: ms,
    created_at: iso(),
  });
  exec(
    `UPDATE automations SET runs = runs + 1, success = success + ?, last_run_at = ? WHERE id = ?`,
    outcome === 'executed' || outcome === 'escalated' ? 1 : 0,
    iso(),
    rule.id,
  );
  if (ctx.lead?.id && outcome !== 'skipped') {
    logActivity({
      lead_id: ctx.lead.id as string,
      type: 'automation',
      actor_type: 'system',
      actor_name: rule.name,
      summary: `Automation “${rule.name}” ${outcome}`,
      detail,
    });
  }
}

/* ── actions ──────────────────────────────────────────────────────────────── */

async function perform(action: Action, ctx: Ctx, rule: AutomationRow): Promise<string | null> {
  const lead = ctx.lead as Record<string, any> | undefined;

  switch (action.type) {
    /* Assign the enquiry to the right desk. */
    case 'assign_owner': {
      if (!lead) return null;
      const territory = String(lead.region ?? '');
      const owner =
        get<{ id: string; name: string }>(
          `SELECT id, name FROM users WHERE role IN ('agent','manager') AND active = 1 AND territory = ?
             ORDER BY (SELECT COUNT(*) FROM leads l WHERE l.owner_id = users.id AND l.status = 'open') ASC LIMIT 1`,
          territory,
        ) ??
        get<{ id: string; name: string }>(
          `SELECT id, name FROM users WHERE role IN ('agent','manager') AND active = 1
             ORDER BY (SELECT COUNT(*) FROM leads l WHERE l.owner_id = users.id AND l.status = 'open') ASC LIMIT 1`,
        );
      if (!owner) return 'No agent available';
      update('leads', lead.id, { owner_id: owner.id, last_activity_at: iso() });
      lead.owner_id = owner.id;
      return `Assigned to ${owner.name} (${territory || 'load-balanced'})`;
    }

    /* Set the response-time clock. */
    case 'set_sla': {
      if (!lead) return null;
      const hours = Number(action.hours ?? 4);
      const due = slaTarget(new Date(String(lead.created_at)), hours).toISOString();
      update('leads', lead.id, { sla_due_at: due });
      lead.sla_due_at = due;
      return `First-response SLA set to ${hours}h`;
    }

    /* Score and prioritise. */
    case 'score_lead': {
      if (!lead) return null;
      if (['complaint', 'clinical', 'order_status'].includes(String(lead.intent ?? ''))) {
        return 'Scoring skipped — service request, not a sales opportunity';
      }
      const snap = buildSnapshot(String(lead.id));
      if (!snap) return null;
      const coaching = coachDeal(snap);
      const priority = coaching.score >= 70 ? 'high' : coaching.score >= 45 ? 'normal' : 'low';
      update('leads', lead.id, { score: coaching.score, priority });
      lead.score = coaching.score;
      return `Scored ${coaching.score}/100 (${coaching.band.replace('_', ' ')})`;
    }

    /* Draft — and where the guardrails allow, send — the reply. */
    case 'ai_reply': {
      if (!lead) return null;
      const inbound =
        (ctx.message?.body as string) ??
        get<{ body: string }>(
          `SELECT body FROM messages WHERE lead_id = ? AND direction = 'in' ORDER BY created_at DESC LIMIT 1`,
          lead.id,
        )?.body ??
        String(lead.requirement ?? '');

      const owner = get<{ name: string }>('SELECT name FROM users WHERE id = ?', lead.owner_id);
      const draft = await draftReply({
        text: inbound,
        contactName: String(lead.contact_name),
        company: lead.company as string,
        country: lead.country as string,
        agentName: owner?.name ?? 'SMB Export Desk',
        leadRef: String(lead.ref),
        autoSendThreshold: Number(action.threshold ?? 0.78),
      });

      const autoSend = draft.autoSend && action.mode !== 'draft_only';
      const msgId = uid('msg');
      insert('messages', {
        id: msgId,
        lead_id: lead.id,
        channel: String(lead.channel === 'webform' ? 'email' : lead.channel),
        direction: 'out',
        author_type: 'ai',
        author_name: 'SMB Assist',
        subject: draft.subject,
        body: draft.body,
        delivery: autoSend ? 'sent' : 'queued',
        ai_generated: 1,
        ai_confidence: draft.confidence,
        created_at: iso(),
      });

      const patch: Record<string, unknown> = {
        ai_handled: 1,
        ai_confidence: draft.confidence,
        intent: draft.intent,
        last_activity_at: iso(),
      };
      if (autoSend && !lead.first_response_at) patch.first_response_at = iso();
      if (draft.escalate) patch.escalated = 1;
      if (draft.suggestedStage && lead.stage === 'new' && autoSend) patch.stage = draft.suggestedStage;
      update('leads', lead.id, patch);
      Object.assign(lead, patch);

      logActivity({
        lead_id: lead.id,
        type: 'ai_reply',
        actor_type: 'ai',
        actor_name: 'SMB Assist',
        summary: autoSend
          ? `Replied automatically — ${draft.intent.replace(/_/g, ' ')} (${Math.round(draft.confidence * 100)}% confidence)`
          : `Drafted a reply for review — ${draft.intent.replace(/_/g, ' ')} (${Math.round(draft.confidence * 100)}% confidence)`,
        detail: draft.reasoning.join('\n'),
        meta: { guardrails: draft.guardrails.filter((g) => g.triggered).map((g) => g.label), message_id: msgId },
      });

      emit({ type: 'message.created', message: { id: msgId, ai: true }, leadId: String(lead.id) });

      const held = draft.guardrails.filter((g) => g.triggered).map((g) => g.id);
      return autoSend
        ? `AI replied (${draft.intent}, ${Math.round(draft.confidence * 100)}%)`
        : `AI draft held for review${held.length ? ` — ${held.join(', ')}` : ''}`;
    }

    /* Raise a service ticket (complaints must never sit in the sales inbox). */
    case 'create_ticket': {
      if (!lead) return null;
      const id = uid('tkt');
      const ref = nextRef('tickets', 'TKT');
      const seq = Number(ref.slice(-4));
      const category = String(action.category ?? 'documentation');
      const severity = String(action.severity ?? 'normal');
      insert('tickets', {
        id,
        ref,
        account_id: lead.account_id ?? null,
        lead_id: lead.id,
        contact_name: lead.contact_name,
        subject: String(action.subject ?? lead.subject ?? 'Customer request'),
        description: String(lead.requirement ?? ''),
        category,
        severity,
        status: 'open',
        channel: lead.channel,
        assignee_id: action.assign_to_qa
          ? get<{ id: string }>(`SELECT id FROM users WHERE title LIKE '%Quality%' LIMIT 1`)?.id ?? null
          : lead.owner_id ?? null,
        qms_flag: category === 'product_complaint' ? 1 : 0,
        capa_ref: category === 'product_complaint' ? `CAPA-${new Date().getFullYear()}-${String(seq).padStart(3, '0')}` : null,
        sla_due_at: slaTarget(new Date(), severity === 'critical' ? 4 : severity === 'high' ? 8 : 24).toISOString(),
        created_at: iso(),
        updated_at: iso(),
      });
      emit({ type: 'ticket.created', ticket: { id, ref, subject: action.subject } });
      return `Ticket ${ref} raised (${category.replace('_', ' ')})`;
    }

    /* Escalate to a named desk. */
    case 'escalate': {
      if (!lead) return null;
      update('leads', lead.id, { escalated: 1, priority: 'high' });
      logActivity({
        lead_id: lead.id,
        type: 'assignment',
        actor_type: 'system',
        actor_name: rule.name,
        summary: `Escalated to ${String(action.to ?? 'Export Head')}`,
        detail: String(action.reason ?? 'Policy escalation'),
      });
      return `Escalated to ${String(action.to ?? 'Export Head')}`;
    }

    /* Enrol the deal in a follow-up cadence. */
    case 'start_sequence': {
      if (!lead) return null;
      const seqId = String(action.sequence ?? 'new_enquiry_3touch');
      update('leads', lead.id, {
        next_action: `Sequence: ${seqId.replace(/_/g, ' ')}`,
        next_action_at: new Date(Date.now() + 2 * 86_400_000).toISOString(),
      });
      return `Enrolled in sequence “${seqId}”`;
    }

    /* Move the deal along. */
    case 'set_stage': {
      if (!lead) return null;
      update('leads', lead.id, { stage: String(action.stage), last_activity_at: iso() });
      lead.stage = action.stage;
      return `Stage → ${String(action.stage)}`;
    }

    /* Tag for reporting. */
    case 'add_tag': {
      if (!lead) return null;
      const tags = json<string[]>(lead.tags, []);
      const tag = String(action.tag);
      if (!tags.includes(tag)) tags.push(tag);
      update('leads', lead.id, { tags: JSON.stringify(tags) });
      lead.tags = JSON.stringify(tags);
      return `Tagged “${tag}”`;
    }

    /* Notify a human. */
    case 'notify': {
      return `Notified ${String(action.target ?? 'owner')} via ${String(action.via ?? 'in-app')}`;
    }

    default:
      return `Unknown action “${action.type}”`;
  }
}

/** Classification used by the intake route before any rule runs. */
export function preClassify(text: string, country?: string | null, company?: string | null) {
  return classify(text, { country, company });
}
