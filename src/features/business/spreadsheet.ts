/**
 * Minimal spreadsheet reader for the item import (ADR-030) — pure module, no dependency, works in
 * the browser and in Node (tests). Reads the FIRST sheet of an .xlsx file (a zip of XML files,
 * inflated with the platform's DecompressionStream) or a .csv/.txt file (UTF-8, separator `;`,
 * `,` or tab detected from the first line). Returns rows of trimmed cell strings.
 *
 * Out of scope on purpose: formulas are read as their last computed value (what Excel stored),
 * formatting is ignored, dates stay as Excel serial numbers. Old .xls (binary) is not supported.
 */

/** One non-empty row: its line number in the file (1-based, as Excel shows it) and its cells. */
export type SheetRow = { line: number; cells: string[] };
export type SheetRows = SheetRow[];

export class SpreadsheetError extends Error {
  code: "unsupported" | "empty" | "corrupt";
  constructor(code: "unsupported" | "empty" | "corrupt") {
    super(code);
    this.code = code;
  }
}

export async function readSpreadsheet(data: ArrayBuffer): Promise<SheetRows> {
  const bytes = new Uint8Array(data);
  if (bytes.length === 0) throw new SpreadsheetError("empty");
  // "PK\x03\x04": a zip, i.e. .xlsx. "\xD0\xCF\x11\xE0": legacy binary .xls (not supported).
  if (bytes[0] === 0x50 && bytes[1] === 0x4b && bytes[2] === 0x03 && bytes[3] === 0x04) return readXlsx(bytes);
  if (bytes[0] === 0xd0 && bytes[1] === 0xcf && bytes[2] === 0x11 && bytes[3] === 0xe0) throw new SpreadsheetError("unsupported");
  return readCsv(new TextDecoder("utf-8").decode(bytes));
}

// ─── CSV ─────────────────────────────────────────────────────────────────────

export function readCsv(text: string): SheetRows {
  const clean = text.replace(/^﻿/, "");
  const firstLine = clean.split(/\r?\n/, 1)[0] ?? "";
  const counts = { ";": 0, ",": 0, "\t": 0 } as Record<string, number>;
  for (const ch of firstLine) if (ch in counts) counts[ch]++;
  const sep = (Object.entries(counts).sort((a, b) => b[1] - a[1])[0]?.[1] ?? 0) > 0 ? Object.entries(counts).sort((a, b) => b[1] - a[1])[0][0] : ";";

  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i];
    if (quoted) {
      if (ch === '"' && clean[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') quoted = false;
      else cell += ch;
    } else if (ch === '"' && cell === "") quoted = true;
    else if (ch === sep) {
      row.push(cell.trim());
      cell = "";
    } else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && clean[i + 1] === "\n") i++;
      row.push(cell.trim());
      rows.push(row);
      row = [];
      cell = "";
    } else cell += ch;
  }
  if (cell !== "" || row.length > 0) {
    row.push(cell.trim());
    rows.push(row);
  }
  return dropEmpty(rows);
}

// ─── XLSX ────────────────────────────────────────────────────────────────────

type ZipEntry = { name: string; method: number; size: number; offset: number };

function u16(b: Uint8Array, o: number) {
  return b[o] | (b[o + 1] << 8);
}
function u32(b: Uint8Array, o: number) {
  return (b[o] | (b[o + 1] << 8) | (b[o + 2] << 16) | (b[o + 3] << 24)) >>> 0;
}

function zipEntries(b: Uint8Array): Map<string, ZipEntry> {
  // End of central directory: signature 0x06054b50, within the last 64 KiB + 22 bytes.
  let eocd = -1;
  for (let i = b.length - 22; i >= Math.max(0, b.length - 65_557); i--) {
    if (u32(b, i) === 0x06054b50) {
      eocd = i;
      break;
    }
  }
  if (eocd < 0) throw new SpreadsheetError("corrupt");
  const count = u16(b, eocd + 10);
  let p = u32(b, eocd + 16);
  const entries = new Map<string, ZipEntry>();
  const decoder = new TextDecoder("utf-8");
  for (let n = 0; n < count; n++) {
    if (u32(b, p) !== 0x02014b50) throw new SpreadsheetError("corrupt");
    const method = u16(b, p + 10);
    const size = u32(b, p + 20);
    const nameLen = u16(b, p + 28);
    const extraLen = u16(b, p + 30);
    const commentLen = u16(b, p + 32);
    const offset = u32(b, p + 42);
    const name = decoder.decode(b.subarray(p + 46, p + 46 + nameLen));
    entries.set(name, { name, method, size, offset });
    p += 46 + nameLen + extraLen + commentLen;
  }
  return entries;
}

async function zipText(b: Uint8Array, entry: ZipEntry | undefined): Promise<string | null> {
  if (!entry) return null;
  const local = entry.offset;
  if (u32(b, local) !== 0x04034b50) throw new SpreadsheetError("corrupt");
  const start = local + 30 + u16(b, local + 26) + u16(b, local + 28);
  const raw = b.subarray(start, start + entry.size);
  if (entry.method === 0) return new TextDecoder("utf-8").decode(raw);
  if (entry.method !== 8) throw new SpreadsheetError("unsupported");
  const stream = new Blob([new Uint8Array(raw)]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
  return await new Response(stream).text();
}

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };
function unescapeXml(s: string): string {
  return s.replace(/&(#x[0-9a-f]+|#\d+|amp|lt|gt|quot|apos);/gi, (_, e: string) =>
    e[0] === "#" ? String.fromCodePoint(e[1] === "x" || e[1] === "X" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10)) : ENTITIES[e.toLowerCase()],
  );
}
/** Text of all <t> runs inside a fragment (shared strings and inline strings may be split in runs). */
function textRuns(fragment: string): string {
  let out = "";
  for (const m of fragment.matchAll(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g)) out += unescapeXml(m[1]);
  return out;
}

function columnIndex(ref: string): number {
  let n = 0;
  for (const ch of ref.replace(/\d+$/, "")) n = n * 26 + (ch.charCodeAt(0) - 64);
  return n - 1;
}

/** Excel may store long integers as 1.23456789012E+12: give back the plain digits when exact. */
function plainNumber(v: string): string {
  if (!/e/i.test(v)) return v;
  const n = Number(v);
  return Number.isFinite(n) && Number.isSafeInteger(n) ? String(n) : v;
}

async function readXlsx(b: Uint8Array): Promise<SheetRows> {
  const entries = zipEntries(b);
  // First sheet: workbook.xml lists sheets in order; its relationship gives the file.
  let sheetPath = "xl/worksheets/sheet1.xml";
  const workbook = await zipText(b, entries.get("xl/workbook.xml"));
  const rels = await zipText(b, entries.get("xl/_rels/workbook.xml.rels"));
  const firstSheet = workbook?.match(/<sheet\b[^>]*\br:id="([^"]+)"/);
  if (firstSheet && rels) {
    const rel = [...rels.matchAll(/<Relationship\b[^>]*>/g)].map((m) => m[0]).find((r) => r.includes(`Id="${firstSheet[1]}"`));
    const target = rel?.match(/Target="([^"]+)"/)?.[1];
    if (target) sheetPath = target.startsWith("/") ? target.slice(1) : `xl/${target.replace(/^\.\//, "")}`;
  }
  const sheet = await zipText(b, entries.get(sheetPath));
  if (!sheet) throw new SpreadsheetError("corrupt");
  const sharedXml = await zipText(b, entries.get("xl/sharedStrings.xml"));
  const shared = sharedXml ? [...sharedXml.matchAll(/<si>([\s\S]*?)<\/si>/g)].map((m) => textRuns(m[1])) : [];

  const rows: string[][] = [];
  for (const rowMatch of sheet.matchAll(/<row\b([^>]*)>([\s\S]*?)<\/row>/g)) {
    const rowNumber = Number(rowMatch[1].match(/\br="(\d+)"/)?.[1] ?? rows.length + 1);
    const cells: string[] = [];
    for (const c of rowMatch[2].matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
      const attrs = c[1];
      const body = c[2] ?? "";
      const ref = attrs.match(/\br="([A-Z]+\d+)"/)?.[1];
      const type = attrs.match(/\bt="([^"]+)"/)?.[1] ?? "n";
      const v = body.match(/<v>([\s\S]*?)<\/v>/)?.[1];
      let value = "";
      if (type === "s") value = v !== undefined ? (shared[Number(v)] ?? "") : "";
      else if (type === "inlineStr") value = textRuns(body);
      else if (type === "b") value = v === "1" ? "TRUE" : v === "0" ? "FALSE" : "";
      else if (v !== undefined) value = type === "n" ? plainNumber(unescapeXml(v)) : unescapeXml(v);
      const index = ref ? columnIndex(ref) : cells.length;
      while (cells.length < index) cells.push("");
      cells[index] = value.trim();
    }
    while (rows.length < rowNumber - 1) rows.push([]);
    rows.push(cells);
  }
  return dropEmpty(rows);
}

/** Keeps the original line numbers (for messages such as "line 7: price missing"). */
function dropEmpty(rows: string[][]): SheetRows {
  return rows.map((cells, i) => ({ line: i + 1, cells })).filter((r) => r.cells.some((c) => c !== ""));
}
