import { useState, type ReactNode } from 'react';
import clsx from 'clsx';
import { Card, CardHead } from './ui';
import { AXIS, GRID } from '../lib/viz';

/* ── chart frame with a built-in table view ───────────────────────────────── */

export function ChartCard({
  title,
  hint,
  right,
  legend,
  table,
  height = 220,
  children,
}: {
  title: string;
  hint?: string;
  right?: ReactNode;
  legend?: Array<{ label: string; colour: string }>;
  table?: { columns: string[]; rows: Array<Array<string | number>> };
  height?: number;
  children: ReactNode;
}) {
  const [showTable, setShowTable] = useState(false);
  return (
    <Card className="flex flex-col">
      <CardHead
        title={title}
        hint={hint}
        right={
          <>
            {right}
            {table ? (
              <button
                onClick={() => setShowTable((s) => !s)}
                className={clsx(
                  'rounded px-1.5 py-1 text-[11px] font-medium transition-colors',
                  showTable ? 'bg-ink-900 text-white' : 'text-ink-400 hover:bg-ink-100 hover:text-ink-600',
                )}
                title={showTable ? 'Show chart' : 'Show the numbers'}
              >
                {showTable ? 'Chart' : 'Data'}
              </button>
            ) : null}
          </>
        }
      />
      {legend && legend.length > 1 ? (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 px-4 pb-2">
          {legend.map((l) => (
            <span key={l.label} className="inline-flex items-center gap-1.5 text-[11.5px] text-ink-500">
              <span className="h-2 w-2 rounded-[2px]" style={{ background: l.colour }} />
              {l.label}
            </span>
          ))}
        </div>
      ) : null}
      <div className="px-2 pb-3" style={{ minHeight: height }}>
        {showTable && table ? (
          <div className="max-h-[260px] overflow-auto px-2">
            <table className="w-full text-[12px]">
              <thead className="sticky top-0 bg-white">
                <tr className="border-b border-ink-100">
                  {table.columns.map((c, i) => (
                    <th key={c} className={clsx('micro py-1.5', i === 0 ? 'text-left' : 'text-right')}>{c}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {table.rows.map((row, ri) => (
                  <tr key={ri} className="border-b border-ink-50 last:border-0">
                    {row.map((cell, ci) => (
                      <td key={ci} className={clsx('py-1.5 tnum', ci === 0 ? 'text-left text-ink-700' : 'text-right text-ink-600')}>{cell}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          children
        )}
      </div>
    </Card>
  );
}

/* ── recharts shared props ────────────────────────────────────────────────── */

export const axisProps = {
  stroke: GRID,
  tick: { fill: AXIS, fontSize: 11 },
  tickLine: false,
  axisLine: { stroke: GRID },
} as const;

export const gridProps = {
  stroke: GRID,
  strokeDasharray: '0',
  vertical: false,
} as const;

/** Tooltip in the system's text inks — series colour appears only as a swatch. */
export function VizTooltip({
  active,
  payload,
  label,
  formatter,
  labelFormatter,
}: {
  active?: boolean;
  payload?: Array<{ name?: string; value?: number | string; color?: string; dataKey?: string | number }>;
  label?: string | number;
  formatter?: (v: number | string, name: string) => string;
  labelFormatter?: (l: string | number) => string;
}) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-lg border border-ink-100 bg-white px-2.5 py-2 shadow-[0_4px_14px_rgba(10,31,54,.1)]">
      {label !== undefined ? (
        <div className="micro mb-1.5">{labelFormatter ? labelFormatter(label) : String(label)}</div>
      ) : null}
      <div className="flex flex-col gap-1">
        {payload.map((p, i) => (
          <div key={i} className="flex items-center gap-2 text-[12px]">
            <span className="h-2 w-2 shrink-0 rounded-[2px]" style={{ background: p.color }} />
            <span className="text-ink-500">{p.name}</span>
            <span className="tnum ml-auto font-medium text-ink-900">
              {formatter ? formatter(p.value ?? 0, String(p.name ?? '')) : String(p.value)}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}
