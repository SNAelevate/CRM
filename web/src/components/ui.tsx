import clsx from 'clsx';
import type { ReactNode } from 'react';
import { useEffect, useState } from 'react';

/* ── surfaces ─────────────────────────────────────────────────────────────── */

export function Card({ className, children }: { className?: string; children: ReactNode }) {
  return <div className={clsx('card', className)}>{children}</div>;
}

export function CardHead({
  title,
  hint,
  right,
  className,
}: { title: ReactNode; hint?: ReactNode; right?: ReactNode; className?: string }) {
  return (
    <div className={clsx('flex items-start justify-between gap-4 px-4 pt-3.5 pb-3', className)}>
      <div className="min-w-0">
        <h3 className="text-[13px] font-semibold text-ink-900 leading-tight">{title}</h3>
        {hint ? <p className="text-[11.5px] text-ink-400 mt-0.5 leading-snug">{hint}</p> : null}
      </div>
      {right ? <div className="shrink-0 flex items-center gap-1.5">{right}</div> : null}
    </div>
  );
}

export function Section({ title, hint, right, children }: { title: string; hint?: string; right?: ReactNode; children: ReactNode }) {
  return (
    <section>
      <div className="flex items-end justify-between gap-4 mb-2.5">
        <div>
          <h2 className="text-[15px] font-semibold tracking-[-0.01em] text-ink-900">{title}</h2>
          {hint ? <p className="text-[12px] text-ink-400 mt-0.5">{hint}</p> : null}
        </div>
        {right}
      </div>
      {children}
    </section>
  );
}

/* ── labels ───────────────────────────────────────────────────────────────── */

const TONES = {
  neutral: 'bg-ink-100 text-ink-600',
  brand: 'bg-brand-50 text-brand-600 ring-1 ring-brand-100',
  accent: 'bg-accent-50 text-accent-600 ring-1 ring-accent-200',
  good: 'bg-good-50 text-good-600',
  warn: 'bg-warn-50 text-warn-600',
  alert: 'bg-alert-50 text-alert-600',
  crit: 'bg-crit-50 text-crit-600',
  solid: 'bg-ink-900 text-white',
} as const;

export function Badge({
  children,
  tone = 'neutral',
  dot,
  className,
}: { children: ReactNode; tone?: keyof typeof TONES; dot?: string; className?: string }) {
  return (
    <span
      className={clsx(
        'inline-flex items-center gap-1.5 rounded-full px-2 py-[3px] text-[11px] font-medium whitespace-nowrap',
        TONES[tone],
        className,
      )}
    >
      {dot ? <span className="h-1.5 w-1.5 rounded-full" style={{ background: dot }} /> : null}
      {children}
    </span>
  );
}

export function Avatar({ initials, name, size = 28, tone = 'brand' }: { initials?: string | null; name?: string; size?: number; tone?: 'brand' | 'ink' | 'ai' }) {
  const text = initials ?? (name ? name.split(/\s+/).slice(0, 2).map((p) => p[0]).join('') : '?');
  const tones = {
    brand: 'bg-brand-100 text-brand-700',
    ink: 'bg-ink-100 text-ink-600',
    ai: 'bg-accent-50 text-accent-600 ring-1 ring-accent-200',
  };
  return (
    <span
      className={clsx('inline-flex shrink-0 items-center justify-center rounded-full font-semibold', tones[tone])}
      style={{ width: size, height: size, fontSize: Math.max(9, size * 0.36) }}
      title={name}
    >
      {text?.toUpperCase()}
    </span>
  );
}

/* ── controls ─────────────────────────────────────────────────────────────── */

const BUTTONS = {
  primary: 'bg-brand-500 text-white hover:bg-brand-600 shadow-[0_1px_2px_rgba(16,42,69,.12)]',
  accent: 'bg-accent-500 text-white hover:bg-accent-600',
  secondary: 'bg-white text-ink-700 ring-1 ring-ink-200 hover:bg-ink-50',
  ghost: 'text-ink-600 hover:bg-ink-100',
  dark: 'bg-ink-900 text-white hover:bg-ink-800',
} as const;

export function Button({
  children,
  variant = 'secondary',
  size = 'md',
  className,
  ...rest
}: {
  children: ReactNode;
  variant?: keyof typeof BUTTONS;
  size?: 'sm' | 'md';
} & React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      {...rest}
      className={clsx(
        'inline-flex items-center justify-center gap-1.5 rounded-md font-medium transition-colors disabled:opacity-45 disabled:cursor-not-allowed',
        size === 'sm' ? 'h-7 px-2.5 text-[12px]' : 'h-8.5 px-3 text-[12.5px]',
        BUTTONS[variant],
        className,
      )}
    >
      {children}
    </button>
  );
}

export function Field({ label, children, hint }: { label: string; children: ReactNode; hint?: string }) {
  return (
    <label className="block">
      <span className="micro block mb-1">{label}</span>
      {children}
      {hint ? <span className="block text-[11px] text-ink-400 mt-1">{hint}</span> : null}
    </label>
  );
}

export const inputClass =
  'w-full rounded-md border border-ink-200 bg-white px-2.5 py-1.5 text-[13px] text-ink-900 placeholder:text-ink-300 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/15';

export function Tabs<T extends string>({
  value,
  onChange,
  items,
}: { value: T; onChange: (v: T) => void; items: Array<{ id: T; label: string; count?: number }> }) {
  return (
    <div className="flex items-center gap-0.5 rounded-lg bg-ink-100 p-0.5">
      {items.map((it) => (
        <button
          key={it.id}
          onClick={() => onChange(it.id)}
          className={clsx(
            'inline-flex items-center gap-1.5 rounded-[6px] px-2.5 h-7 text-[12px] font-medium transition-colors',
            value === it.id ? 'bg-white text-ink-900 shadow-[0_1px_2px_rgba(16,42,69,.08)]' : 'text-ink-500 hover:text-ink-700',
          )}
        >
          {it.label}
          {it.count !== undefined ? (
            <span className={clsx('tnum text-[10.5px]', value === it.id ? 'text-brand-600' : 'text-ink-400')}>{it.count}</span>
          ) : null}
        </button>
      ))}
    </div>
  );
}

/* ── data display ─────────────────────────────────────────────────────────── */

export function Meter({ value, max = 100, colour = 'var(--viz-seq-5)', height = 5 }: { value: number; max?: number; colour?: string; height?: number }) {
  const pctValue = Math.max(0, Math.min(100, (value / max) * 100));
  return (
    <div className="w-full rounded-full bg-ink-100 overflow-hidden" style={{ height }} role="presentation">
      <div className="h-full rounded-full transition-[width] duration-500" style={{ width: `${pctValue}%`, background: colour }} />
    </div>
  );
}

/** Win-score dial: value against the stage benchmark, not in the abstract. */
export function ScoreDial({ score, benchmark, size = 64 }: { score: number; benchmark?: number; size?: number }) {
  const r = (size - 8) / 2;
  const c = 2 * Math.PI * r;
  const colour = score >= 70 ? 'var(--viz-seq-6)' : score >= 40 ? 'var(--viz-seq-4)' : score >= 25 ? '#b4760e' : '#b9444f';
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--color-ink-100)" strokeWidth={5} />
        <circle
          cx={size / 2} cy={size / 2} r={r} fill="none" stroke={colour} strokeWidth={5} strokeLinecap="round"
          strokeDasharray={c} strokeDashoffset={c - (c * Math.min(100, score)) / 100}
          style={{ transition: 'stroke-dashoffset .6s ease' }}
        />
        {benchmark !== undefined ? (
          <circle
            cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--color-ink-300)" strokeWidth={5}
            strokeDasharray={`2 ${c}`} strokeDashoffset={-(c * Math.min(100, benchmark)) / 100 + 1}
          />
        ) : null}
      </svg>
      <div className="absolute inset-0 grid place-items-center">
        <span className="tnum font-semibold text-ink-900" style={{ fontSize: size * 0.3 }}>{score}</span>
      </div>
    </div>
  );
}

export function EmptyState({ title, hint, icon }: { title: string; hint?: string; icon?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center gap-2 py-12 px-6 text-center">
      {icon ? <div className="text-ink-300">{icon}</div> : null}
      <p className="text-[13px] font-medium text-ink-600">{title}</p>
      {hint ? <p className="text-[12px] text-ink-400 max-w-sm">{hint}</p> : null}
    </div>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return <div className={clsx('animate-pulse rounded bg-ink-100', className)} />;
}

/* ── overlay ──────────────────────────────────────────────────────────────── */

export function Drawer({
  open,
  onClose,
  title,
  subtitle,
  width = 720,
  children,
}: { open: boolean; onClose: () => void; title: ReactNode; subtitle?: ReactNode; width?: number; children: ReactNode }) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = '';
    };
  }, [open, onClose]);

  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div className="absolute inset-0 bg-ink-900/25 backdrop-blur-[1px]" onClick={onClose} />
      <div
        className="relative h-full bg-ink-50 shadow-[-8px_0_32px_rgba(10,31,54,.14)] flex flex-col animate-rise w-full"
        style={{ maxWidth: width }}
        role="dialog"
        aria-modal="true"
      >
        <header className="flex items-start justify-between gap-4 border-b border-ink-100 bg-white px-5 py-3.5">
          <div className="min-w-0">
            <div className="text-[14px] font-semibold text-ink-900 truncate">{title}</div>
            {subtitle ? <div className="text-[12px] text-ink-400 mt-0.5">{subtitle}</div> : null}
          </div>
          <button onClick={onClose} className="rounded-md p-1.5 text-ink-400 hover:bg-ink-100 hover:text-ink-700" aria-label="Close">
            <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6"><path d="M4 4l8 8M12 4l-8 8" strokeLinecap="round" /></svg>
          </button>
        </header>
        <div className="flex-1 overflow-y-auto">{children}</div>
      </div>
    </div>
  );
}

export function Modal({ open, onClose, title, children, width = 520 }: { open: boolean; onClose: () => void; title: string; children: ReactNode; width?: number }) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 grid place-items-center p-4">
      <div className="absolute inset-0 bg-ink-900/30" onClick={onClose} />
      <div className="relative card w-full animate-rise" style={{ maxWidth: width }} role="dialog" aria-modal="true">
        <div className="flex items-center justify-between border-b border-ink-100 px-4 py-3">
          <h3 className="text-[14px] font-semibold text-ink-900">{title}</h3>
          <button onClick={onClose} className="rounded p-1 text-ink-400 hover:bg-ink-100" aria-label="Close">
            <svg width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6"><path d="M4 4l8 8M12 4l-8 8" strokeLinecap="round" /></svg>
          </button>
        </div>
        <div className="p-4">{children}</div>
      </div>
    </div>
  );
}

/** Copy-to-clipboard affordance used on references and document names. */
export function CopyChip({ value }: { value: string }) {
  const [done, setDone] = useState(false);
  return (
    <button
      onClick={() => {
        void navigator.clipboard?.writeText(value);
        setDone(true);
        setTimeout(() => setDone(false), 1400);
      }}
      className="tnum inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[11.5px] font-medium text-ink-500 hover:bg-ink-100"
      title="Copy reference"
    >
      {value}
      {done ? <span className="text-good-600">✓</span> : null}
    </button>
  );
}
