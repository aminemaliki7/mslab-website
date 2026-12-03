import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { deflateRawSync } from "node:zlib";
import { detectColumns, importAmount, importQuantity, matchImportRow, parseImport } from "../../src/features/business/item-import.ts";
import { readCsv, readSpreadsheet, SpreadsheetError } from "../../src/features/business/spreadsheet.ts";

/** Minimal .xlsx writer for tests: a zip (stored or deflated entries; CRC is not checked by the reader). */
function zip(files: Record<string, string>, deflate = true): ArrayBuffer {
  const parts: Buffer[] = [];
  const central: Buffer[] = [];
  let offset = 0;
  for (const [name, text] of Object.entries(files)) {
    const raw = Buffer.from(text, "utf8");
    const data = deflate ? deflateRawSync(raw) : raw;
    const nameBuf = Buffer.from(name, "utf8");
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(deflate ? 8 : 0, 8);
    local.writeUInt32LE(data.length, 18);
    local.writeUInt32LE(raw.length, 22);
    local.writeUInt16LE(nameBuf.length, 26);
    const dir = Buffer.alloc(46);
    dir.writeUInt32LE(0x02014b50, 0);
    dir.writeUInt16LE(deflate ? 8 : 0, 10);
    dir.writeUInt32LE(data.length, 20);
    dir.writeUInt32LE(raw.length, 24);
    dir.writeUInt16LE(nameBuf.length, 28);
    dir.writeUInt32LE(offset, 42);
    parts.push(local, nameBuf, data);
    central.push(dir, nameBuf);
    offset += local.length + nameBuf.length + data.length;
  }
  const centralBuf = Buffer.concat(central);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(Object.keys(files).length, 8);
  end.writeUInt16LE(Object.keys(files).length, 10);
  end.writeUInt32LE(centralBuf.length, 12);
  end.writeUInt32LE(offset, 16);
  const all = Buffer.concat([...parts, centralBuf, end]);
  return all.buffer.slice(all.byteOffset, all.byteOffset + all.byteLength);
}

const WORKBOOK = {
  "xl/workbook.xml": '<workbook xmlns:r="r"><sheets><sheet name="Articles" sheetId="1" r:id="rId3"/></sheets></workbook>',
  "xl/_rels/workbook.xml.rels": '<Relationships><Relationship Id="rId3" Type="ws" Target="worksheets/sheet7.xml"/></Relationships>',
  "xl/sharedStrings.xml":
    '<sst><si><t>Nom</t></si><si><t>Prix d\'achat</t></si><si><t>Prix de vente</t></si><si><t>Code-barres</t></si><si><t>Qté</t></si>' +
    '<si><r><t>Cahier </t></r><r><t>96 p &amp; spirale</t></r></si></sst>',
  "xl/worksheets/sheet7.xml":
    "<worksheet><sheetData>" +
    '<row r="1"><c r="A1" t="s"><v>0</v></c><c r="B1" t="s"><v>1</v></c><c r="C1" t="s"><v>2</v></c><c r="D1" t="s"><v>3</v></c><c r="E1" t="s"><v>4</v></c></row>' +
    '<row r="2"><c r="A2" t="s"><v>5</v></c><c r="B2"><v>4.4999999999999998</v></c><c r="C2"><v>8</v></c><c r="D2"><v>6.111234567890E+12</v></c><c r="E2"><v>15</v></c></row>' +
    '<row r="4"><c r="A4" t="inlineStr"><is><t>Stylo bleu</t></is></c><c r="C4" t="str"><v>3,50</v></c><c r="E4"><v>2.5</v></c></row>' +
    "</sheetData></worksheet>",
};

describe("spreadsheet reader", () => {
  for (const deflate of [true, false]) {
    it(`reads the first sheet of an .xlsx (${deflate ? "deflated" : "stored"})`, async () => {
      const rows = await readSpreadsheet(zip(WORKBOOK, deflate));
      assert.deepEqual(rows, [
        { line: 1, cells: ["Nom", "Prix d'achat", "Prix de vente", "Code-barres", "Qté"] },
        { line: 2, cells: ["Cahier 96 p & spirale", "4.4999999999999998", "8", "6111234567890", "15"] },
        { line: 4, cells: ["Stylo bleu", "", "3,50", "", "2.5"] },
      ]);
    });
  }

  it("reads CSV with ; or , separators, quotes and a BOM", () => {
    assert.deepEqual(readCsv('﻿Nom;Prix\r\n"Cahier ""A4""; 96p";8,50\r\n\r\n'), [
      { line: 1, cells: ["Nom", "Prix"] },
      { line: 2, cells: ['Cahier "A4"; 96p', "8,50"] },
    ]);
    assert.deepEqual(readCsv("name,price\nPen,3.5"), [
      { line: 1, cells: ["name", "price"] },
      { line: 2, cells: ["Pen", "3.5"] },
    ]);
  });

  it("refuses legacy .xls and empty files", async () => {
    await assert.rejects(readSpreadsheet(new Uint8Array([0xd0, 0xcf, 0x11, 0xe0, 0, 0]).buffer), (e: unknown) => e instanceof SpreadsheetError && e.code === "unsupported");
    await assert.rejects(readSpreadsheet(new ArrayBuffer(0)), (e: unknown) => e instanceof SpreadsheetError && e.code === "empty");
  });
});

describe("item import rows", () => {
  it("recognises headers in any order and language", () => {
    assert.deepEqual(detectColumns(["Code barre", "Désignation", "Qte", "PV", "Prix d'achat"]), { barcode: 0, name: 1, qty: 2, price: 3, cost: 4 });
    assert.deepEqual(detectColumns(["Barcode", "Name", "Cost", "Price", "Quantity"]), { barcode: 0, name: 1, cost: 2, price: 3, qty: 4 });
    assert.deepEqual(detectColumns(["الاسم", "ثمن الشراء", "ثمن البيع", "الرمز الشريطي", "الكمية"]), { name: 0, cost: 1, price: 2, barcode: 3, qty: 4 });
    assert.equal(detectColumns(["Cahier", "4,50", "8"]), null);
  });

  it("parses amounts and quantities the way Excel stores them", () => {
    assert.equal(importAmount("4.4999999999999998"), 450);
    assert.equal(importAmount("1 250,00"), 125000);
    assert.equal(importAmount("12.5 MAD"), 1250);
    assert.equal(importAmount(""), null);
    assert.equal(importAmount("-3"), "invalid");
    assert.equal(importAmount("abc"), "invalid");
    assert.equal(importQuantity("2.5"), 2500);
    assert.equal(importQuantity("15"), 15000);
    assert.equal(importQuantity("x"), "invalid");
  });

  it("builds typed rows with issues per line, header skipped", async () => {
    const { rows, hasHeader } = parseImport(await readSpreadsheet(zip(WORKBOOK)));
    assert.equal(hasHeader, true);
    assert.deepEqual(rows, [
      { line: 2, name: "Cahier 96 p & spirale", barcode: "6111234567890", cost: 450, price: 800, qty: 15000, issues: [] },
      { line: 4, name: "Stylo bleu", barcode: null, cost: null, price: 350, qty: 2500, issues: [] },
    ]);
  });

  it("uses the fixed order without a header and flags bad lines", () => {
    const { rows, hasHeader } = parseImport(readCsv("Cahier;4,50;8;6111234567890;10\nX;;;;\nGomme;abc;2;6111234567890;-1\n;;;;5"));
    assert.equal(hasHeader, false);
    assert.deepEqual(rows[0].issues, []);
    assert.deepEqual(rows[1].issues, ["name"]);
    assert.deepEqual(rows[2].issues, ["duplicate", "cost", "qty"]);
    assert.deepEqual(rows[3].issues, ["empty"]);
    // A GS1 code in the barcode cell becomes the product number, like a scan.
    const gs1 = parseImport(readCsv("Nom;Code-barres\nDoliprane;(01)06111234567895(17)271231(10)LOT42")).rows;
    assert.equal(gs1[0].barcode, "6111234567895");
    const twice = parseImport(readCsv("Nom;Prix\nStylo;2\nstylo ;3")).rows;
    assert.deepEqual(twice.map((r) => r.issues), [[], ["duplicate"]]);
  });

  it("matches existing items like the scanner, else by name", () => {
    const items = [
      { id: "a", name: "Cahier 96 pages", barcode: "0012345678905", sku: "PRD-0001" },
      { id: "b", name: "Stylo bleu", barcode: null, sku: "PRD-0002" },
    ];
    assert.equal(matchImportRow({ name: "", barcode: "012345678905" }, items)?.id, "a");
    assert.equal(matchImportRow({ name: "anything", barcode: "prd-0002" }, items)?.id, "b");
    assert.equal(matchImportRow({ name: "  stylo BLEU ", barcode: null }, items)?.id, "b");
    assert.equal(matchImportRow({ name: "Nouveau", barcode: "999" }, items), undefined);
    // Same name, item without a barcode yet: matched (it will receive the code).
    assert.equal(matchImportRow({ name: "Stylo bleu", barcode: "6111000000017" }, items)?.id, "b");
    // Same name but the item already has another barcode: a different product.
    assert.equal(matchImportRow({ name: "Cahier 96 pages", barcode: "6111000000024" }, items), undefined);
  });
});
