import test from 'node:test';
import assert from 'node:assert/strict';

import {
  isAwaitingMarketApproval,
  isMarketReadyToSell,
  isMarketThresholdReached,
  shouldNotifyApprovalRequired,
  shouldNotifyReadyForSale,
  type MarketStockState,
} from '../market-notification-rules.js';

function stock(overrides: Partial<MarketStockState> = {}): MarketStockState {
  return {
    categoryCode: 'pet_plastic',
    categoryName: 'PET Plastic Bottles',
    shortName: 'PET Bottles',
    thresholdLimitKg: 50,
    accumulatedKg: 0,
    isApprovedForSale: false,
    ...overrides,
  };
}

test('M1 threshold requires positive stock and respects the kg limit', () => {
  assert.equal(isMarketThresholdReached(stock({ accumulatedKg: 0 })), false);
  assert.equal(isMarketThresholdReached(stock({ accumulatedKg: 49.9 })), false);
  assert.equal(isMarketThresholdReached(stock({ accumulatedKg: 50 })), true);
  assert.equal(isMarketThresholdReached(stock({ accumulatedKg: 85.1 })), true);
});

test('M2 a zero threshold means any positive stock is ready', () => {
  assert.equal(isMarketThresholdReached(stock({ thresholdLimitKg: 0, accumulatedKg: 0 })), false);
  assert.equal(isMarketThresholdReached(stock({ thresholdLimitKg: 0, accumulatedKg: 1 })), true);
});

test('M3 awaiting approval requires reached threshold without admin approval', () => {
  assert.equal(isAwaitingMarketApproval(stock({ accumulatedKg: 80 })), true);
  assert.equal(isAwaitingMarketApproval(stock({ accumulatedKg: 80, isApprovedForSale: true })), false);
  assert.equal(isAwaitingMarketApproval(stock({ accumulatedKg: 20 })), false);
});

test('M4 admin alerts only on the transition into awaiting approval', () => {
  assert.equal(
    shouldNotifyApprovalRequired(
      stock({ accumulatedKg: 40 }),
      stock({ accumulatedKg: 85.1 }),
    ),
    true,
  );
  assert.equal(
    shouldNotifyApprovalRequired(
      stock({ accumulatedKg: 80 }),
      stock({ accumulatedKg: 85.1 }),
    ),
    false,
  );
  assert.equal(
    shouldNotifyApprovalRequired(
      stock({ accumulatedKg: 20 }),
      stock({ accumulatedKg: 45 }),
    ),
    false,
  );
});

test('M5 ready-to-sell is true after admin approval and alerts only on transition', () => {
  assert.equal(
    isMarketReadyToSell(stock({ accumulatedKg: 85.1, isApprovedForSale: true })),
    true,
  );
  assert.equal(
    shouldNotifyReadyForSale(
      stock({ accumulatedKg: 85.1, isApprovedForSale: false }),
      stock({ accumulatedKg: 85.1, isApprovedForSale: true }),
    ),
    true,
  );
  assert.equal(
    shouldNotifyReadyForSale(
      stock({ accumulatedKg: 85.1, isApprovedForSale: true }),
      stock({ accumulatedKg: 85.1, isApprovedForSale: true }),
    ),
    false,
  );
  assert.equal(
    shouldNotifyReadyForSale(
      stock({ accumulatedKg: 20, isApprovedForSale: false }),
      stock({ accumulatedKg: 20, isApprovedForSale: true }),
    ),
    false,
  );
});
