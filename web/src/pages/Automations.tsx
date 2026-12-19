import { useState } from 'react';
import clsx from 'clsx';
import {
  Workflow, Zap, ShieldCheck, Bot, ChevronRight, CheckCircle2, SkipForward, AlertOctagon, Settings2,
} from 'lucide-react';
import { api } from '../lib/api';
import { useFetch } from '../lib/stream';
import { relTime, titleCase, num, pct } from '../lib/format';
import { Badge, Card, CardHead, EmptyState, Skeleton, Tabs } from '../components/ui';
import { StatTile } from '../components/StatTile';

interface Automation {
  id: string; name: string; description: string; trigger: string; channel: string | null;
  enabled: number; runs: number; success: number; last_run_at: string | null;
  conditions: Array<{ field: string; op: string; value: unknown }>;
  actions: Array<Record<string, unknown>>;
}

interface Run {
  id: string; automation_name: string; lead_ref: string | null; company: string | null;
  outcome: string; detail: string; duration_ms: number; created_at: string;
}

interface Meta {
  guardrails: Array<{ id: string; label: string }>;
  aiConfig: {
    persona: string; tone: string; languages: string[]; autoSendThreshold: number;
    workingHours: string; knowledgeSources: string[]; escalation: string[];
  };
  aiMode: string;
  sequences: Array<{ id: string; name: string }>;
}

const ACTION_LABEL: Record<string, string> = {
  assign_owner: 'Assign to the regional desk',
  set_sla: 'Start the response clock',
  score_lead: 'Score with the deal coach',
  ai_reply: 'Draft a reply with the agent',
  create_ticket: 'Raise a service ticket',
  escalate: 'Escalate to a named desk',
  start_sequence: 'Enrol in a follow-up sequence',
  set_stage: 'Move the deal stage',
  add_tag: 'Tag for reporting',
  notify: 'Notify a person',
};

/** A sequence's own name, falling back to a readable form of its id. */
const sequenceName = (seqs: Array<{ id: string; name: string }> | undefined, id: string): string =>
  seqs?.find((s) => s.id === id)?.name ?? id.replace(/_/g, ' ');

export function Automations({ revision }: { revision: number }) {
  const [tab, setTab] = useState<'rules' | 'runs' | 'agent'>('rules');
  const data = useFetch(() => api.get<{ automations: Automation[]; recentRuns: Run[] }>('/analytics/automations'), [revision]);
  const meta = useFetch(() => api.get<Meta>('/meta'), []);

  const toggle = async (a: Automation) => {
    await api.patch(`/workspace/automations/${a.id}`, { enabled: !a.enabled });
    data.reload();
  };

  const rules = data.data?.automations ?? [];
  const totalRuns = rules.reduce((t, r) => t + r.runs, 0);
  const totalSuccess = rules.reduce((t, r) => t + r.success, 0);

  return (
    <div className="space-y-5 p-4 lg:p-5">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <StatTile label="Active rules" value={rules.filter((r) => r.enabled).length} support={`of ${rules.length} configured`} tone="brand" />
        <StatTile label="Executions" value={num(totalRuns)} support="since the rules were switched on" />
        <StatTile label="Completed cleanly" value={pct(totalRuns ? (totalSuccess / totalRuns) * 100 : 0)} meter={{ value: totalRuns ? (totalSuccess / totalRuns) * 100 : 0 }} tone="good" />
        <StatTile label="Reply mode" value={meta.data?.aiMode === 'claude' ? 'Claude' : 'Built-in'} support={meta.data?.aiMode === 'claude' ? 'live model writing the prose' : 'deterministic engine, no network'} />
      </div>

      <Tabs
        value={tab}
        onChange={setTab}
        items={[
          { id: 'rules' as const, label: 'Rules', count: rules.length },
          { id: 'runs' as const, label: 'Execution log', count: data.data?.recentRuns.length },
          { id: 'agent' as const, label: 'Agent configuration' },
        ]}
      />

      {tab === 'rules' ? (
        data.loading ? (
          <div className="space-y-2">{Array.from({ length: 5 }).map((_, i) => <Skeleton key={i} className="h-24" />)}</div>
        ) : (
          <div className="space-y-3">
            {rules.map((a) => (
              <Card key={a.id} className={clsx('p-4', !a.enabled && 'opacity-60')}>
                <div className="flex flex-wrap items-start gap-3">
                  <span className={clsx('mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-lg', a.enabled ? 'bg-brand-50 text-brand-600' : 'bg-ink-100 text-ink-400')}>
                    <Workflow size={15} />
                  </span>

                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-[13.5px] font-semibold text-ink-900">{a.name}</h3>
                      <Badge tone="neutral">on {a.trigger}</Badge>
                      {a.channel ? <Badge tone="brand">{titleCase(a.channel)}</Badge> : null}
                    </div>
                    <p className="mt-1 max-w-3xl text-[12.5px] leading-relaxed text-ink-500">{a.description}</p>

                    <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                      {a.conditions.length ? (
                        <span className="rounded bg-ink-100 px-2 py-1 text-[11px] font-medium text-ink-600">
                          if {a.conditions.map((c) => `${c.field.replace('lead.', '')} ${c.op} ${Array.isArray(c.value) ? (c.value as string[]).join('/') : String(c.value)}`).join(' and ')}
                        </span>
                      ) : (
                        <span className="rounded bg-ink-100 px-2 py-1 text-[11px] font-medium text-ink-600">always</span>
                      )}
                      {a.actions.map((act, i) => (
                        <span key={i} className="inline-flex items-center gap-1">
                          <ChevronRight size={11} className="text-ink-300" />
                          <span className="rounded bg-brand-50 px-2 py-1 text-[11px] font-medium text-brand-700">
                            {ACTION_LABEL[String(act.type)] ?? String(act.type)}
                            {act.hours ? ` (${act.hours}h)` : ''}
                            {act.sequence ? `: ${sequenceName(meta.data?.sequences, String(act.sequence))}` : ''}
                            {act.to ? `: ${String(act.to)}` : ''}
                          </span>
                        </span>
                      ))}
                    </div>
                  </div>

                  <div className="flex shrink-0 flex-col items-end gap-1.5">
                    <button
                      onClick={() => void toggle(a)}
                      role="switch"
                      aria-checked={Boolean(a.enabled)}
                      className={clsx('relative h-5 w-9 rounded-full transition-colors', a.enabled ? 'bg-brand-500' : 'bg-ink-200')}
                    >
                      <span className={clsx('absolute top-0.5 h-4 w-4 rounded-full bg-white shadow transition-all', a.enabled ? 'left-[18px]' : 'left-0.5')} />
                    </button>
                    <div className="text-right text-[11px] text-ink-400">
                      <div className="tnum">{num(a.runs)} runs</div>
                      <div>{a.last_run_at ? relTime(a.last_run_at) : 'never'}</div>
                    </div>
                  </div>
                </div>
              </Card>
            ))}
          </div>
        )
      ) : tab === 'runs' ? (
        <Card>
          <CardHead title="Execution log" hint="Every rule evaluation, including the ones that chose to do nothing" />
          {(data.data?.recentRuns ?? []).length === 0 ? (
            <EmptyState title="No executions yet" hint="Push an enquiry through the channel simulator to see rules fire." />
          ) : (
            <div className="divide-y divide-ink-50">
              {(data.data?.recentRuns ?? []).map((r) => {
                const Icon = r.outcome === 'skipped' ? SkipForward : r.outcome === 'failed' ? AlertOctagon : r.outcome === 'escalated' ? ShieldCheck : CheckCircle2;
                const tone = r.outcome === 'skipped' ? 'text-ink-300' : r.outcome === 'failed' ? 'text-crit-600' : r.outcome === 'escalated' ? 'text-warn-600' : 'text-good-600';
                return (
                  <div key={r.id} className={clsx('flex items-start gap-3 px-4 py-2.5', r.outcome === 'skipped' && 'opacity-60')}>
                    <Icon size={14} className={clsx('mt-0.5 shrink-0', tone)} />
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-baseline gap-2">
                        <span className="text-[12.5px] font-medium text-ink-900">{r.automation_name}</span>
                        {r.lead_ref ? <span className="tnum text-[11px] text-ink-400">{r.lead_ref}</span> : null}
                        {r.company ? <span className="truncate text-[11px] text-ink-400">{r.company}</span> : null}
                        <span className="ml-auto flex items-center gap-2 text-[11px] text-ink-400">
                          <span className="tnum">{r.duration_ms} ms</span>
                          <span>{relTime(r.created_at)}</span>
                        </span>
                      </div>
                      <p className="text-[11.5px] leading-snug text-ink-500">{r.detail}</p>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </Card>
      ) : (
        <AgentConfig meta={meta.data} />
      )}
    </div>
  );
}

function AgentConfig({ meta }: { meta: Meta | null }) {
  if (!meta) return <Skeleton className="h-64" />;
  const c = meta.aiConfig;
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Card>
        <CardHead title={<span className="flex items-center gap-2"><Bot size={14} className="text-accent-500" />Persona and voice</span>} />
        <dl className="divide-y divide-ink-50">
          {[
            ['Identity', c.persona],
            ['Voice', c.tone],
            ['Languages understood', c.languages.join(', ')],
            ['Desk hours', c.workingHours],
            ['Auto-send threshold', `${Math.round(c.autoSendThreshold * 100)}% confidence — below this, a human approves the draft`],
          ].map(([k, v]) => (
            <div key={k} className="px-4 py-2.5">
              <dt className="micro">{k}</dt>
              <dd className="mt-0.5 text-[12.5px] text-ink-700">{v}</dd>
            </div>
          ))}
        </dl>
      </Card>

      <Card>
        <CardHead title={<span className="flex items-center gap-2"><ShieldCheck size={14} className="text-good-600" />Guardrails</span>}
          hint="Checked on every draft before it can be sent" />
        <ul className="divide-y divide-ink-50">
          {meta.guardrails.map((g) => (
            <li key={g.id} className="flex items-start gap-2 px-4 py-2.5">
              <ShieldCheck size={13} className="mt-0.5 shrink-0 text-good-600" />
              <span className="text-[12.5px] text-ink-700">{g.label}</span>
            </li>
          ))}
        </ul>
      </Card>

      <Card>
        <CardHead title={<span className="flex items-center gap-2"><Settings2 size={14} className="text-brand-500" />Knowledge the agent answers from</span>} />
        <ul className="divide-y divide-ink-50">
          {c.knowledgeSources.map((s) => (
            <li key={s} className="flex items-start gap-2 px-4 py-2.5">
              <Zap size={13} className="mt-0.5 shrink-0 text-brand-500" />
              <span className="text-[12.5px] text-ink-700">{s}</span>
            </li>
          ))}
        </ul>
      </Card>

      <Card>
        <CardHead title="Escalation policy" hint="What the agent will never answer on its own" />
        <ul className="divide-y divide-ink-50">
          {c.escalation.map((s) => (
            <li key={s} className="px-4 py-2.5 text-[12.5px] text-ink-700">{s}</li>
          ))}
        </ul>
      </Card>
    </div>
  );
}
