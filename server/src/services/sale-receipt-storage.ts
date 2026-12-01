import fs from 'node:fs';
import path from 'node:path';
import { UPLOADS_DIR } from './enrollpro-branding.service.js';
import { parseImageDataUrl } from './report-photo-storage.js';

/**
 * File-backed proof-of-payment photos for vendor batch sales.
 *
 * New uploads are decoded from the client's data URL and written under
 * `uploads/sale-receipts/<saleId>.<ext>`; the database stores only the
 * relative path. Receipts are optional — a sale can be logged without one.
 */

export const SALE_RECEIPT_DIR = path.join(UPLOADS_DIR, 'sale-receipts');
const RECEIPT_PREFIX = 'sale-receipts';

export function storeSaleReceiptPhoto(
  saleId: string,
  dataUrl: string,
  dir: string = SALE_RECEIPT_DIR,
): { receiptPhotoPath: string; bytes: number } {
  const { ext, buffer } = parseImageDataUrl(dataUrl);
  fs.mkdirSync(dir, { recursive: true });

  const fileName = `${saleId}.${ext}`;
  const target = path.join(dir, fileName);
  const tmp = path.join(dir, `.${fileName}.tmp-${process.pid}-${Date.now()}`);

  fs.writeFileSync(tmp, buffer);
  fs.renameSync(tmp, target);

  return { receiptPhotoPath: `${RECEIPT_PREFIX}/${fileName}`, bytes: buffer.length };
}

/** Resolve a stored relative path to an absolute file, rejecting traversal. */
export function resolveSaleReceiptFile(
  receiptPhotoPath: string,
  dir: string = SALE_RECEIPT_DIR,
): string | null {
  const normalized = receiptPhotoPath.replace(/\\/g, '/');
  if (!normalized.startsWith(`${RECEIPT_PREFIX}/`)) return null;

  const fileName = normalized.slice(RECEIPT_PREFIX.length + 1);
  if (!fileName || fileName.includes('/') || fileName.includes('..')) return null;

  const absolute = path.resolve(dir, fileName);
  if (!absolute.startsWith(path.resolve(dir) + path.sep)) return null;
  if (!fs.existsSync(absolute)) return null;

  return absolute;
}

export function deleteSaleReceiptPhoto(
  receiptPhotoPath: string,
  dir: string = SALE_RECEIPT_DIR,
): void {
  const absolute = resolveSaleReceiptFile(receiptPhotoPath, dir);
  if (!absolute) return;
  try {
    fs.unlinkSync(absolute);
  } catch {
    /* best-effort cleanup */
  }
}
