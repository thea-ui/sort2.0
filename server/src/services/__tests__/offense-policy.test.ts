import assert from 'node:assert/strict';
import test from 'node:test';
import {
  clampDeduction,
  clampSuspensionHours,
  MAX_SUSPENSION_HOURS,
  normalizeOffensePolicy,
  normalizeSeverity,
  resolveSeverity,
  suggestSeverity,
  tierForOffenseCount,
} from '../offense-policy.service.js';

test('suggestSeverity follows the 1-2-3 escalation', () => {
  assert.equal(suggestSeverity(0), 'WARNING');
  assert.equal(suggestSeverity(1), 'DEDUCT');
  assert.equal(suggestSeverity(2), 'SUSPENSION');
  assert.equal(suggestSeverity(9), 'SUSPENSION');
});

test('suggestSeverity respects a custom threshold', () => {
  assert.equal(suggestSeverity(0, 4), 'WARNING');
  assert.equal(suggestSeverity(1, 4), 'DEDUCT');
  assert.equal(suggestSeverity(2, 4), 'DEDUCT');
  assert.equal(suggestSeverity(3, 4), 'SUSPENSION');
});

test('resolveSeverity prefers a manual override', () => {
  assert.equal(resolveSeverity('WARNING', 2), 'WARNING');
  assert.equal(resolveSeverity('SUSPENSION', 0), 'SUSPENSION');
  assert.equal(resolveSeverity(undefined, 0), 'WARNING');
  assert.equal(resolveSeverity(undefined, 2), 'SUSPENSION');
});

test('normalizeSeverity accepts case-insensitive values only', () => {
  assert.equal(normalizeSeverity('deduct'), 'DEDUCT');
  assert.equal(normalizeSeverity('Suspension'), 'SUSPENSION');
  assert.equal(normalizeSeverity('ban'), undefined);
  assert.equal(normalizeSeverity(null), undefined);
});

test('clampDeduction never exceeds the available points', () => {
  assert.equal(clampDeduction(10, 90), 10);
  assert.equal(clampDeduction(200, 35), 35);
  assert.equal(clampDeduction(undefined, 50, 10), 10);
  assert.equal(clampDeduction(0, 50), 0);
  assert.equal(clampDeduction(-5, 50), 0);
  assert.equal(clampDeduction(10, 0), 0);
});

test('clampSuspensionHours uses safe bounds', () => {
  assert.equal(clampSuspensionHours(24), 24);
  assert.equal(clampSuspensionHours(0), 1);
  assert.equal(clampSuspensionHours(1000), MAX_SUSPENSION_HOURS);
  assert.equal(clampSuspensionHours(undefined), 24);
  assert.equal(clampSuspensionHours(Number.NaN), 24);
});

test('normalizeOffensePolicy accepts the editable ladder shapes', () => {
  const fromArray = normalizeOffensePolicy([
    { action: 'warning', points: 0, hours: 0 },
    { action: 'deduct', points: 5, hours: 0 },
    { action: 'deduct', points: 15, hours: 0 },
    { action: 'suspension', points: 0, hours: 24 },
  ]);
  assert.ok(fromArray);
  assert.equal(fromArray.tiers.length, 4);
  assert.equal(fromArray.tiers[1].points, 5);
  assert.equal(fromArray.tiers[2].points, 15);
  assert.equal(fromArray.tiers[3].hours, 24);

  const fromObject = normalizeOffensePolicy({ version: 1, tiers: [{ action: 'WARNING' }] });
  assert.ok(fromObject);
  assert.deepEqual(fromObject.tiers[0], { action: 'WARNING', points: 0, hours: 0 });
});

test('normalizeOffensePolicy rejects invalid ladders', () => {
  assert.equal(normalizeOffensePolicy(null), null);
  assert.equal(normalizeOffensePolicy([]), null);
  assert.equal(normalizeOffensePolicy([{ action: 'BAN', points: 1 }]), null);
  assert.equal(normalizeOffensePolicy([{ action: 'DEDUCT', points: -1 }]), null);
  assert.equal(normalizeOffensePolicy([{ action: 'SUSPENSION', hours: 0 }]), null);
  assert.equal(
    normalizeOffensePolicy(Array.from({ length: 11 }, () => ({ action: 'WARNING' }))),
    null
  );
});

test('tierForOffenseCount follows the ladder and repeats the last tier', () => {
  const policy = normalizeOffensePolicy([
    { action: 'WARNING', points: 0, hours: 0 },
    { action: 'DEDUCT', points: 5, hours: 0 },
    { action: 'DEDUCT', points: 15, hours: 0 },
    { action: 'SUSPENSION', points: 0, hours: 24 },
  ]);
  assert.ok(policy);

  assert.deepEqual(tierForOffenseCount(policy, 0), {
    level: 1,
    tier: { action: 'WARNING', points: 0, hours: 0 },
  });
  assert.deepEqual(tierForOffenseCount(policy, 1), {
    level: 2,
    tier: { action: 'DEDUCT', points: 5, hours: 0 },
  });
  assert.deepEqual(tierForOffenseCount(policy, 2), {
    level: 3,
    tier: { action: 'DEDUCT', points: 15, hours: 0 },
  });
  assert.deepEqual(tierForOffenseCount(policy, 8), {
    level: 9,
    tier: { action: 'SUSPENSION', points: 0, hours: 24 },
  });
});
