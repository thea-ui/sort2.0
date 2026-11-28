import test from 'node:test';
import assert from 'node:assert/strict';

import { groupReportsByReporter, sumAwardsByUser } from '../notification-targets.js';

test('N1 groupReportsByReporter: dedupes by reporter and counts sibling reports', () => {
  const grouped = groupReportsByReporter([
    { id: 'r1', reporterId: 'u1', locationName: 'Gym' },
    { id: 'r2', reporterId: 'u1', locationName: 'Gym' },
    { id: 'r3', reporterId: 'u2', locationName: 'Gym' },
    { id: 'r4', reporterId: '', locationName: 'Gym' },
  ]);

  assert.equal(grouped.size, 2);
  assert.equal(grouped.get('u1')?.count, 2);
  assert.equal(grouped.get('u1')?.first.id, 'r1');
  assert.equal(grouped.get('u2')?.count, 1);
  assert.equal(grouped.has(''), false);
});

test('N2 sumAwardsByUser: totals multiple awards for the same reporter', () => {
  const sums = sumAwardsByUser([
    { reportId: 'r1', userId: 'u1', amount: 15 },
    { reportId: 'r2', userId: 'u1', amount: 4 },
    { reportId: 'r3', userId: 'u2', amount: 5 },
    { reportId: 'r4', userId: '', amount: 9 },
    { reportId: 'r5', userId: 'u3', amount: Number.NaN },
  ]);

  assert.equal(sums.get('u1'), 19);
  assert.equal(sums.get('u2'), 5);
  assert.equal(sums.has(''), false);
  assert.equal(sums.has('u3'), false);
});
