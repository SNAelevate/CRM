import { Link } from 'react-router-dom';
import {
  Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, Line, LineChart,
  ResponsiveContainer, Tooltip, XAxis, YAxis,
} from 'recharts';
import {
  MessageSquare, Mail, Globe, Timer, Bot, Banknote, TicketCheck, Target,
  AlertTriangle, ArrowUpRight, Zap, TrendingUp,
} from 'lucide-react';
import { api } from '../lib/api';
import { useStages, stageShort } from '../lib/stages';
import { useFetch, type StreamEvent } from '../lib/stream';
import { usd, num, pct, mins, relTime, shortDate, titleCase } from '../lib/format';
import { SERIES, SEQ, FORECAST_COLOUR } from '../lib/viz';
import { StatTile } from '../components/StatTile';
import { ChartCard, VizTooltip, axisProps, gridProps } from '../components/charts';
import { Card, CardHead, Badge, EmptyState, Skeleton, Avatar, ScoreDial } from '../components/ui';

interface Overview {
  newToday: number; openDeals: number; pipelineUsd: number; weightedUsd: number;
  won30Count: number; won30Usd: number; avgFirstResponseMins: number;
  slaMet: number; slaTotal: number; slaPct: number;
  aiReplies: number; totalReplies: number; aiPct: number;
  openTickets: number; breachedTickets: number; winRatePct: number;
  stalled: number; atRisk: number;
  forecast: Array<{ category: string; deals: number; valueUsd: number; weightedUsd: number }>;
}

interface Point {
  day: string; leads_new: number; whatsapp_in: number; email_in: number; webform_in: number;
  ai_replies: number; human_replies: number; avg_first_response_mins: number;
  sla_met: number; sla_total: number; pipeline_usd: number; won_usd: number;
}

interface Breakdown {
  byStage: Array<{ stage: string; label: string; short: string; colour: string; count: number; valueUsd: number; probability: number }>;
  byChannel: Array<{ channel: string; leads: number; value_usd: number; won: number; avg_response_mins: number }>;
  byRegion: Array<{ region: string; leads: number; value_usd: number; won: number }>;
  byProduct: Array<{ sku: string; name: string; enquiries: number; valueUsd: number; units: number }>;
}

interface Coaching {
  actionsToday: Array<{ id: string; ref: string; company: string; title: string; why: string; impact: string; valueUsd: number; score: number }>;
  atRisk: Array<{ id: string; ref: string; company: string; country: string; stage: string; value_usd: number; coaching: { score: number; benchmark: number; risks: Array<{ label: string; severity: string; remedy: string }> } }>;
  stalled: number;
}

export function Dashboard({ events, revision }: { events: StreamEvent[]; revision: number }) {
  const stages = useStages();
  const overview = useFetch(() => api.get<Overview>('/analytics/overview'), [revision]);
  const series = useFetch(() => api.get<{ series: Point[] }>('/analytics/timeseries?days=45'), [revision]);
  const breakdown = useFetch(() => api.get<Breakdown>('/analytics/breakdown'), [revision]);
  const coaching = useFetch(() => api.get<Coaching>('/leads/coaching'), [revision]);

  const o = overview.data;
  const points = series.data?.series ?? [];

  return (
    <div className="space-y-5 p-4 lg:p-5">
      {/* ── KPI row ───────────────────────────────────────────────────────── */}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4 xl:grid-cols-8">
        {!o ? (
          Array.from({ length: 8 }).map((_, i) => <Skeleton key={i} className="h-[92px]" />)
        ) : (
          <>
            <StatTile label="Enquiries today" value={num(o.newToday)} icon={<Zap size={14} />}
              support={<>across WhatsApp, email and the website form</>} tone="brand" />
            <StatTile label="Open pipeline" value={usd(o.pipelineUsd, { compact: true })} icon={<Banknote size={14} />}
              support={<>{o.openDeals} open deals</>} />
            <StatTile label="Weighted forecast" value={usd(o.weightedUsd, { compact: true })} icon={<Target size={14} />}
              support={<>scored by the deal coach</>} tone="brand" />
            <StatTile label="First response" value={mins(o.avgFirstResponseMins)} icon={<Timer size={14} />}
              support={<>30-day average</>} tone={o.avgFirstResponseMins <= 60 ? 'good' : 'warn'} />
            <StatTile label="SLA met" value={pct(o.slaPct)} icon={<TicketCheck size={14} />}
              meter={{ value: o.slaPct }} support={<>{o.slaMet} of {o.slaTotal} enquiries</>}
              tone={o.slaPct >= 90 ? 'good' : o.slaPct >= 75 ? 'warn' : 'crit'} />
            <StatTile label="Handled by agent" value={pct(o.aiPct)} icon={<Bot size={14} />}
              meter={{ value: o.aiPct }} support={<>{o.aiReplies} of {o.totalReplies} replies drafted</>} tone="brand" />
            <StatTile label="Win rate" value={pct(o.winRatePct)} icon={<TrendingUp size={14} />}
              support={<>{o.won30Count} won · {usd(o.won30Usd, { compact: true })} in 30 days</>} tone="good" />
            <StatTile label="Needs attention" value={num(o.atRisk + o.breachedTickets)} icon={<AlertTriangle size={14} />}
              support={<>{o.atRisk} deals at risk · {o.stalled} stalled · {o.breachedTickets} SLA-breached tickets</>}
              tone={o.atRisk + o.breachedTickets > 0 ? 'crit' : 'good'} />
          </>
        )}
      </div>

      {/* ── charts ────────────────────────────────────────────────────────── */}
      <div className="grid gap-4 xl:grid-cols-3">
        <ChartCard
          title="Enquiry volume by channel"
          hint="Daily inbound across the three live channels, last 45 days"
          height={240}
          legend={[
            { label: 'WhatsApp', colour: SERIES[0] },
            { label: 'Email', colour: SERIES[1] },
            { label: 'Website form', colour: SERIES[2] },
          ]}
          table={{
            columns: ['Day', 'WhatsApp', 'Email', 'Web form', 'Total'],
            rows: points.slice(-14).reverse().map((p) => [shortDate(p.day), p.whatsapp_in, p.email_in, p.webform_in, p.leads_new]),
          }}
        >
          <ResponsiveContainer width="100%" height={236}>
            <AreaChart data={points} margin={{ top: 8, right: 10, left: -18, bottom: 0 }}>
              <defs>
                {SERIES.map((c, i) => (
                  <linearGradient key={c} id={`ch${i}`} x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor={c} stopOpacity={0.22} />
                    <stop offset="100%" stopColor={c} stopOpacity={0.04} />
                  </linearGradient>
                ))}
              </defs>
              <CartesianGrid {...gridProps} />
              <XAxis dataKey="day" {...axisProps} tickFormatter={shortDate} minTickGap={34} />
              <YAxis {...axisProps} width={44} />
              <Tooltip content={<VizTooltip labelFormatter={(l) => shortDate(String(l))} />} />
              <Area type="monotone" dataKey="whatsapp_in" name="WhatsApp" stackId="1" stroke={SERIES[0]} strokeWidth={2} fill="url(#ch0)" />
              <Area type="monotone" dataKey="email_in" name="Email" stackId="1" stroke={SERIES[1]} strokeWidth={2} fill="url(#ch1)" />
              <Area type="monotone" dataKey="webform_in" name="Website form" stackId="1" stroke={SERIES[2]} strokeWidth={2} fill="url(#ch2)" />
            </AreaChart>
          </ResponsiveContainer>
        </ChartCard>

        <ChartCard
          title="Average first response"
          hint="Minutes from enquiry to first reply — the strongest single predictor of a won export enquiry"
          height={240}
          table={{
            columns: ['Day', 'Minutes'],
            rows: points.slice(-14).reverse().map((p) => [shortDate(p.day), Math.round(p.avg_first_response_mins)]),
          }}
        >
          <ResponsiveContainer width="100%" height={236}>
            <LineChart data={points} margin={{ top: 8, right: 14, left: -18, bottom: 0 }}>
              <CartesianGrid {...gridProps} />
              <XAxis dataKey="day" {...axisProps} tickFormatter={shortDate} minTickGap={34} />
              <YAxis {...axisProps} width={44} unit="m" />
              <Tooltip content={<VizTooltip labelFormatter={(l) => shortDate(String(l))} formatter={(v) => `${Math.round(Number(v))} min`} />} />
              <Line type="monotone" dataKey="avg_first_response_mins" name="First response" stroke={SEQ[5]} strokeWidth={2} dot={false} activeDot={{ r: 4, strokeWidth: 2, stroke: '#fff' }} />
            </LineChart>
          </ResponsiveContainer>
        </ChartCard>

        <ChartCard
          title="Pipeline by stage"
          hint="Open value in each stage, shaded by how far through the pipeline it sits"
          height={240}
          table={{
            columns: ['Stage', 'Deals', 'Value', 'Converts at'],
            rows: (breakdown.data?.byStage ?? []).filter((s) => !['won', 'lost'].includes(s.stage))
              .map((s) => [s.label, s.count, usd(s.valueUsd), pct(s.probability * 100)]),
          }}
        >
          <ResponsiveContainer width="100%" height={236}>
            <BarChart
              layout="vertical"
              data={(breakdown.data?.byStage ?? []).filter((s) => !['won', 'lost'].includes(s.stage))}
              margin={{ top: 4, right: 52, left: 4, bottom: 0 }}
              barCategoryGap={6}
            >
              <CartesianGrid {...gridProps} horizontal={false} vertical />
              <XAxis type="number" {...axisProps} tickFormatter={(v) => usd(Number(v), { compact: true })} />
              <YAxis type="category" dataKey="short" {...axisProps} width={86} />
              <Tooltip
                cursor={{ fill: 'rgba(27,105,181,.05)' }}
                content={<VizTooltip formatter={(v) => usd(Number(v))} />}
              />
              <Bar dataKey="valueUsd" name="Open value" radius={[0, 4, 4, 0]} maxBarSize={18}
                label={{ position: 'right', formatter: (v: number) => usd(v, { compact: true }), fill: '#5b7187', fontSize: 11 }}>
                {(breakdown.data?.byStage ?? []).filter((s) => !['won', 'lost'].includes(s.stage)).map((s, i) => (
                  <Cell key={s.stage} fill={SEQ[Math.min(i, SEQ.length - 1)]} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>
      </div>

      {/* ── forecast + priorities + live ──────────────────────────────────── */}
      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)_minmax(0,0.95fr)]">
        <Card>
          <CardHead title="Forecast" hint="Deals grouped by win score, value weighted by the coach" />
          <div className="space-y-3 px-4 pb-4">
            {(o?.forecast ?? []).map((f) => {
              const share = o && o.pipelineUsd ? (f.valueUsd / o.pipelineUsd) * 100 : 0;
              return (
                <div key={f.category}>
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-[12.5px] font-medium text-ink-700">
                      <span className="h-2 w-2 rounded-[2px]" style={{ background: FORECAST_COLOUR[f.category] }} />
                      {f.category === 'best_case' ? 'Best case' : titleCase(f.category)}
                    </span>
                    <span className="tnum text-[12.5px] font-semibold text-ink-900">{usd(f.weightedUsd, { compact: true })}</span>
                  </div>
                  <div className="mt-1.5 h-[6px] w-full overflow-hidden rounded-full bg-ink-100">
                    <div className="h-full rounded-full" style={{ width: `${share}%`, background: FORECAST_COLOUR[f.category] }} />
                  </div>
                  <div className="mt-1 flex justify-between text-[11px] text-ink-400">
                    <span>{f.deals} deals · {usd(f.valueUsd, { compact: true })} gross</span>
                    <span className="tnum">{pct(share)} of pipeline</span>
                  </div>
                </div>
              );
            })}
            <p className="border-t border-ink-100 pt-2.5 text-[11px] leading-relaxed text-ink-400">
              Commit = win score 70+. Best case = 45–69. Pipeline = below 45. Weighting multiplies deal
              value by its score, so the commit figure is what the coach expects to land, not the gross ask.
            </p>
          </div>
        </Card>

        <Card>
          <CardHead
            title="What to do today"
            hint="One next action per deal, ranked by value at stake"
            right={<Link to="/coach" className="text-[11.5px] font-medium text-brand-600 hover:underline">Deal coach →</Link>}
          />
          <div className="divide-y divide-ink-50">
            {coaching.loading ? (
              <div className="space-y-2 p-4">{Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-10" />)}</div>
            ) : (coaching.data?.actionsToday ?? []).length === 0 ? (
              <EmptyState title="Nothing outstanding" hint="Every open deal has a dated next step." />
            ) : (
              (coaching.data?.actionsToday ?? []).slice(0, 6).map((a) => (
                <Link key={`${a.ref}-${a.id}`} to={`/pipeline?deal=${a.id}`} className="flex items-start gap-3 px-4 py-2.5 hover:bg-brand-50/40">
                  <ScoreDial score={a.score} size={34} />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-baseline gap-2">
                      <span className="truncate text-[12.5px] font-medium text-ink-900">{a.title}</span>
                      <span className="tnum ml-auto shrink-0 text-[11.5px] font-semibold text-ink-600">{usd(a.valueUsd, { compact: true })}</span>
                    </div>
                    <div className="mt-0.5 truncate text-[11.5px] text-ink-400">
                      <span className="tnum">{a.ref}</span> · {a.company}
                    </div>
                  </div>
                  <ArrowUpRight size={14} className="mt-1 shrink-0 text-ink-300" />
                </Link>
              ))
            )}
          </div>
        </Card>

        <Card className="flex flex-col">
          <CardHead title="Live activity" hint="Events as the channels and automations fire" />
          <div className="flex-1 divide-y divide-ink-50 overflow-y-auto" style={{ maxHeight: 320 }}>
            {events.length === 0 ? (
              <EmptyState
                title="Listening for traffic"
                hint="Open the channel simulator to push an enquiry through the live pipeline."
                icon={<MessageSquare size={20} />}
              />
            ) : (
              events.slice(0, 14).map((e, i) => <EventRow key={i} e={e} />)
            )}
          </div>
          <div className="border-t border-ink-100 px-4 py-2">
            <Link to="/simulator" className="text-[11.5px] font-medium text-brand-600 hover:underline">
              Send a test enquiry →
            </Link>
          </div>
        </Card>
      </div>

      {/* ── risk table ────────────────────────────────────────────────────── */}
      <Card>
        <CardHead
          title="Deals needing intervention"
          hint="Scored below the benchmark for their stage, or carrying an unresolved risk"
          right={<Link to="/coach" className="text-[11.5px] font-medium text-brand-600 hover:underline">All deals →</Link>}
        />
        <div className="overflow-x-auto">
          <table className="w-full text-[12.5px]">
            <thead>
              <tr className="border-y border-ink-100 bg-ink-50/60">
                {['Reference', 'Account', 'Stage', 'Score vs stage', 'Risk', 'Recommended remedy', 'Value'].map((h, i) => (
                  <th key={h} className={`micro px-4 py-2 ${i >= 6 ? 'text-right' : 'text-left'}`}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {(coaching.data?.atRisk ?? []).slice(0, 7).map((d) => {
                const risk = d.coaching.risks[0];
                return (
                  <tr key={d.id} className="border-b border-ink-50 last:border-0 hover:bg-brand-50/30">
                    <td className="px-4 py-2.5">
                      <Link to={`/pipeline?deal=${d.id}`} className="tnum font-medium text-brand-600 hover:underline">{d.ref}</Link>
                    </td>
                    <td className="px-4 py-2.5">
                      <div className="truncate max-w-[200px] text-ink-900">{d.company}</div>
                      <div className="text-[11px] text-ink-400">{d.country}</div>
                    </td>
                    <td className="px-4 py-2.5"><Badge tone="neutral">{stageShort(stages, d.stage)}</Badge></td>
                    <td className="px-4 py-2.5">
                      <div className="flex items-center gap-2">
                        <span className="tnum font-semibold text-ink-900">{d.coaching.score}</span>
                        <span className="text-ink-300">/</span>
                        <span className="tnum text-ink-400">{d.coaching.benchmark}</span>
                      </div>
                    </td>
                    <td className="px-4 py-2.5">
                      {risk ? (
                        <Badge tone={risk.severity === 'critical' ? 'crit' : risk.severity === 'high' ? 'alert' : 'warn'}>
                          {risk.label}
                        </Badge>
                      ) : <span className="text-ink-300">—</span>}
                    </td>
                    <td className="px-4 py-2.5 text-ink-500">
                      <span className="line-clamp-2 max-w-[380px]">{risk?.remedy ?? '—'}</span>
                    </td>
                    <td className="tnum px-4 py-2.5 text-right font-semibold text-ink-900">{usd(d.value_usd, { compact: true })}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Card>

      {/* ── channel + product ─────────────────────────────────────────────── */}
      <div className="grid gap-4 lg:grid-cols-2">
        <ChartCard
          title="Channel performance"
          hint="Volume and conversion by the route the enquiry arrived on"
          height={210}
          table={{
            columns: ['Channel', 'Enquiries', 'Won', 'Value'],
            rows: (breakdown.data?.byChannel ?? []).map((c) => [titleCase(c.channel), c.leads, c.won, usd(c.value_usd)]),
          }}
        >
          <ResponsiveContainer width="100%" height={206}>
            <BarChart data={breakdown.data?.byChannel ?? []} margin={{ top: 14, right: 10, left: -20, bottom: 0 }} barCategoryGap={10}>
              <CartesianGrid {...gridProps} />
              <XAxis dataKey="channel" {...axisProps} tickFormatter={titleCase} />
              <YAxis {...axisProps} width={46} />
              <Tooltip cursor={{ fill: 'rgba(27,105,181,.05)' }} content={<VizTooltip labelFormatter={(l) => titleCase(String(l))} />} />
              <Bar dataKey="leads" name="Enquiries" fill={SEQ[4]} radius={[4, 4, 0, 0]} maxBarSize={38}
                label={{ position: 'top', fill: '#5b7187', fontSize: 11 }} />
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>

        <Card>
          <CardHead title="Most-requested products" hint="By enquiry value across the open and won pipeline" />
          <div className="divide-y divide-ink-50">
            {(breakdown.data?.byProduct ?? []).slice(0, 6).map((p, i) => {
              const top = breakdown.data?.byProduct?.[0]?.valueUsd ?? 1;
              return (
                <div key={p.sku} className="flex items-center gap-3 px-4 py-2">
                  <span className="tnum w-5 shrink-0 text-[11px] font-semibold text-ink-300">{i + 1}</span>
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-[12.5px] text-ink-900">{p.name}</div>
                    <div className="mt-1 h-[4px] w-full overflow-hidden rounded-full bg-ink-100">
                      <div className="h-full rounded-full" style={{ width: `${(p.valueUsd / top) * 100}%`, background: SEQ[4] }} />
                    </div>
                  </div>
                  <div className="shrink-0 text-right">
                    <div className="tnum text-[12.5px] font-semibold text-ink-900">{usd(p.valueUsd, { compact: true })}</div>
                    <div className="text-[10.5px] text-ink-400">{p.enquiries} enquiries</div>
                  </div>
                </div>
              );
            })}
          </div>
        </Card>
      </div>
    </div>
  );
}

function EventRow({ e }: { e: StreamEvent }) {
  const map: Record<string, { icon: typeof Mail; tone: string; text: string }> = {
    'lead.created': { icon: Globe, tone: 'text-brand-600', text: `New enquiry ${(e.lead as { ref?: string })?.ref ?? ''} — ${(e.lead as { company?: string })?.company ?? 'unknown'}` },
    'lead.updated': { icon: Target, tone: 'text-ink-500', text: `Deal updated — ${(e.lead as { ref?: string })?.ref ?? ''}` },
    'message.created': { icon: Mail, tone: 'text-accent-600', text: 'Reply sent on an enquiry' },
    'automation.fired': { icon: Zap, tone: 'text-brand-600', text: `${e.automation as string} — ${e.detail as string}` },
    'ticket.created': { icon: TicketCheck, tone: 'text-alert-600', text: `Ticket raised — ${(e.ticket as { ref?: string })?.ref ?? ''}` },
    'ticket.updated': { icon: TicketCheck, tone: 'text-ink-500', text: 'Ticket updated' },
  };
  const m = map[e.type] ?? { icon: Zap, tone: 'text-ink-400', text: e.type };
  const Icon = m.icon;
  return (
    <div className="flex items-start gap-2.5 px-4 py-2 animate-rise">
      <Icon size={13} className={`mt-0.5 shrink-0 ${m.tone}`} strokeWidth={2} />
      <div className="min-w-0 flex-1">
        <p className="text-[12px] leading-snug text-ink-700 line-clamp-2">{m.text}</p>
        <p className="text-[10.5px] text-ink-400">{relTime(e.at as string)}</p>
      </div>
    </div>
  );
}
