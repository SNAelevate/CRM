import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import clsx from 'clsx';
import { Bot, AlertTriangle, MessageSquareQuote, ListChecks, Workflow, ShieldCheck } from 'lucide-react';
import { api } from '../lib/api';
import { useStages, stageShort } from '../lib/stages';
import { useFetch } from '../lib/stream';
import { usd, titleCase } from '../lib/format';
import { BAND_STYLE, FORECAST_COLOUR } from '../lib/viz';
import { Badge, Button, Card, CardHead, EmptyState, ScoreDial, Skeleton, Tabs } from '../components/ui';
import { DealDrawer } from '../components/DealDrawer';
import { StatTile } from '../components/StatTile';

interface CoachRow {
  id: string; ref: string; company: string; country: string; stage: string;
  owner_name: string; value_usd: number; next_action: string | null;
  coaching: {
    score: number; benchmark: number; relative: string; band: string; stalled: boolean;
    daysInStage: number; weightedUsd: number; summary: string; exitCriteria: string;
    risks: Array<{ id: string; label: string; severity: string; detail: string; remedy: string }>;
    actions: Array<{ id: string; title: string; why: string; impact: string; effort: string; action: string; payloadHint?: string }>;
    objections: Array<{ id: string; label: string; quote: string; response: string; proof: string[] }>;
  };
}

interface Payload {
  deals: CoachRow[];
  forecast: Array<{ category: string; deals: number; valueUsd: number; weightedUsd: number }>;
  atRisk: CoachRow[];
  stalled: number;
  actionsToday: Array<{ id: string; ref: string; company: string; title: string; why: string; impact: string; valueUsd: number; score: number }>;
  objectionsOpen: Array<{ id: string; ref: string; company: string; label: string; quote: string; response: string; proof: string[] }>;
}

interface Sequence {
  id: string; name: string; purpose: string; stopOn: string;
  steps: Array<{ day: number; channel: string; label: string; body: string }>;
}

export function DealCoach({ revision }: { revision: number }) {
  const stages = useStages();
  const [params, setParams] = useSearchParams();
  const [tab, setTab] = useState<'actions' | 'risks' | 'objections' | 'sequences'>('actions');
  const data = useFetch(() => api.get<Payload>('/leads/coaching'), [revision]);
  const meta = useFetch(() => api.get<{ sequences: Sequence[] }>('/meta'), []);

  const d = data.data;
  const selected = params.get('deal');

  return (
    <div className="space-y-5 p-4 lg:p-5">
      <div className="card flex flex-wrap items-start gap-5 p-4">
        <div className="flex items-start gap-3">
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-accent-50 text-accent-600">
            <Bot size={18} />
          </span>
          <div className="max-w-xl">
            <h2 className="text-[14.5px] font-semibold text-ink-900">Deal coach</h2>
            <p className="mt-0.5 text-[12.5px] leading-relaxed text-ink-500">
              Every open deal is scored against the historical conversion rate of its stage, and each
              point is attributed to a named factor. The coach names one next action per deal, flags
              stalls and registration gaps, and answers objections with SMB&rsquo;s own proof points.
            </p>
          </div>
        </div>

        <div className="ml-auto grid grid-cols-2 gap-2 sm:grid-cols-4">
          <StatTile label="Open deals" value={d?.deals.length ?? '—'} />
          <StatTile label="Stalled" value={d?.stalled ?? '—'} tone={d && d.stalled > 0 ? 'warn' : 'good'} />
          <StatTile label="Carrying risk" value={d?.atRisk.length ?? '—'} tone={d && d.atRisk.length > 0 ? 'crit' : 'good'} />
          <StatTile label="Objections open" value={d?.objectionsOpen.length ?? '—'} tone="brand" />
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <Tabs
          value={tab}
          onChange={setTab}
          items={[
            { id: 'actions' as const, label: 'Next actions', count: d?.actionsToday.length },
            { id: 'risks' as const, label: 'Risks', count: d?.atRisk.length },
            { id: 'objections' as const, label: 'Objection handling', count: d?.objectionsOpen.length },
            { id: 'sequences' as const, label: 'Sequences', count: meta.data?.sequences.length },
          ]}
        />
        <div className="ml-auto flex flex-wrap gap-2">
          {(d?.forecast ?? []).map((f) => (
            <span key={f.category} className="inline-flex items-center gap-1.5 rounded-md bg-white px-2 py-1 text-[11.5px] ring-1 ring-ink-100">
              <span className="h-2 w-2 rounded-[2px]" style={{ background: FORECAST_COLOUR[f.category] }} />
              <span className="text-ink-500">{f.category === 'best_case' ? 'Best case' : titleCase(f.category)}</span>
              <span className="tnum font-semibold text-ink-900">{usd(f.weightedUsd, { compact: true })}</span>
            </span>
          ))}
        </div>
      </div>

      {data.loading ? (
        <div className="space-y-2">{Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="h-20" />)}</div>
      ) : tab === 'actions' ? (
        <div className="grid gap-3 lg:grid-cols-2">
          {(d?.actionsToday ?? []).map((a) => (
            <Card key={`${a.ref}-${a.id}`} className="p-3.5">
              <div className="flex items-start gap-3">
                <ScoreDial score={a.score} size={44} />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-[13px] font-semibold text-ink-900">{a.title}</h3>
                    <Badge tone={a.impact === 'high' ? 'accent' : 'neutral'}>{a.impact} impact</Badge>
                  </div>
                  <p className="mt-1 text-[12px] leading-relaxed text-ink-500">{a.why}</p>
                  <div className="mt-2 flex items-center gap-2 border-t border-ink-50 pt-2">
                    <button onClick={() => setParams({ deal: a.id })} className="tnum text-[11.5px] font-medium text-brand-600 hover:underline">
                      {a.ref}
                    </button>
                    <span className="truncate text-[11.5px] text-ink-400">{a.company}</span>
                    <span className="tnum ml-auto text-[12px] font-semibold text-ink-900">{usd(a.valueUsd, { compact: true })}</span>
                  </div>
                </div>
              </div>
            </Card>
          ))}
          {(d?.actionsToday ?? []).length === 0 ? (
            <EmptyState title="No actions outstanding" hint="Every open deal has a dated next step." icon={<ListChecks size={20} />} />
          ) : null}
        </div>
      ) : tab === 'risks' ? (
        <div className="space-y-3">
          {(d?.atRisk ?? []).map((row) => (
            <Card key={row.id} className="p-3.5">
              <div className="flex flex-wrap items-start gap-3">
                <ScoreDial score={row.coaching.score} benchmark={row.coaching.benchmark} size={48} />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <button onClick={() => setParams({ deal: row.id })} className="text-[13px] font-semibold text-ink-900 hover:text-brand-600">
                      {row.company}
                    </button>
                    <span className="tnum text-[11.5px] text-ink-400">{row.ref}</span>
                    <Badge tone="neutral">{stageShort(stages, row.stage)}</Badge>
                    <span className={clsx('rounded px-1.5 py-0.5 text-[11px] font-semibold', BAND_STYLE[row.coaching.band].bg, BAND_STYLE[row.coaching.band].fg)}>
                      {BAND_STYLE[row.coaching.band].label}
                    </span>
                    <span className="tnum ml-auto text-[13px] font-semibold text-ink-900">{usd(row.value_usd)}</span>
                  </div>
                  <p className="mt-1 text-[12px] leading-relaxed text-ink-500">{row.coaching.summary}</p>
                  <div className="mt-2 space-y-1.5">
                    {row.coaching.risks.map((r) => (
                      <div key={r.id} className="flex items-start gap-2 rounded-md bg-ink-50 px-2.5 py-1.5">
                        <AlertTriangle size={12} className={clsx('mt-0.5 shrink-0', r.severity === 'critical' ? 'text-crit-600' : r.severity === 'high' ? 'text-alert-600' : 'text-warn-600')} />
                        <div className="min-w-0">
                          <div className="text-[12px] font-medium text-ink-800">{r.label}</div>
                          <div className="text-[11.5px] text-ink-500">{r.remedy}</div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </Card>
          ))}
          {(d?.atRisk ?? []).length === 0 ? <EmptyState title="No deals carrying risk" /> : null}
        </div>
      ) : tab === 'objections' ? (
        <div className="grid gap-3 lg:grid-cols-2">
          {(d?.objectionsOpen ?? []).map((o, i) => (
            <Card key={`${o.ref}-${o.id}-${i}`} className="p-3.5">
              <div className="flex items-center gap-2">
                <MessageSquareQuote size={14} className="text-accent-500" />
                <h3 className="text-[13px] font-semibold text-ink-900">{o.label}</h3>
                <button onClick={() => setParams({ deal: o.id })} className="tnum ml-auto text-[11.5px] font-medium text-brand-600 hover:underline">{o.ref}</button>
              </div>
              <blockquote className="mt-2 border-l-2 border-accent-200 pl-2.5 text-[12px] italic leading-relaxed text-ink-500">“{o.quote}”</blockquote>
              <p className="mt-2 text-[12.5px] leading-relaxed text-ink-700">{o.response}</p>
              <ul className="mt-2 space-y-1 border-t border-ink-50 pt-2">
                {o.proof.map((p) => (
                  <li key={p} className="flex items-start gap-1.5 text-[11.5px] text-ink-500">
                    <ShieldCheck size={12} className="mt-0.5 shrink-0 text-good-600" />{p}
                  </li>
                ))}
              </ul>
            </Card>
          ))}
          {(d?.objectionsOpen ?? []).length === 0 ? (
            <EmptyState title="No open objections" hint="Nothing in the live threads matches the objection library." />
          ) : null}
        </div>
      ) : (
        <div className="grid gap-3 lg:grid-cols-2">
          {(meta.data?.sequences ?? []).map((s) => (
            <Card key={s.id}>
              <CardHead
                title={<span className="flex items-center gap-2"><Workflow size={14} className="text-brand-500" />{s.name}</span>}
                hint={s.purpose}
                right={<Badge tone="neutral">{s.steps.length} steps</Badge>}
              />
              <ol className="divide-y divide-ink-50">
                {s.steps.map((step, i) => (
                  <li key={i} className="flex gap-3 px-4 py-2.5">
                    <span className="tnum mt-0.5 shrink-0 rounded bg-ink-100 px-1.5 py-0.5 text-[10.5px] font-semibold text-ink-600">
                      Day {step.day}
                    </span>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="text-[12.5px] font-medium text-ink-900">{step.label}</span>
                        <Badge tone="brand">{titleCase(step.channel)}</Badge>
                      </div>
                      <p className="mt-0.5 text-[11.5px] leading-relaxed text-ink-500">{step.body}</p>
                    </div>
                  </li>
                ))}
              </ol>
              <div className="border-t border-ink-100 px-4 py-2 text-[11px] text-ink-400">
                Stops automatically on: {s.stopOn.toLowerCase()}
              </div>
            </Card>
          ))}
        </div>
      )}

      <DealDrawer dealId={selected} onClose={() => setParams({})} onChanged={() => data.reload()} />
    </div>
  );
}
