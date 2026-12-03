/**
 * Item import (ADR-030) — pure module shared by the import page (preview) and the server action
 * (re-validation). Turns spreadsheet rows into typed rows: name, purchase cost, selling price,
 * barcode, quantity. Columns are recognised by their header in French, English or Arabic, in any
 * order; without a recognisable header the fixed order is name, cost, price, barcode, quantity.
 */
import { normalizeScannedCode } from "./barcode.ts";
import { parseCents, parseMilli } from "./money.ts";
import { matchScannedItem } from "./scan.ts";
import type { SheetRows } from "./spreadsheet.ts";

export const IMPORT_COLUMNS = ["name", "cost", "price", "barcode", "qty"] as const;
export type ImportColumn = (typeof IMPORT_COLUMNS)[number];
export const MAX_IMPORT_ROWS = 500;

export type ImportIssue = "name" | "cost" | "price" | "qty" | "barcode" | "duplicate" | "empty";
export type ImportRow = {
  /** Line in the file, as Excel shows it. */
  line: number;
  name: string;
  barcode: string | null;
  /** Integer cents, null when the cell is empty. */
  cost: number | null;
  price: number | null;
  /** Integer thousandths, null when the cell is empty. */
  qty: number | null;
  issues: ImportIssue[];
};

/** Lowercase, no accents, letters and digits only ("Prix d'achat" → "prixdachat"). */
export function normalizeHeader(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[̀-ًͯ-ٟ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9؀-ۿ]+/g, "");
}

const SYNONYMS: Record<ImportColumn, string[]> = {
  name: ["nom", "nomarticle", "nomduproduit", "designation", "produit", "article", "libelle", "name", "product", "item", "itemname", "الاسم", "اسم", "المنتج", "الصنف", "اسمالصنف"],
  cost: ["prixachat", "prixdachat", "achat", "cout", "coutachat", "coutdachat", "pa", "purchase", "purchaseprice", "cost", "costprice", "ثمنالشراء", "سعرالشراء", "التكلفة", "تكلفة"],
  price: ["prixvente", "prixdevente", "vente", "prix", "pv", "sellingprice", "saleprice", "price", "ثمنالبيع", "سعرالبيع", "الثمن"],
  barcode: ["codebarre", "codebarres", "codeabarre", "codeabarres", "codebar", "barcode", "ean", "ean13", "gencod", "upc", "isbn", "code", "الرمزالشريطي", "رمز", "باركود", "الباركود"],
  qty: ["qte", "qt", "quantite", "quantity", "qty", "stock", "nombre", "الكمية", "كمية"],
};

/** Column index of each field, or null when the first row is not a header (fixed order then). */
export function detectColumns(header: string[]): Record<ImportColumn, number> | null {
  const found = {} as Record<ImportColumn, number>;
  header.forEach((cell, index) => {
    const key = normalizeHeader(cell);
    for (const column of IMPORT_COLUMNS) {
      if (found[column] === undefined && SYNONYMS[column].includes(key)) {
        found[column] = index;
        break;
      }
    }
  });
  if (found.name === undefined && found.barcode === undefined) return null;
  for (const column of IMPORT_COLUMNS) found[column] ??= -1;
  return found;
}

/** Amount cell → cents. Plain numbers from Excel (12.5, 4.4999999998) are rounded to cents first. */
export function importAmount(cell: string): number | null | "invalid" {
  const value = cell.trim();
  if (!value) return null;
  const asNumber = /^-?\d+(\.\d+)?$/.test(value) ? Number(value).toFixed(2) : value;
  const cents = parseCents(asNumber);
  return cents === null || cents < 0 ? "invalid" : cents;
}

export function importQuantity(cell: string): number | null | "invalid" {
  const value = cell.trim();
  if (!value) return null;
  const asNumber = /^-?\d+(\.\d+)?$/.test(value) ? String(Number(Number(value).toFixed(3))) : value;
  const milli = parseMilli(asNumber);
  return milli === null || milli < 0 ? "invalid" : milli;
}

const BARCODE = /^[!-~]{3,64}$/;

/** Spreadsheet rows → import rows (header detected and skipped). Issues are listed per row. */
export function parseImport(sheet: SheetRows): { rows: ImportRow[]; hasHeader: boolean; tooMany: boolean } {
  const columns = sheet[0] ? detectColumns(sheet[0].cells) : null;
  const map: Record<ImportColumn, number> = columns ?? { name: 0, cost: 1, price: 2, barcode: 3, qty: 4 };
  const data = columns ? sheet.slice(1) : sheet;
  const tooMany = data.length > MAX_IMPORT_ROWS;
  const cell = (cells: string[], column: ImportColumn) => (map[column] >= 0 ? (cells[map[column]] ?? "").trim() : "");

  const seen = new Map<string, number>();
  const rows = data.slice(0, MAX_IMPORT_ROWS).map(({ line, cells }): ImportRow => {
    const issues: ImportIssue[] = [];
    const name = cell(cells, "name").replace(/\s+/g, " ").slice(0, 160);
    // Same normalisation as the scanner (GS1 → product number, separators and spaces removed).
    const rawBarcode = normalizeScannedCode(cell(cells, "barcode"));
    const barcode = rawBarcode ? rawBarcode : null;
    if (barcode && !BARCODE.test(barcode)) issues.push("barcode");
    // The same barcode twice, or the same name twice without a barcode, would add one item twice.
    const key = barcode ?? (name ? `name:${name.toLowerCase()}` : null);
    if (key) {
      if (seen.has(key)) issues.push("duplicate");
      else seen.set(key, line);
    }
    const cost = importAmount(cell(cells, "cost"));
    const price = importAmount(cell(cells, "price"));
    const qty = importQuantity(cell(cells, "qty"));
    if (cost === "invalid") issues.push("cost");
    if (price === "invalid") issues.push("price");
    if (qty === "invalid") issues.push("qty");
    if (!name && !barcode) issues.push("empty");
    else if (name && name.length < 2) issues.push("name");
    return {
      line,
      name,
      barcode,
      cost: cost === "invalid" ? null : cost,
      price: price === "invalid" ? null : price,
      qty: qty === "invalid" ? null : qty,
      issues,
    };
  });
  return { rows, hasHeader: columns !== null, tooMany };
}

export type MatchableItem = { id: string; name: string; barcode: string | null; sku: string | null };

/**
 * Existing item for a row — the same rule as the scanner: barcode (UPC/EAN zeros tolerated), then
 * MSLAB reference; a row without a code matches an item with the same name (any case).
 */
export function matchImportRow<T extends MatchableItem>(row: Pick<ImportRow, "name" | "barcode">, items: readonly T[]): T | undefined {
  const name = row.name.trim().toLowerCase();
  const byName = (candidates: readonly T[]) => (name ? candidates.find((i) => i.name.trim().toLowerCase() === name) : undefined);
  if (!row.barcode) return byName(items);
  // A new code for an item that has none yet (same name): that item gets the barcode.
  return matchScannedItem(items, row.barcode) ?? byName(items.filter((i) => !i.barcode));
}
