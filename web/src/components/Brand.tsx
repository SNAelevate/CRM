/** SMB Connect wordmark. Deliberately not the SMB corporate logo — this is the
 *  internal product lockup that sits alongside it. */
export function BrandMark({ size = 30 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" fill="none" aria-hidden>
      <rect width="32" height="32" rx="7" fill="#1B69B5" />
      <path d="M9 11.5h14M16 11.5v11M16 22.5c-2.2 0-4-1.8-4-4v-3M16 22.5c2.2 0 4-1.8 4-4v-3"
        stroke="#fff" strokeWidth="2.1" strokeLinecap="round" />
      <circle cx="16" cy="11.5" r="1.7" fill="#E75B7E" />
    </svg>
  );
}

export function BrandLockup({ dark = false, subtitle = 'Export CRM' }: { dark?: boolean; subtitle?: string }) {
  return (
    <div className="flex items-center gap-2.5">
      <BrandMark size={28} />
      <div className="leading-none">
        <div className={`font-display text-[17px] tracking-[0.01em] ${dark ? 'text-white' : 'text-ink-900'}`}>
          SMB <span className={dark ? 'text-brand-300' : 'text-brand-500'}>Connect</span>
        </div>
        <div className={`mt-1 text-[9.5px] font-semibold uppercase tracking-[0.14em] ${dark ? 'text-ink-400' : 'text-ink-400'}`}>
          {subtitle}
        </div>
      </div>
    </div>
  );
}
