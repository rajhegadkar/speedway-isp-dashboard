import crypto from 'crypto';
import type { DatabaseSync } from 'node:sqlite';

/**
 * Returns the next free sequential id for `table` using the highest numeric suffix
 * among ids that start with `prefix` (e.g. prefix "INV-2026-" -> "INV-2026-1013").
 * Unlike COUNT(*)+1 this never collides after rows are deleted.
 */
export function nextSequentialId(
  db: DatabaseSync,
  table: 'customers' | 'invoices' | 'payments' | 'payment_groups' | 'internet_plans' | 'users',
  prefix: string,
  pad: number,
  start = 1
): string {
  const rows = db.prepare(`SELECT id FROM ${table} WHERE id LIKE ?`).all(`${prefix}%`) as Array<{ id: string }>;
  let max = start - 1;
  for (const r of rows) {
    const n = parseInt(String(r.id).slice(prefix.length), 10);
    if (Number.isFinite(n) && n > max) max = n;
  }
  return `${prefix}${String(max + 1).padStart(pad, '0')}`;
}

/** Collision-free id for log-style rows (audit logs, reminder logs). */
export function uniqueId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36).toUpperCase()}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
}

/** Writes an audit row; never throws (auditing must not break the main action). */
export function writeAudit(
  db: DatabaseSync,
  userName: string,
  action: string,
  entityType: string,
  entityId: string,
  details: string
) {
  try {
    db.prepare(
      `INSERT INTO audit_logs (id, user_name, action, entity_type, entity_id, details, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    ).run(uniqueId('AUD'), userName || 'System', action, entityType, entityId, details, new Date().toISOString());
  } catch (e) {
    console.error('Audit log write failed:', e);
  }
}

/** Rounds a currency value to 2 decimals, avoiding float residue like 0.0000000001. */
export function money(n: unknown): number {
  const v = typeof n === 'number' ? n : parseFloat(String(n));
  if (!Number.isFinite(v)) return 0;
  return Math.round((v + Number.EPSILON) * 100) / 100;
}
