import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import clsx from 'clsx';
import { AlertTriangle, GripVertical, LayoutGrid, Rows3, Bot, Clock } from 'lucide-react';
import { api } from '../lib/api';
import { useFetch } from '../lib/stream';
import { usd, num, relTime, titleCase } from '../lib/format';
import { BAND_STYLE, FORECAST_COLOUR } from '../lib/viz';
import { Avatar, Badge, Card, CardHead, EmptyState, Skeleton, Tabs } from '../components/ui';
import { DealDrawer } from '../components/DealDrawer';

interface Lead extends Record<string, any> {
  id: string; ref: string; company: string | null; contact_name: string; country: string;
  stage: string; value_usd: number; owner_initials: string | null; owner_name: string | null;
  coaching: { score: number; benchmark: number; band: string; stalled: boolean; daysInStage: number; risks: Array<{ label: string; severity: string }>; actions: Array<{ title: string }> } | null;
}

interface Board {
  columns: Array<{ id: string; label: string; short: string; probability: number; colour: string; count: number; valueUsd: number; weightedUsd: number; leads: Lead[] }>;
  forecast: Array<{ category: string; deals: number; valueUsd: number; weightedUsd: number }>;
}

export function Pipeline({ revision }: { revision: number }) {
  const [params, setParams] = useSearchParams();
  const [view, setView] = useState<'board' | 'table'>('board');
  const [dragging, setDragging] = useState<string | null>(null);
  const [over, setOver] = useState<string | null>(null);
  const board = useFetch(() => api.get<Board>('/leads/board'), [revision]);

  const selected = params.get('deal');
  const open = (id: string) => setParams({ deal: id });
  const close = () => setParams({});

  const drop = async (stage: string) => {
    if (!dragging) return;
    const id = dragging;
    setDragging(null);
    setOver(null);
    await api.patch(`/leads/${id}`, { stage });
    board.reload();
  };

  const columns = (board.data?.columns ?? []).filter((c) => c.id !== 'lost' || c.count > 0);

  return (
    <div className="flex h-full flex-col">
      {/* forecast strip */}
      <div className="flex flex-wrap items-center gap-3 border-b border-ink-100 bg-white px-4 py-2.5 lg:px-5">
        {(board.data?.forecast ?? []).map((f) => (
          <div key={f.category} className="flex items-center gap-2 rounded-md bg-ink-50 px-2.5 py-1.5">
            <span className="h-2 w-2 rounded-[2px]" style={{ background: FORECAST_COLOUR[f.category] }} />
            <span className="text-[11.5px] font-medium text-ink-600">{f.category === 'best_case' ? 'Best case' : titleCase(f.category)}</span>
            <span className="tnum text-[12.5px] font-semibold text-ink-900">{usd(f.weightedUsd, { compact: true })}</span>
            <span className="text-[11px] text-ink-400">{f.deals} deals</span>
          </div>
        ))}
        <div className="ml-auto flex items-center gap-2">
          <Tabs
            value={view}
            onChange={setView}
            items={[{ id: 'board' as const, label: 'Board' }, { id: 'table' as const, label: 'Table' }]}
          />
        </div>
      </div>

      {board.loading ? (
        <div className="grid flex-1 grid-cols-2 gap-3 p-4 lg:grid-cols-6">
          {Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="h-72" />)}
        </div>
      ) : view === 'board' ? (
        <div className="flex-1 overflow-x-auto p-4 lg:p-5">
          <div className="flex min-h-full gap-3" style={{ minWidth: columns.length * 252 }}>
            {columns.map((col) => (
              <div
                key={col.id}
                onDragOver={(e) => { e.preventDefault(); setOver(col.id); }}
                onDragLeave={() => setOver((o) => (o === col.id ? null : o))}
                onDrop={() => void drop(col.id)}
                className={clsx(
                  'flex w-[244px] shrink-0 flex-col rounded-lg border transition-colors',
                  over === col.id ? 'border-brand-400 bg-brand-50/60' : 'border-ink-100 bg-ink-100/40',
                )}
              >
                <div className="rounded-t-lg border-b border-ink-100 bg-white px-3 py-2.5">
                  <div className="flex items-center gap-2">
                    <span className="h-2.5 w-2.5 rounded-[3px]" style={{ background: col.colour }} />
                    <span className="text-[12.5px] font-semibold text-ink-900">{col.short}</span>
                    <span className="tnum ml-auto text-[11.5px] text-ink-400">{col.count}</span>
                  </div>
                  <div className="mt-1.5 flex items-baseline justify-between">
                    <span className="tnum text-[13px] font-semibold text-ink-900">{usd(col.valueUsd, { compact: true })}</span>
                    <span className="tnum text-[11px] text-ink-400">w {usd(col.weightedUsd, { compact: true })}</span>
                  </div>
                  <div className="mt-1 text-[10.5px] text-ink-400">converts at {Math.round(col.probability * 100)}%</div>
                </div>

                <div className="flex-1 space-y-2 p-2">
                  {col.leads.length === 0 ? (
                    <p className="px-1 py-6 text-center text-[11.5px] text-ink-400">Drag a deal here</p>
                  ) : (
                    col.leads.map((lead) => (
                      <DealCard
                        key={lead.id}
                        lead={lead}
                        dragging={dragging === lead.id}
                        onDragStart={() => setDragging(lead.id)}
                        onDragEnd={() => setDragging(null)}
                        onOpen={() => open(lead.id)}
                      />
                    ))
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      ) : (
        <div className="flex-1 overflow-auto p-4 lg:p-5">
          <Card>
            <CardHead title="All open deals" hint="Sorted by value. Score is read against the benchmark for the deal's stage." />
            <div className="overflow-x-auto">
              <table className="w-full text-[12.5px]">
                <thead>
                  <tr className="border-y border-ink-100 bg-ink-50/60">
                    {['Ref', 'Account', 'Market', 'Stage', 'Score', 'Days in stage', 'Owner', 'Next action', 'Value'].map((h, i) => (
                      <th key={h} className={clsx('micro px-3 py-2', i === 8 ? 'text-right' : 'text-left')}>{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {columns.flatMap((c) => c.leads).sort((a, b) => b.value_usd - a.value_usd).map((lead) => (
                    <tr key={lead.id} onClick={() => open(lead.id)} className="cursor-pointer border-b border-ink-50 last:border-0 hover:bg-brand-50/30">
                      <td className="tnum px-3 py-2 font-medium text-brand-600">{lead.ref}</td>
                      <td className="max-w-[220px] px-3 py-2">
                        <div className="truncate text-ink-900">{lead.company ?? lead.contact_name}</div>
                        <div className="text-[11px] text-ink-400">{lead.contact_name}</div>
                      </td>
                      <td className="px-3 py-2 text-ink-600">{lead.country}</td>
                      <td className="px-3 py-2"><Badge tone="neutral">{titleCase(lead.stage)}</Badge></td>
                      <td className="px-3 py-2">
                        {lead.coaching ? (
                          <span className={clsx('tnum rounded px-1.5 py-0.5 text-[11.5px] font-semibold', BAND_STYLE[lead.coaching.band].bg, BAND_STYLE[lead.coaching.band].fg)}>
                            {lead.coaching.score}
                            <span className="ml-0.5 font-normal opacity-60">{lead.coaching.score >= lead.coaching.benchmark ? '▲' : '▼'}{lead.coaching.benchmark}</span>
                          </span>
                        ) : '—'}
                      </td>
                      <td className="tnum px-3 py-2 text-ink-600">{lead.coaching?.daysInStage ?? '—'}</td>
                      <td className="px-3 py-2"><Avatar initials={lead.owner_initials} name={lead.owner_name ?? ''} size={22} /></td>
                      <td className="max-w-[240px] px-3 py-2 text-ink-500"><span className="line-clamp-1">{lead.next_action ?? lead.coaching?.actions?.[0]?.title ?? '—'}</span></td>
                      <td className="tnum px-3 py-2 text-right font-semibold text-ink-900">{usd(lead.value_usd)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        </div>
      )}

      <DealDrawer dealId={selected} onClose={close} onChanged={() => board.reload()} />
    </div>
  );
}

function DealCard({
  lead, dragging, onDragStart, onDragEnd, onOpen,
}: { lead: Lead; dragging: boolean; onDragStart: () => void; onDragEnd: () => void; onOpen: () => void }) {
  const band = lead.coaching ? BAND_STYLE[lead.coaching.band] : null;
  // The card has room for one flag, so it earns its place only when serious —
  // the full list, mediums included, lives in the deal drawer.
  const risk = lead.coaching?.risks?.find((r) => r.severity === 'high' || r.severity === 'critical');
  return (
    <div
      draggable
      onDragStart={onDragStart}
      onDragEnd={onDragEnd}
      onClick={onOpen}
      className={clsx(
        'group card cursor-pointer p-2.5 transition-shadow hover:shadow-[0_3px_10px_rgba(10,31,54,.08)]',
        dragging && 'opacity-40',
      )}
    >
      <div className="flex items-start gap-1.5">
        <GripVertical size={12} className="mt-0.5 shrink-0 text-ink-200 group-hover:text-ink-300" />
        <div className="min-w-0 flex-1">
          <div className="truncate text-[12.5px] font-medium leading-snug text-ink-900">{lead.company ?? lead.contact_name}</div>
          <div className="tnum mt-0.5 text-[10.5px] text-ink-400">{lead.ref} · {lead.country}</div>
        </div>
      </div>

      <div className="mt-2 flex items-center justify-between">
        <span className="tnum text-[13px] font-semibold text-ink-900">
          {lead.value_usd > 0 ? usd(lead.value_usd, { compact: true }) : <span className="text-[11px] font-medium text-ink-300">value TBC</span>}
        </span>
        {band && lead.coaching ? <ScoreChip score={lead.coaching.score} benchmark={lead.coaching.benchmark} band={band} /> : null}
      </div>

      {lead.quantity ? (
        <div className="mt-1 text-[10.5px] text-ink-400">{num(lead.quantity)} units · {(lead.products as string[])?.[0] ?? '—'}</div>
      ) : null}

      {risk ? (
        <div className="mt-2 flex items-start gap-1 rounded bg-crit-50 px-1.5 py-1 text-[10.5px] leading-snug text-crit-600">
          <AlertTriangle size={10} className="mt-[1px] shrink-0" />
          <span className="line-clamp-1">{risk.label}</span>
        </div>
      ) : lead.coaching?.actions?.[0] ? (
        <div className="mt-2 flex items-start gap-1 rounded bg-brand-50 px-1.5 py-1 text-[10.5px] leading-snug text-brand-700">
          <Bot size={10} className="mt-[1px] shrink-0" />
          <span className="line-clamp-1">{lead.coaching.actions[0].title}</span>
        </div>
      ) : null}

      <div className="mt-2 flex items-center gap-1.5 border-t border-ink-50 pt-1.5">
        <Avatar initials={lead.owner_initials} name={lead.owner_name ?? ''} size={18} />
        <span className="truncate text-[10.5px] text-ink-400">{lead.owner_name?.split(' ')[0] ?? 'Unassigned'}</span>
        <span className="ml-auto inline-flex items-center gap-1 text-[10.5px] text-ink-400">
          <Clock size={9} />{relTime(lead.last_activity_at)}
        </span>
      </div>
    </div>
  );
}

/**
 * Win score against the benchmark for its stage. The arrow carries the
 * comparison so the pair never reads as a fraction.
 */
function ScoreChip({ score, benchmark, band }: { score: number; benchmark: number; band: { bg: string; fg: string } }) {
  const ahead = score >= benchmark;
  return (
    <span
      className={clsx('tnum inline-flex items-center gap-0.5 rounded px-1.5 py-0.5 text-[10.5px] font-semibold', band.bg, band.fg)}
      title={`Win score ${score} — the benchmark for this stage is ${benchmark}`}
    >
      {score}
      <span className="font-normal opacity-60">{ahead ? '\u25B2' : '\u25BC'}{benchmark}</span>
    </span>
  );
}
