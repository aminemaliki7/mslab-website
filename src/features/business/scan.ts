/**
 * Matching a scanned or typed code to a stock item (ADR-030) — pure module, used by the sale,
 * delivery and add-item screens and unit-tested. Both sides are normalised first
 * (features/business/barcode.ts: GS1 → product number, separators removed…), then: manufacturer
 * barcode, then the item reference (SKU) printed on MSLAB labels (case-insensitive). Numeric
 * retail codes are compared without leading zeros, so UPC-A (12 digits), EAN-13 (13) and GTIN-14
 * of the same product match each other.
 */
import { normalizeScannedCode } from "./barcode.ts";

export type ScannableItem = { barcode: string | null; sku: string | null };

const digitsOnly = /^\d+$/;

export function sameBarcode(stored: string, scanned: string): boolean {
  const a = normalizeScannedCode(stored);
  const b = normalizeScannedCode(scanned);
  if (!a || !b) return false;
  if (a === b) return true;
  return digitsOnly.test(a) && digitsOnly.test(b) && a.replace(/^0+/, "") === b.replace(/^0+/, "");
}

export function matchScannedItem<T extends ScannableItem>(items: readonly T[], raw: string): T | undefined {
  const code = normalizeScannedCode(raw);
  if (!code) return undefined;
  const lower = code.toLowerCase();
  return items.find((i) => i.barcode && sameBarcode(i.barcode, code)) ?? items.find((i) => i.sku?.toLowerCase() === lower);
}
