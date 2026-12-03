/**
 * Barcode normalisation (ADR-030) — pure module, shared by the scanner, the typed field, the Excel
 * import and the server. Whatever symbology printed it, a product code becomes the same string, so
 * one product always matches one item:
 *
 *  - GS1 symbols (DataBar, GS1-128, GS1 DataMatrix / QR) carry the product number (GTIN, AI 01)
 *    plus extra data (expiry 17, batch 10, …): only the GTIN is kept.
 *  - GS1 Digital Link QR codes (https://…/01/<GTIN>/…): the GTIN is extracted.
 *  - Symbology identifiers (]C1, ]d2, ]e0, ]Q3…) and control characters (GS separators) are removed,
 *    as are spaces (USB readers, typed codes).
 *  - A GTIN-14 starting with 0 is stored as its 13-digit EAN form (what is printed on the item).
 * UPC-A ↔ EAN-13 (leading zero) and UPC-E ↔ UPC-A are handled at matching time / by the decoder.
 */

/** What the database accepts as an item barcode (printable ASCII, no spaces, 3–64 characters). */
export const STORABLE_CODE = /^[!-~]{3,64}$/;
export const isStorableCode = (code: string) => STORABLE_CODE.test(code);

const GS1_FORMATS = new Set(["databar", "databar_omni", "databar_stacked", "databar_stacked_omni", "databar_limited", "databar_expanded", "databar_expanded_stacked"]);
// Fixed-length GS1 Application Identifiers that may precede 01 (rare) are not handled: 01 comes first by rule.
const DIGITAL_LINK = /^https?:\/\/[^/?#]+(?:\/[^?#]*)?\/01\/(\d{8}|\d{12}|\d{13}|\d{14})(?=$|[/?#])/i;

/** GTIN-14 → the shortest printed form (EAN-13 when it starts with a 0). */
function compactGtin(gtin: string): string {
  return gtin.length === 14 && gtin.startsWith("0") ? gtin.slice(1) : gtin;
}

/**
 * Normalised product code for a scanned or typed value (empty string when nothing usable).
 * `format` is the decoder's symbology name when known (e.g. "databar_expanded").
 */
export function normalizeScannedCode(raw: string, format?: string): string {
  let value = raw.trim();
  if (!value) return "";

  // GS1 Digital Link (QR on recent packaging).
  const link = DIGITAL_LINK.exec(value);
  if (link) return compactGtin(link[1].padStart(14, "0"));

  // Symbology identifier: ]C1 = GS1-128, ]e0 = DataBar, ]d2 = GS1 DataMatrix, ]Q3 = GS1 QR, ]J1 = GS1 DotCode.
  let gs1 = format ? GS1_FORMATS.has(format) : false;
  const identifier = /^\][A-Za-z][0-9]/.exec(value);
  if (identifier) {
    gs1 ||= ["]C1", "]e0", "]d2", "]Q3", "]J1"].includes(identifier[0]);
    value = value.slice(3);
  }
  // Human-readable GS1 form typed or read by some USB readers: "(01)06111234567895(17)…".
  if (/^\(01\)\d{14}/.test(value)) {
    gs1 = true;
    value = value.replace(/[()]/g, "");
  }
  if (value.includes("\u001d")) gs1 ||= /^01\d{14}/.test(value);
  // A GS1 element string starts with AI 01 + 14 digits; anything after (expiry, batch…) is ignored.
  if (gs1 || /^01\d{14}(?:\u001d|1[0-7]|2[0-9]|3\d{3}|$)/.test(value)) {
    const gtin = /^01(\d{14})/.exec(value);
    if (gtin && (gs1 || value.length >= 16)) return compactGtin(gtin[1]);
  }

  // Control characters (group separators…) and whitespace never belong to a product code.
  return value.replace(/[\u0000-\u001f\u007f\s]+/g, "");
}
