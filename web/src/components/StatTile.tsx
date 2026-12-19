import clsx from 'clsx';
import type { ReactNode } from 'react';
import { Meter } from './ui';

/**
 * A headline number. No plot, so no hover layer — the supporting line carries
 * the comparison that a sparkline would otherwise imply.
 */
export function StatTile({
  label,
  value,
  unit,
  support,
  tone = 'neutral',
  meter,
  icon,
  onClick,
}: {
  label: string;
  value: ReactNode;
  unit?: string;
  support?: ReactNode;
  tone?: 'neutral' | 'good' | 'warn' | 'crit' | 'brand';
  meter?: { value: number; max?: number };
  icon?: ReactNode;
  onClick?: () => void;
}) {
  const valueTone = {
    neutral: 'text-ink-900',
    brand: 'text-brand-600',
    good: 'text-good-600',
    warn: 'text-warn-600',
    crit: 'text-crit-600',
  }[tone];
  const meterColour = {
    neutral: 'var(--viz-seq-4)',
    brand: 'var(--viz-seq-5)',
    good: '#15803d',
    warn: '#b4760e',
    crit: '#b9444f',
  }[tone];

  const Tag = onClick ? 'button' : 'div';
  return (
    <Tag
      onClick={onClick}
      className={clsx(
        'card flex flex-col gap-1.5 px-3.5 py-3 text-left w-full',
        onClick && 'transition-colors hover:border-brand-300 hover:bg-brand-50/40',
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <span className="micro leading-tight">{label}</span>
        {icon ? <span className="text-ink-300">{icon}</span> : null}
      </div>
      <div className="flex items-baseline gap-1">
        <span className={clsx('tnum text-[22px] font-semibold leading-none tracking-[-0.02em]', valueTone)}>{value}</span>
        {unit ? <span className="text-[11.5px] font-medium text-ink-400">{unit}</span> : null}
      </div>
      {meter ? <Meter value={meter.value} max={meter.max ?? 100} colour={meterColour} height={4} /> : null}
      {support ? <div className="text-[11.5px] leading-snug text-ink-400">{support}</div> : null}
    </Tag>
  );
}
