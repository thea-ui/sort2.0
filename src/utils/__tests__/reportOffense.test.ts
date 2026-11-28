import { describe, expect, it } from 'vitest';
import type { Offense } from '../../types';
import {
  findReportOffense,
  offenseConsequence,
  offenseLevelFor,
  offenseLevelText,
} from '../reportOffense';

const makeOffense = (overrides: Partial<Offense>): Offense => ({
  id: overrides.id ?? 'off-1',
  userId: overrides.userId ?? 'user-1',
  userName: 'Test Student',
  description: 'False report',
  severity: 'DEDUCT',
  timestamp: overrides.timestamp ?? '2026-11-18T03:02:23.000Z',
  createdAt: overrides.createdAt ?? '2026-11-18T03:02:23.000Z',
  ...overrides,
});

describe('reportOffense helpers', () => {
  it('only links an offense to its exact report', () => {
    const linked = makeOffense({ id: 'off-1', reportId: 'rep-1' });
    const other = makeOffense({ id: 'off-2', reportId: 'rep-2' });
    expect(findReportOffense('rep-1', [linked, other])?.id).toBe('off-1');
    expect(findReportOffense('rep-3', [linked, other])).toBeUndefined();
    expect(findReportOffense(undefined, [linked])).toBeUndefined();
  });

  it('prefers the stored offense level', () => {
    const offense = makeOffense({ level: 3, severity: 'DEDUCT', pointsDeducted: 20 });
    expect(offenseLevelFor(offense, [offense])).toBe(3);
    expect(offenseLevelText(offense, [offense])).toBe('3rd offense');
  });

  it('derives legacy levels from chronological offense order', () => {
    const first = makeOffense({
      id: 'off-1',
      createdAt: '2026-11-16T08:00:00.000Z',
      timestamp: '2026-11-16 08:00',
      severity: 'WARNING',
    });
    const second = makeOffense({
      id: 'off-2',
      createdAt: '2026-11-17T08:00:00.000Z',
      timestamp: '2026-11-17 08:00',
      severity: 'DEDUCT',
      pointsDeducted: 10,
    });
    const third = makeOffense({
      id: 'off-3',
      createdAt: '2026-11-18T08:00:00.000Z',
      timestamp: '2026-11-18 08:00',
      severity: 'DEDUCT',
      pointsDeducted: 20,
    });
    expect(offenseLevelFor(third, [third, first, second])).toBe(3);
    expect(offenseLevelText(second, [third, first, second])).toBe('2nd offense');
  });

  it('describes each sanction type', () => {
    expect(offenseConsequence(makeOffense({ severity: 'WARNING' }))).toBe(
      'Warning logged — no points deducted'
    );
    expect(
      offenseConsequence(makeOffense({ severity: 'DEDUCT', pointsDeducted: 20 }))
    ).toBe('20 points deducted');
    expect(
      offenseConsequence(
        makeOffense({ severity: 'DEDUCT', pointsDeducted: 1 })
      )
    ).toBe('1 point deducted');
    expect(
      offenseConsequence(makeOffense({ severity: 'SUSPENSION', suspensionHours: 24 }))
    ).toBe('Account suspended for 24 hours');
  });
});
