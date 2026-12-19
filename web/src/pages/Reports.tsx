import {
  Bar, BarChart, CartesianGrid, Cell, Legend, Line, LineChart, ResponsiveContainer,
  Tooltip, XAxis, YAxis,
} from 'recharts';
import { api } from '../lib/api';
import { useFetch } from '../lib/stream';
import { usd, num, pct, mins, titleCase } from '../lib/format';
import { SERIES, SEQ } from '../lib/viz';
import { ChartCard, VizTooltip, axisProps, gridProps } from '../components/charts';
import { Avatar, Badge, Card, CardHead, Meter, Skeleton } from '../components/ui';
import { shortDate } from '../lib/format';

interface Breakdown {
  byChannel: Array<{ channel: string; leads: number; value_usd: number; won: number; avg_response_mins: number }>;
  byRegion: Array<{ region: string; leads: number; value_usd: number; won: number }>;
  byOwner: Array<{ id: string; name: string; initials: string; territory: string; leads: number; open: number; won: number; pipeline_usd: number; avg_response_mins: number }>;
  byProduct: Array<{ sku: string; name: string; enquiries: number; valueUsd: number; units: number }>;
  lostReasons: Array<{ lost_reason: string; n: number }>;
  byStage: Array<{ stage: string; label: string; short: string; count: number; valueUsd: number; probability: number }>;
}

interface Point {
  day: string; leads_new: number; ai_replies: number; human_replies: number;
  sla_met: number; sla_total: number; won_usd: number; leads_won: number;
}

export function Reports({ revision }: { revision: number }) {
  const b = useFetch(() => api.get<Breakdown>('/analytics/breakdown'), [revision]);
  const t = useFetch(() => api.get<{ series: Point[] }>('/analytics/timeseries?days=90'), [revision]);

  const points = (t.data?.series ?? []).map((p) => ({
    ...p,
    sla_pct: p.sla_total ? Math.round((p.sla_met / p.sla_total) * 100) : 0,
    ai_share: p.ai_replies + p.human_replies ? Math.round((p.ai_replies / (p.ai_replies + p.human_replies)) * 100) : 0,
  }));

  if (b.loading || t.loading) {
    return <div className="grid gap-4 p-4 lg:grid-cols-2 lg:p-5">{Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-64" />)}</div>;
  }

  return (
    <div className="space-y-4 p-4 lg:p-5">
      <div className="grid gap-4 lg:grid-cols-2">
        <ChartCard
          title="Agent share of replies"
          hint="Percentage of outbound replies drafted by the agent, against SLA compliance over 90 days"
          height={250}
          legend={[{ label: 'Agent share of replies', colour: SERIES[0] }, { label: 'SLA met', colour: SERIES[1] }]}
          table={{
            columns: ['Day', 'Agent share', 'SLA met'],
            rows: points.slice(-21).reverse().map((p) => [shortDate(p.day), `${p.ai_share}%`, `${p.sla_pct}%`]),
          }}
        >
          <ResponsiveContainer width="100%" height={246}>
            <LineChart data={points} margin={{ top: 8, right: 14, left: -20, bottom: 0 }}>
              <CartesianGrid {...gridProps} />
              <XAxis dataKey="day" {...axisProps} tickFormatter={shortDate} minTickGap={40} />
              <YAxis {...axisProps} width={46} unit="%" domain={[0, 100]} />
              <Tooltip content={<VizTooltip labelFormatter={(l) => shortDate(String(l))} formatter={(v) => `${v}%`} />} />
              <Line type="monotone" dataKey="ai_share" name="Agent share of replies" stroke={SERIES[0]} strokeWidth={2} dot={false} />
              <Line type="monotone" dataKey="sla_pct" name="SLA met" stroke={SERIES[1]} strokeWidth={2} dot={false} />
            </LineChart>
          </ResponsiveContainer>
        </ChartCard>

        <ChartCard
          title="Pipeline by region"
          hint="Open and won value by export region"
          height={300}
          table={{
            columns: ['Region', 'Enquiries', 'Won', 'Value'],
            rows: b.data!.byRegion.map((r) => [r.region, r.leads, r.won, usd(r.value_usd)]),
          }}
        >
          <ResponsiveContainer width="100%" height={296}>
            <BarChart layout="vertical" data={b.data!.byRegion} margin={{ top: 4, right: 58, left: 4, bottom: 0 }} barCategoryGap={6}>
              <CartesianGrid {...gridProps} horizontal={false} vertical />
              <XAxis type="number" {...axisProps} tickFormatter={(v) => usd(Number(v), { compact: true })} />
              <YAxis type="category" dataKey="region" {...axisProps} width={116} interval={0} />
              <Tooltip cursor={{ fill: 'rgba(27,105,181,.05)' }} content={<VizTooltip formatter={(v) => usd(Number(v))} />} />
              <Bar dataKey="value_usd" name="Pipeline value" radius={[0, 4, 4, 0]} maxBarSize={16}
                label={{ position: 'right', formatter: (v: number) => usd(v, { compact: true }), fill: '#5b7187', fontSize: 11 }}>
                {b.data!.byRegion.map((_, i) => <Cell key={i} fill={SEQ[Math.min(4, Math.floor(i / 2) + 2)]} />)}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>
      </div>

      <Card>
        <CardHead title="Export desk performance" hint="Load, conversion and responsiveness — executives carrying enquiries" />
        <div className="overflow-x-auto">
          <table className="w-full text-[12.5px]">
            <thead>
              <tr className="border-y border-ink-100 bg-ink-50/60">
                {['Executive', 'Territory', 'Enquiries', 'Open', 'Won', 'Win rate', 'Pipeline', 'Avg first response'].map((h, i) => (
                  <th key={h} className={`micro px-3 py-2 ${i >= 2 ? 'text-right' : 'text-left'}`}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {b.data!.byOwner.filter((o) => o.leads > 0).map((o) => {
                const closed = o.won + (o.leads - o.open - o.won);
                const winRate = closed > 0 ? (o.won / closed) * 100 : 0;
                return (
                  <tr key={o.id} className="border-b border-ink-50 last:border-0">
                    <td className="px-3 py-2.5">
                      <div className="flex items-center gap-2">
                        <Avatar initials={o.initials} name={o.name} size={24} />
                        <span className="font-medium text-ink-900">{o.name}</span>
                      </div>
                    </td>
                    <td className="px-3 py-2.5"><Badge tone="neutral">{o.territory}</Badge></td>
                    <td className="tnum px-3 py-2.5 text-right text-ink-700">{o.leads}</td>
                    <td className="tnum px-3 py-2.5 text-right text-ink-700">{o.open}</td>
                    <td className="tnum px-3 py-2.5 text-right text-good-600">{o.won}</td>
                    <td className="px-3 py-2.5">
                      <div className="ml-auto w-24">
                        <Meter value={winRate} colour={SEQ[4]} height={4} />
                        {/* A rate off one closed deal is not a rate — show what it rests on. */}
                        <div className="tnum mt-1 text-right text-[10.5px] text-ink-400">
                          {closed > 0 ? `${pct(winRate)} of ${closed} closed` : 'none closed yet'}
                        </div>
                      </div>
                    </td>
                    <td className="tnum px-3 py-2.5 text-right font-semibold text-ink-900">{usd(o.pipeline_usd, { compact: true })}</td>
                    <td className="tnum px-3 py-2.5 text-right text-ink-600">{o.avg_response_mins ? mins(o.avg_response_mins) : '—'}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Card>

      <div className="grid gap-4 lg:grid-cols-2">
        <ChartCard
          title="Response time by channel"
          hint="Average minutes to first reply — WhatsApp carries the tightest SLA"
          height={220}
          table={{
            columns: ['Channel', 'Avg minutes', 'Enquiries'],
            rows: b.data!.byChannel.map((c) => [titleCase(c.channel), Math.round(c.avg_response_mins), c.leads]),
          }}
        >
          <ResponsiveContainer width="100%" height={216}>
            <BarChart data={b.data!.byChannel} margin={{ top: 16, right: 10, left: -20, bottom: 0 }} barCategoryGap={10}>
              <CartesianGrid {...gridProps} />
              <XAxis dataKey="channel" {...axisProps} tickFormatter={titleCase} />
              <YAxis {...axisProps} width={46} unit="m" />
              <Tooltip cursor={{ fill: 'rgba(27,105,181,.05)' }} content={<VizTooltip labelFormatter={(l) => titleCase(String(l))} formatter={(v) => `${Math.round(Number(v))} min`} />} />
              <Bar dataKey="avg_response_mins" name="First response" fill={SEQ[3]} radius={[4, 4, 0, 0]} maxBarSize={34}
                label={{ position: 'top', formatter: (v: number) => Math.round(v), fill: '#5b7187', fontSize: 11 }} />
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>

        <Card>
          <CardHead title="Why deals were lost" hint="Recorded at close — the input to next quarter's objection library" />
          <div className="divide-y divide-ink-50">
            {b.data!.lostReasons.length === 0 ? (
              <p className="px-4 py-6 text-center text-[12px] text-ink-400">No closed-lost deals recorded.</p>
            ) : (
              b.data!.lostReasons.map((r) => (
                <div key={r.lost_reason} className="flex items-start gap-3 px-4 py-2.5">
                  <span className="tnum mt-0.5 shrink-0 rounded bg-crit-50 px-1.5 py-0.5 text-[11px] font-semibold text-crit-600">{r.n}</span>
                  <p className="text-[12.5px] leading-snug text-ink-700">{r.lost_reason}</p>
                </div>
              ))
            )}
          </div>
        </Card>
      </div>
    </div>
  );
}
