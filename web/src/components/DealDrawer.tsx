import { useEffect, useState } from 'react';
import clsx from 'clsx';
import {
  Bot, Send, Sparkles, ShieldAlert, ShieldCheck, Clock, Flag, Package, Globe2,
  ChevronRight, CircleDot, Mail, MessageSquare, FileText, UserRound, Play,
} from 'lucide-react';
import { api } from '../lib/api';
import { useStages, stageShort } from '../lib/stages';
import { useFetch } from '../lib/stream';
import { usd, num, relTime, titleCase, clockTime, longDate, untilTime, mins } from '../lib/format';
import { BAND_STYLE, SEQ } from '../lib/viz';
import { Avatar, Badge, Button, Drawer, EmptyState, Meter, ScoreDial, Skeleton, Tabs, CopyChip, inputClass } from './ui';

interface Coaching {
  score: number; benchmark: number; relative: string; band: string; weightedUsd: number;
  forecastCategory: string; daysInStage: number; stalled: boolean; exitCriteria: string;
  projectedCloseDays: number; summary: string;
  factors: Array<{ label: string; points: number; detail: string; kind: string }>;
  risks: Array<{ id: string; label: string; severity: string; detail: string; remedy: string }>;
  actions: Array<{ id: string; title: string; why: string; impact: string; effort: string; action: string; payloadHint?: string }>;
  objections: Array<{ id: string; label: string; quote: string; response: string; proof: string[] }>;
}

interface DealPayload {
  lead: Record<string, any>;
  messages: Array<Record<string, any>>;
  activities: Array<Record<string, any>>;
  orders: Array<Record<string, any>>;
  tickets: Array<Record<string, any>>;
  coaching: Coaching | null;
  stage: { id: string; label: string; exitCriteria: string; probability: number };
}

interface Draft {
  intent: string; confidence: number; subject: string; body: string; autoSend: boolean;
  escalate: boolean; escalateTo?: string; model: string; reasoning: string[];
  suggestedActions: string[];
  guardrails: Array<{ id: string; label: string; triggered: boolean; reason?: string }>;
}

const SEQUENCES = [
  { id: 'new_enquiry_3touch', name: 'New enquiry — 3 touches / 7 days' },
  { id: 'reengage_3touch', name: 'Re-engagement — stalled deal' },
  { id: 'post_sample', name: 'Post-sample evaluation' },
  { id: 'tender_watch', name: 'Tender countdown' },
  { id: 'reorder_nudge', name: 'Reorder nudge — existing partner' },
];

/** Stages a deal can be moved to by hand; 'new' is set by intake, never chosen. */
const MOVABLE = ['qualified', 'sample', 'quotation', 'registration', 'negotiation', 'won', 'lost'];

/**
 * The first-response SLA is settled the moment someone replies — after that it
 * reports how the target went, rather than counting up forever against a clock
 * that has already stopped.
 */
function firstResponseSla(lead: Record<string, any>): { label: string; missed: boolean } {
  const due = lead.sla_due_at ? Date.parse(lead.sla_due_at) : null;
  if (!due) return { label: 'no target set', missed: false };

  if (lead.first_response_at) {
    const slack = due - Date.parse(lead.first_response_at);
    const span = mins(Math.abs(slack) / 60_000);
    return slack >= 0 ? { label: `met · ${span} spare`, missed: false } : { label: `missed by ${span}`, missed: true };
  }

  const left = untilTime(lead.sla_due_at);
  return { label: left.overdue ? `${left.label.replace(' over', '')} overdue` : `${left.label.replace('in ', '')} left`, missed: left.overdue };
}

export function DealDrawer({ dealId, onClose, onChanged }: { dealId: string | null; onClose: () => void; onChanged?: () => void }) {
  const [tab, setTab] = useState<'coach' | 'thread' | 'timeline'>('coach');
  const stages = useStages();
  const data = useFetch(() => (dealId ? api.get<DealPayload>(`/leads/${dealId}`) : Promise.resolve(null as never)), [dealId]);

  useEffect(() => { if (dealId) setTab('coach'); }, [dealId]);

  const lead = data.data?.lead;
  const coaching = data.data?.coaching;

  return (
    <Drawer
      open={Boolean(dealId)}
      onClose={onClose}
      width={860}
      title={lead ? <span className="flex items-center gap-2">{lead.company ?? lead.contact_name}<Badge tone="neutral">{stageShort(stages, lead.stage)}</Badge></span> : 'Loading…'}
      subtitle={lead ? <span className="flex items-center gap-2"><CopyChip value={lead.ref} /><span>·</span><span>{lead.country}</span><span>·</span><span>{usd(lead.value_usd)}</span></span> : undefined}
    >
      {data.loading || !lead ? (
        <div className="space-y-3 p-5">{Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="h-16" />)}</div>
      ) : (
        <>
          <DealHeader lead={lead} coaching={coaching} onChanged={() => { data.reload(); onChanged?.(); }} />
          <div className="sticky top-0 z-10 border-b border-ink-100 bg-ink-50/90 px-5 py-2.5 backdrop-blur">
            <Tabs
              value={tab}
              onChange={setTab}
              items={[
                { id: 'coach', label: 'Deal coach' },
                { id: 'thread', label: 'Conversation', count: data.data?.messages.length },
                { id: 'timeline', label: 'Timeline', count: data.data?.activities.length },
              ]}
            />
          </div>
          <div className="p-5">
            {tab === 'coach' ? (
              <CoachTab lead={lead} coaching={coaching} onChanged={() => { data.reload(); onChanged?.(); }} />
            ) : tab === 'thread' ? (
              <ThreadTab lead={lead} messages={data.data!.messages} onSent={() => { data.reload(); onChanged?.(); }} />
            ) : (
              <TimelineTab activities={data.data!.activities} orders={data.data!.orders} tickets={data.data!.tickets} />
            )}
          </div>
        </>
      )}
    </Drawer>
  );
}

/* ── header strip ─────────────────────────────────────────────────────────── */

function DealHeader({ lead, coaching, onChanged }: { lead: Record<string, any>; coaching?: Coaching | null; onChanged: () => void }) {
  const [saving, setSaving] = useState(false);
  const stages = useStages();
  const band = BAND_STYLE[coaching?.band ?? 'fragile'];
  const sla = firstResponseSla(lead);

  const move = async (stage: string) => {
    setSaving(true);
    try {
      await api.patch(`/leads/${lead.id}`, { stage });
      onChanged();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="border-b border-ink-100 bg-white px-5 py-4">
      <div className="flex flex-wrap items-start gap-5">
        {coaching ? (
          <div className="flex items-center gap-3">
            <ScoreDial score={coaching.score} benchmark={coaching.benchmark} size={62} />
            <div>
              <div className={clsx('inline-flex items-center gap-1 rounded-full px-2 py-[3px] text-[11px] font-semibold', band.bg, band.fg)}>
                {band.label}
              </div>
              <div className="mt-1 text-[11.5px] text-ink-500">
                vs <span className="tnum font-medium">{coaching.benchmark}</span> benchmark · {coaching.relative.replace('_', ' ')}
              </div>
              <div className="mt-0.5 text-[11px] text-ink-400">Weighted {usd(coaching.weightedUsd)}</div>
            </div>
          </div>
        ) : null}

        <div className="grid flex-1 grid-cols-2 gap-x-6 gap-y-2 sm:grid-cols-4">
          <Meta icon={UserRound} label="Owner" value={lead.owner_name ?? 'Unassigned'} />
          <Meta icon={Globe2} label="Market" value={`${lead.country} · ${lead.region}`} />
          <Meta icon={Clock} label="First response" value={lead.first_response_at ? relTime(lead.first_response_at) : 'outstanding'} />
          <Meta icon={Flag} label="Response SLA" value={sla.label} tone={sla.missed ? 'crit' : 'ok'} />
          <Meta icon={Package} label="Products" value={(lead.products ?? []).length ? (lead.products as string[]).join(', ') : '—'} />
          <Meta icon={CircleDot} label="Quantity" value={lead.quantity ? `${num(lead.quantity)} units` : 'not stated'} />
          <Meta icon={FileText} label="Registration" value={lead.registration_status ?? 'not established'} />
          <Meta icon={Sparkles} label="Intent" value={lead.intent ? titleCase(lead.intent) : '—'} />
        </div>
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-2">
        <span className="micro">Move stage</span>
        {MOVABLE.map((s) => (
          <button
            key={s}
            disabled={saving || lead.stage === s}
            onClick={() => void move(s)}
            className={clsx(
              'rounded-md px-2 py-1 text-[11.5px] font-medium transition-colors',
              lead.stage === s ? 'bg-brand-500 text-white' : 'bg-ink-100 text-ink-600 hover:bg-ink-200 disabled:opacity-40',
            )}
          >
            {stageShort(stages, s)}
          </button>
        ))}
      </div>
    </div>
  );
}

function Meta({ icon: Icon, label, value, tone }: { icon: typeof Clock; label: string; value: string; tone?: 'ok' | 'crit' }) {
  return (
    <div className="min-w-0">
      <div className="micro flex items-center gap-1"><Icon size={11} />{label}</div>
      <div className={clsx('truncate text-[12.5px] font-medium', tone === 'crit' ? 'text-crit-600' : 'text-ink-900')} title={value}>{value}</div>
    </div>
  );
}

/* ── coach tab ────────────────────────────────────────────────────────────── */

function CoachTab({ lead, coaching, onChanged }: { lead: Record<string, any>; coaching?: Coaching | null; onChanged: () => void }) {
  const [busy, setBusy] = useState<string | null>(null);

  if (!coaching) return <EmptyState title="No coaching available" hint="This record is a service request rather than a sales opportunity." />;

  const runSequence = async (sequence: string) => {
    setBusy(sequence);
    try {
      await api.post(`/leads/${lead.id}/sequence`, { sequence });
      onChanged();
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="space-y-4">
      <div className="card p-4">
        <div className="micro mb-1.5 flex items-center gap-1.5"><Bot size={12} /> Coach summary</div>
        <p className="text-[13px] leading-relaxed text-ink-700">{coaching.summary}</p>
        <div className="mt-3 flex flex-wrap gap-x-5 gap-y-1.5 border-t border-ink-100 pt-2.5 text-[11.5px] text-ink-500">
          <span>Exit criterion: <span className="text-ink-700">{coaching.exitCriteria}</span></span>
          <span>·</span>
          <span>{coaching.daysInStage} days in stage</span>
          <span>·</span>
          <span>~{coaching.projectedCloseDays} days of pipeline remaining</span>
        </div>
      </div>

      {coaching.actions.length ? (
        <div>
          <h4 className="micro mb-2">Next best actions</h4>
          <div className="space-y-2">
            {coaching.actions.map((a) => (
              <div key={a.id} className="card flex items-start gap-3 p-3">
                <span className="mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-md bg-brand-50 text-brand-600">
                  <ChevronRight size={14} />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-[13px] font-medium text-ink-900">{a.title}</span>
                    <Badge tone={a.impact === 'high' ? 'accent' : 'neutral'}>{a.impact} impact</Badge>
                    <Badge tone="neutral">{a.effort} effort</Badge>
                  </div>
                  <p className="mt-1 text-[12px] leading-relaxed text-ink-500">{a.why}</p>
                  {a.action === 'start_sequence' && a.payloadHint ? (
                    <Button size="sm" variant="primary" className="mt-2" disabled={busy === a.payloadHint}
                      onClick={() => void runSequence(a.payloadHint!)}>
                      <Play size={12} /> {busy === a.payloadHint ? 'Enrolling…' : 'Start sequence'}
                    </Button>
                  ) : null}
                </div>
              </div>
            ))}
          </div>
        </div>
      ) : null}

      {coaching.risks.length ? (
        <div>
          <h4 className="micro mb-2">Risks</h4>
          <div className="space-y-2">
            {coaching.risks.map((r) => (
              <div key={r.id} className="card p-3">
                <div className="flex items-center gap-2">
                  <ShieldAlert size={14} className={r.severity === 'critical' ? 'text-crit-600' : r.severity === 'high' ? 'text-alert-600' : 'text-warn-600'} />
                  <span className="text-[12.5px] font-medium text-ink-900">{r.label}</span>
                  <Badge tone={r.severity === 'critical' ? 'crit' : r.severity === 'high' ? 'alert' : 'warn'} className="ml-auto">{r.severity}</Badge>
                </div>
                <p className="mt-1.5 text-[12px] text-ink-500">{r.detail}</p>
                <p className="mt-1.5 rounded-md bg-ink-50 px-2.5 py-1.5 text-[12px] text-ink-700"><span className="font-medium">Remedy — </span>{r.remedy}</p>
              </div>
            ))}
          </div>
        </div>
      ) : null}

      {coaching.objections.length ? (
        <div>
          <h4 className="micro mb-2">Objections detected in the thread</h4>
          <div className="space-y-2">
            {coaching.objections.map((o) => (
              <div key={o.id} className="card p-3">
                <div className="flex items-center gap-2">
                  <span className="text-[12.5px] font-medium text-ink-900">{o.label}</span>
                </div>
                <blockquote className="mt-1.5 border-l-2 border-accent-200 pl-2.5 text-[12px] italic text-ink-500">“{o.quote}”</blockquote>
                <p className="mt-2 text-[12.5px] leading-relaxed text-ink-700">{o.response}</p>
                <ul className="mt-2 space-y-1">
                  {o.proof.map((p) => (
                    <li key={p} className="flex items-start gap-1.5 text-[11.5px] text-ink-500">
                      <ShieldCheck size={12} className="mt-0.5 shrink-0 text-good-600" />{p}
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>
      ) : null}

      <div>
        <h4 className="micro mb-2">Score breakdown</h4>
        <div className="card divide-y divide-ink-50">
          {coaching.factors.map((f, i) => (
            <div key={i} className="flex items-start gap-3 px-3 py-2">
              <span
                className={clsx(
                  'tnum mt-0.5 w-10 shrink-0 rounded px-1 py-0.5 text-center text-[11.5px] font-semibold',
                  f.points > 0 ? 'bg-good-50 text-good-600' : f.points < 0 ? 'bg-crit-50 text-crit-600' : 'bg-ink-100 text-ink-500',
                )}
              >
                {f.points > 0 ? `+${f.points}` : f.points || '—'}
              </span>
              <div className="min-w-0">
                <div className="text-[12.5px] font-medium text-ink-800">{f.label}</div>
                <div className="text-[11.5px] leading-snug text-ink-400">{f.detail}</div>
              </div>
            </div>
          ))}
        </div>
      </div>

      <div>
        <h4 className="micro mb-2">Enrol in a follow-up sequence</h4>
        <div className="flex flex-wrap gap-2">
          {SEQUENCES.map((s) => (
            <Button key={s.id} size="sm" disabled={busy === s.id} onClick={() => void runSequence(s.id)}>
              <Play size={11} /> {s.name}
            </Button>
          ))}
        </div>
      </div>
    </div>
  );
}

/* ── conversation tab ─────────────────────────────────────────────────────── */

function ThreadTab({ lead, messages, onSent }: { lead: Record<string, any>; messages: Array<Record<string, any>>; onSent: () => void }) {
  const [body, setBody] = useState('');
  const [draft, setDraft] = useState<Draft | null>(null);
  const [drafting, setDrafting] = useState(false);
  const [sending, setSending] = useState(false);

  const generate = async () => {
    setDrafting(true);
    try {
      const res = await api.post<{ draft: Draft }>(`/leads/${lead.id}/draft`, {});
      setDraft(res.draft);
      setBody(res.draft.body);
    } finally {
      setDrafting(false);
    }
  };

  const send = async () => {
    if (!body.trim()) return;
    setSending(true);
    try {
      await api.post(`/leads/${lead.id}/messages`, {
        body,
        subject: draft?.subject ?? `Re: ${lead.subject}`,
        channel: lead.channel === 'webform' ? 'email' : lead.channel,
        aiGenerated: Boolean(draft),
        aiConfidence: draft?.confidence ?? null,
      });
      setBody('');
      setDraft(null);
      onSent();
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="space-y-3">
        {messages.map((m) => <MessageBubble key={m.id} m={m} />)}
      </div>

      <div className="card overflow-hidden">
        <div className="flex items-center gap-2 border-b border-ink-100 bg-ink-50/70 px-3 py-2">
          <span className="micro">Reply via {titleCase(lead.channel === 'webform' ? 'email' : lead.channel)}</span>
          <Button size="sm" variant="accent" className="ml-auto" onClick={() => void generate()} disabled={drafting}>
            <Sparkles size={12} /> {drafting ? 'Drafting…' : 'Draft with agent'}
          </Button>
        </div>

        {draft ? (
          <div className="border-b border-ink-100 bg-accent-50/50 px-3 py-2.5">
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone="accent"><Bot size={11} /> {titleCase(draft.intent)}</Badge>
              <Badge tone="neutral">{Math.round(draft.confidence * 100)}% confidence</Badge>
              <Badge tone={draft.autoSend ? 'good' : 'warn'}>{draft.autoSend ? 'Cleared for auto-send' : 'Held for human approval'}</Badge>
              {draft.escalate ? <Badge tone="crit">Escalate → {draft.escalateTo}</Badge> : null}
              <span className="ml-auto text-[10.5px] text-ink-400">{draft.model}</span>
            </div>
            {draft.guardrails.some((g) => g.triggered) ? (
              <ul className="mt-2 space-y-1">
                {draft.guardrails.filter((g) => g.triggered).map((g) => (
                  <li key={g.id} className="flex items-start gap-1.5 text-[11.5px] text-ink-600">
                    <ShieldAlert size={12} className="mt-0.5 shrink-0 text-warn-600" />
                    <span><span className="font-medium">{g.label}</span>{g.reason ? ` — ${g.reason}` : ''}</span>
                  </li>
                ))}
              </ul>
            ) : null}
            <details className="mt-2">
              <summary className="cursor-pointer text-[11.5px] font-medium text-brand-600">How the agent reached this</summary>
              <ul className="mt-1.5 space-y-1">
                {draft.reasoning.map((r, i) => (
                  <li key={i} className="text-[11.5px] text-ink-500">· {r}</li>
                ))}
              </ul>
            </details>
          </div>
        ) : null}

        <textarea
          value={body}
          onChange={(e) => setBody(e.target.value)}
          rows={draft ? 14 : 5}
          placeholder="Write a reply, or let the agent draft one against the approved catalogue…"
          className="w-full resize-y border-0 px-3 py-2.5 text-[13px] leading-relaxed text-ink-800 placeholder:text-ink-300 focus:outline-none"
        />
        <div className="flex items-center gap-2 border-t border-ink-100 px-3 py-2">
          <span className="text-[11px] text-ink-400">
            {draft ? 'Approving sends the draft and records you as the approver.' : 'Sent replies are logged to the audit trail.'}
          </span>
          <Button variant="primary" size="sm" className="ml-auto" onClick={() => void send()} disabled={sending || !body.trim()}>
            <Send size={12} /> {sending ? 'Sending…' : draft ? 'Approve & send' : 'Send reply'}
          </Button>
        </div>
      </div>
    </div>
  );
}

function MessageBubble({ m }: { m: Record<string, any> }) {
  const inbound = m.direction === 'in';
  const ai = m.author_type === 'ai';
  const ChannelIcon = m.channel === 'whatsapp' ? MessageSquare : Mail;
  return (
    <div className={clsx('flex gap-2.5', inbound ? '' : 'flex-row-reverse')}>
      <Avatar name={m.author_name} size={28} tone={ai ? 'ai' : inbound ? 'ink' : 'brand'} />
      <div className={clsx('min-w-0 max-w-[85%]', inbound ? '' : 'items-end')}>
        <div className={clsx('flex items-center gap-1.5 text-[11px] text-ink-400', inbound ? '' : 'justify-end')}>
          <ChannelIcon size={10} />
          <span className="font-medium text-ink-600">{m.author_name}</span>
          {ai ? <Badge tone="accent">agent</Badge> : null}
          <span>·</span>
          <span>{clockTime(m.created_at)} {longDate(m.created_at)}</span>
        </div>
        <div
          className={clsx(
            'mt-1 whitespace-pre-wrap rounded-lg px-3 py-2 text-[12.5px] leading-relaxed',
            inbound ? 'bg-white ring-1 ring-ink-100 text-ink-800' : ai ? 'bg-accent-50 text-ink-800 ring-1 ring-accent-200' : 'bg-brand-500 text-white',
          )}
        >
          {m.subject && inbound ? <div className="mb-1 text-[11.5px] font-semibold opacity-70">{m.subject}</div> : null}
          {m.body}
        </div>
      </div>
    </div>
  );
}

/* ── timeline tab ─────────────────────────────────────────────────────────── */

function TimelineTab({ activities, orders, tickets }: { activities: Array<Record<string, any>>; orders: Array<Record<string, any>>; tickets: Array<Record<string, any>> }) {
  return (
    <div className="space-y-5">
      <div>
        <h4 className="micro mb-2">Activity</h4>
        <ol className="relative border-l border-ink-200 pl-4">
          {activities.map((a) => (
            <li key={a.id} className="relative pb-4 last:pb-0">
              <span
                className="absolute -left-[21px] top-1 h-2.5 w-2.5 rounded-full ring-2 ring-ink-50"
                style={{ background: a.actor_type === 'ai' ? '#e75b7e' : a.actor_type === 'system' ? SEQ[2] : SEQ[5] }}
              />
              <div className="flex flex-wrap items-baseline gap-2">
                <span className="text-[12.5px] font-medium text-ink-900">{a.summary}</span>
                <span className="text-[11px] text-ink-400">{a.actor_name}</span>
                <span className="ml-auto text-[11px] text-ink-400">{relTime(a.created_at)}</span>
              </div>
              {a.detail ? <p className="mt-0.5 whitespace-pre-wrap text-[11.5px] leading-snug text-ink-500">{a.detail}</p> : null}
              {Array.isArray(a.meta?.guardrails) && a.meta.guardrails.length ? (
                <div className="mt-1 flex flex-wrap gap-1">
                  {a.meta.guardrails.map((g: string) => <Badge key={g} tone="warn">{g}</Badge>)}
                </div>
              ) : null}
            </li>
          ))}
        </ol>
      </div>

      {orders.length ? (
        <div>
          <h4 className="micro mb-2">Account documents & orders</h4>
          <div className="card divide-y divide-ink-50">
            {orders.map((o) => (
              <div key={o.id} className="flex items-center gap-3 px-3 py-2">
                <FileText size={13} className="shrink-0 text-ink-300" />
                <span className="tnum text-[12.5px] font-medium text-ink-900">{o.ref}</span>
                <Badge tone="neutral">{titleCase(o.status)}</Badge>
                <span className="tnum ml-auto text-[12.5px] text-ink-600">{usd(o.total_usd)}</span>
              </div>
            ))}
          </div>
        </div>
      ) : null}

      {tickets.length ? (
        <div>
          <h4 className="micro mb-2">Open service tickets</h4>
          <div className="card divide-y divide-ink-50">
            {tickets.map((t) => (
              <div key={t.id} className="flex items-center gap-3 px-3 py-2">
                <span className="tnum text-[12px] text-ink-500">{t.ref}</span>
                <span className="truncate text-[12.5px] text-ink-900">{t.subject}</span>
                <Badge tone={t.status === 'resolved' ? 'good' : 'warn'} className="ml-auto">{titleCase(t.status)}</Badge>
              </div>
            ))}
          </div>
        </div>
      ) : null}
    </div>
  );
}
