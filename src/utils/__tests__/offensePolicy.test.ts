import { describe, expect, it } from 'vitest';
import {
  MAX_OFFENSE_TIERS,
  normalizeOffensePolicy,
  tierForOffenseCount,
} from '../offensePolicy';

describe('offense policy', () => {
  it('normalizes the editable ladder', () => {
    const policy = normalizeOffensePolicy([
      { action: 'warning' },
      { action: 'deduct', points: 5 },
      { action: 'deduct', points: 15 },
      { action: 'suspension', hours: 24 },
    ]);

    expect(policy?.tiers).toEqual([
      { action: 'WARNING', points: 0, hours: 0 },
      { action: 'DEDUCT', points: 5, hours: 0 },
      { action: 'DEDUCT', points: 15, hours: 0 },
      { action: 'SUSPENSION', points: 0, hours: 24 },
    ]);
  });

  it('rejects invalid tiers', () => {
    expect(normalizeOffensePolicy([])).toBeNull();
    expect(normalizeOffensePolicy([{ action: 'BAN' }])).toBeNull();
    expect(normalizeOffensePolicy([{ action: 'DEDUCT', points: -1 }])).toBeNull();
    expect(normalizeOffensePolicy([{ action: 'SUSPENSION', hours: 0 }])).toBeNull();
    expect(
      normalizeOffensePolicy(Array.from({ length: MAX_OFFENSE_TIERS + 1 }, () => ({ action: 'WARNING' })))
    ).toBeNull();
  });

  it('selects the tier by offense count and repeats the last tier', () => {
    const policy = normalizeOffensePolicy([
      { action: 'WARNING' },
      { action: 'DEDUCT', points: 5 },
      { action: 'DEDUCT', points: 15 },
      { action: 'SUSPENSION', hours: 24 },
    ]);
    expect(policy).not.toBeNull();

    expect(tierForOffenseCount(policy!, 0)).toEqual({
      level: 1,
      tier: { action: 'WARNING', points: 0, hours: 0 },
    });
    expect(tierForOffenseCount(policy!, 1)).toEqual({
      level: 2,
      tier: { action: 'DEDUCT', points: 5, hours: 0 },
    });
    expect(tierForOffenseCount(policy!, 8)).toEqual({
      level: 9,
      tier: { action: 'SUSPENSION', points: 0, hours: 24 },
    });
  });
});
