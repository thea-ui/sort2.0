import { describe, expect, it } from 'vitest';
import { activeSuspension, formatSuspensionTime } from '../suspension';

const makeUser = (overrides: { accountStatus?: 'ACTIVE' | 'SUSPENDED'; suspendedUntil?: string } = {}) => ({
  accountStatus: overrides.accountStatus,
  suspendedUntil: overrides.suspendedUntil,
});

describe('activeSuspension', () => {
  it('reports an active suspension only while the window is in the future', () => {
    const now = new Date('2026-11-19T08:00:00Z');
    const future = '2026-11-19T09:00:00Z';
    const past = '2026-11-19T07:00:00Z';

    expect(
      activeSuspension(makeUser({ accountStatus: 'SUSPENDED', suspendedUntil: future }), now)?.until.getTime(),
    ).toBe(new Date(future).getTime());
    expect(activeSuspension(makeUser({ accountStatus: 'SUSPENDED', suspendedUntil: past }), now)).toBeNull();
  });

  it('never blocks active or malformed accounts', () => {
    const now = new Date('2026-11-19T08:00:00Z');
    expect(activeSuspension(null, now)).toBeNull();
    expect(activeSuspension(makeUser({ accountStatus: 'ACTIVE' }), now)).toBeNull();
    expect(activeSuspension(makeUser({ accountStatus: 'SUSPENDED' }), now)).toBeNull();
    expect(
      activeSuspension(makeUser({ accountStatus: 'SUSPENDED', suspendedUntil: 'not-a-date' }), now),
    ).toBeNull();
  });
});

describe('formatSuspensionTime', () => {
  it('formats a usable suspension end time', () => {
    expect(formatSuspensionTime(new Date('2026-11-20T00:30:00+08:00'))).toContain('2026');
  });

  it('falls back for malformed input', () => {
    expect(formatSuspensionTime('garbage')).toBe('the end of the suspension period');
  });
});
