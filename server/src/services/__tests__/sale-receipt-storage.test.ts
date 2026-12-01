import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

import {
  deleteSaleReceiptPhoto,
  resolveSaleReceiptFile,
  storeSaleReceiptPhoto,
} from '../sale-receipt-storage.js';

const ONE_PX_PNG =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';

test('storeSaleReceiptPhoto writes a file and resolves it back', () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'sort-receipt-test-'));
  try {
    const { receiptPhotoPath, bytes } = storeSaleReceiptPhoto('sale-1', ONE_PX_PNG, dir);
    assert.equal(receiptPhotoPath, 'sale-receipts/sale-1.png');
    assert.ok(bytes > 0);

    const absolute = resolveSaleReceiptFile(receiptPhotoPath, dir);
    assert.ok(absolute && existsSync(absolute));

    deleteSaleReceiptPhoto(receiptPhotoPath, dir);
    assert.equal(resolveSaleReceiptFile(receiptPhotoPath, dir), null);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('resolveSaleReceiptFile rejects traversal and foreign prefixes', () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'sort-receipt-test-'));
  try {
    assert.equal(resolveSaleReceiptFile('sale-receipts/../../etc/passwd', dir), null);
    assert.equal(resolveSaleReceiptFile('sale-receipts/..%2fsecret.png', dir), null);
    assert.equal(resolveSaleReceiptFile('reports/photo.png', dir), null);
    assert.equal(resolveSaleReceiptFile('sale-receipts/missing.png', dir), null);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('storeSaleReceiptPhoto rejects non-image payloads', () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'sort-receipt-test-'));
  try {
    assert.throws(() => storeSaleReceiptPhoto('sale-2', 'https://example.test/receipt.png', dir));
    assert.throws(() => storeSaleReceiptPhoto('sale-2', 'data:text/plain;base64,aGVsbG8=', dir));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
