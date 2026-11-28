import { User } from '../types';

export type SuspensionUser = Pick<User, 'accountStatus' | 'suspendedUntil'>;

/**
 * A suspension is active only while `suspendedUntil` is in the future. The
 * server lazily clears expired rows, so an old SUSPENDED status alone never
 * blocks the account (matches the login/refresh checks).
 */
export function activeSuspension(
  user: SuspensionUser | null | undefined,
  now: Date = new Date(),
): { until: Date } | null {
  if (!user || user.accountStatus !== 'SUSPENDED' || !user.suspendedUntil) return null;
  const until = new Date(user.suspendedUntil);
  if (Number.isNaN(until.getTime()) || until.getTime() <= now.getTime()) return null;
  return { until };
}

export function formatSuspensionTime(until: Date | string | number): string {
  const date = until instanceof Date ? until : new Date(until);
  if (Number.isNaN(date.getTime())) return 'the end of the suspension period';
  return date.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}
