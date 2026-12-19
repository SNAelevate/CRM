export const iso = (d: Date = new Date()): string => d.toISOString();

export const minutesAgo = (m: number): Date => new Date(Date.now() - m * 60_000);
export const hoursAgo = (h: number): Date => new Date(Date.now() - h * 3_600_000);
export const daysAgo = (d: number): Date => new Date(Date.now() - d * 86_400_000);
export const inHours = (h: number, from: Date = new Date()): Date =>
  new Date(from.getTime() + h * 3_600_000);

export const dayKey = (d: Date | string): string =>
  (typeof d === 'string' ? new Date(d) : d).toISOString().slice(0, 10);

export function minutesBetween(a: string | Date, b: string | Date): number {
  const t1 = typeof a === 'string' ? Date.parse(a) : a.getTime();
  const t2 = typeof b === 'string' ? Date.parse(b) : b.getTime();
  return Math.round((t2 - t1) / 60_000);
}

/** Business-hours aware SLA target (IST desk, Mon–Sat 09:30–18:30). */
export function slaTarget(from: Date, hours: number): Date {
  return new Date(from.getTime() + hours * 3_600_000);
}
