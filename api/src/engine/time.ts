import { EngineError } from './types';

const MS_PER_YEAR = 365 * 24 * 60 * 60 * 1000;

/** ISO string -> Date. A string without an offset is interpreted as IST (+05:30). */
export function parseSnapshotTime(s: string): Date {
  let v = s.trim();
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(v)) v += ':00';
  if (!/(Z|[+-]\d{2}:?\d{2})$/i.test(v)) v += '+05:30';
  const d = new Date(v);
  if (Number.isNaN(d.getTime()))
    throw new EngineError('BAD_SNAPSHOT_TIME', `Invalid snapshot time: ${s}`);
  return d;
}

/** Index options expire at 15:30 IST on the expiry date. */
export function expiryInstant(expiry: string): Date {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(expiry)) {
    throw new EngineError('BAD_EXPIRY', `Expiry must be YYYY-MM-DD, got: ${expiry}`);
  }
  const d = new Date(`${expiry}T15:30:00+05:30`);
  if (Number.isNaN(d.getTime())) throw new EngineError('BAD_EXPIRY', `Invalid expiry: ${expiry}`);
  return d;
}

/** Years from snapshot to expiry using calendar time / 365. Throws if snapshot is at/after expiry. */
export function yearsToExpiry(snapshotTime: string, expiry: string): number {
  const ms = expiryInstant(expiry).getTime() - parseSnapshotTime(snapshotTime).getTime();
  if (ms <= 0) {
    throw new EngineError(
      'SNAPSHOT_AT_OR_AFTER_EXPIRY',
      'Snapshot time is at or after expiry (15:30 IST).',
    );
  }
  return ms / MS_PER_YEAR;
}
