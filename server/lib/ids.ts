import { randomBytes, randomUUID } from 'node:crypto';
import { get } from '../db/index.ts';

export const uid = (prefix = ''): string =>
  prefix ? `${prefix}_${randomBytes(8).toString('hex')}` : randomUUID();

/** Human-facing reference numbers: ENQ-2026-0481, TKT-2026-0117, PI-2026-0093 */
export function ref(kind: 'ENQ' | 'TKT' | 'PI' | 'QT' | 'SO', seq: number, year = new Date().getFullYear()): string {
  return `${kind}-${year}-${String(seq).padStart(4, '0')}`;
}

/**
 * Next human reference for a series, derived from the highest existing number.
 * Avoids the collision you get from COUNT(*)-based numbering after deletes or
 * when a seeded dataset already occupies part of the range.
 */
export function nextRef(table: 'leads' | 'tickets' | 'orders', kind: 'ENQ' | 'TKT' | 'PI' | 'QT' | 'SO'): string {
  const row = get<{ n: number }>(
    `SELECT COALESCE(MAX(CAST(substr(ref, -4) AS INTEGER)), 0) AS n FROM ${table} WHERE ref LIKE ?`,
    `${kind}-%`,
  );
  return `${kind}-${new Date().getFullYear()}-${String((row?.n ?? 0) + 1).padStart(4, '0')}`;
}
