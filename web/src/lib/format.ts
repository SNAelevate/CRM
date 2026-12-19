export const usd = (n: number | null | undefined, opts: { compact?: boolean } = {}): string => {
  const v = Number(n ?? 0);
  if (opts.compact) {
    if (Math.abs(v) >= 1_000_000) return `$${(v / 1_000_000).toFixed(v >= 10_000_000 ? 0 : 1)}M`;
    if (Math.abs(v) >= 1_000) return `$${Math.round(v / 1_000)}k`;
    return `$${v}`;
  }
  return `$${v.toLocaleString('en-US', { maximumFractionDigits: 0 })}`;
};

export const num = (n: number | null | undefined): string => Number(n ?? 0).toLocaleString('en-US');

export const pct = (n: number | null | undefined): string => `${Math.round(Number(n ?? 0))}%`;

export function relTime(value: string | null | undefined): string {
  if (!value) return '—';
  const diff = Date.now() - Date.parse(value);
  const mins = Math.round(diff / 60_000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins} min ago`;
  const hours = Math.round(mins / 60);
  if (hours < 24) return `${hours} hr ago`;
  const days = Math.round(hours / 24);
  if (days < 31) return `${days} day${days === 1 ? '' : 's'} ago`;
  const months = Math.round(days / 30);
  return `${months} mo ago`;
}

export function untilTime(value: string | null | undefined): { label: string; overdue: boolean } {
  if (!value) return { label: '—', overdue: false };
  const diff = Date.parse(value) - Date.now();
  const overdue = diff < 0;
  const mins = Math.abs(Math.round(diff / 60_000));
  const label =
    mins < 60 ? `${mins}m` : mins < 1440 ? `${Math.round(mins / 60)}h` : `${Math.round(mins / 1440)}d`;
  return { label: overdue ? `${label} over` : `in ${label}`, overdue };
}

export const shortDate = (value: string | null | undefined): string =>
  value ? new Date(value).toLocaleDateString('en-GB', { day: '2-digit', month: 'short' }) : '—';

export const longDate = (value: string | null | undefined): string =>
  value ? new Date(value).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) : '—';

export const clockTime = (value: string | null | undefined): string =>
  value ? new Date(value).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }) : '—';

export const mins = (n: number | null | undefined): string => {
  const v = Number(n ?? 0);
  if (v < 60) return `${Math.round(v)} min`;
  if (v < 1440) return `${(v / 60).toFixed(1)} hr`;
  return `${(v / 1440).toFixed(1)} d`;
};

export const titleCase = (s: string): string =>
  s.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());

export const initialsOf = (name: string): string =>
  name.split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0]?.toUpperCase()).join('');
