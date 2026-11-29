/**
 * Matching a scanned or typed code to a stock item (ADR-030) — pure module, used by the sale
 * scanner and unit-tested. Order: manufacturer barcode, then the item reference (SKU) printed on
 * MSLAB labels (case-insensitive). Numeric retail codes are compared without leading zeros, so a
 * UPC-A read as 12 digits matches the same code stored as a 13-digit EAN ("0" + UPC) and back.
 */
export type ScannableItem = { barcode: string | null; sku: string | null };

const digitsOnly = /^\d+$/;

export function sameBarcode(stored: string, scanned: string): boolean {
  if (stored === scanned) return true;
  return digitsOnly.test(stored) && digitsOnly.test(scanned) && stored.replace(/^0+/, "") === scanned.replace(/^0+/, "");
}

export function matchScannedItem<T extends ScannableItem>(items: readonly T[], raw: string): T | undefined {
  const code = raw.trim();
  if (!code) return undefined;
  const lower = code.toLowerCase();
  return items.find((i) => i.barcode && sameBarcode(i.barcode, code)) ?? items.find((i) => i.sku?.toLowerCase() === lower);
}
