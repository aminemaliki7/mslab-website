import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { before, describe, it } from "node:test";
import { prepareZXingModule, readBarcodes } from "zxing-wasm/reader";
import { canEncodeCode128, code128Modules } from "../../src/features/business/code128.ts";
import { matchScannedItem, sameBarcode } from "../../src/features/business/scan.ts";

// Node has no ImageData: the decoder only needs { data, width, height }.
class PixelImage {
  data: Uint8ClampedArray;
  width: number;
  height: number;
  constructor(data: Uint8ClampedArray, width: number, height: number) {
    this.data = data;
    this.width = width;
    this.height = height;
  }
}
(globalThis as { ImageData?: unknown }).ImageData ??= PixelImage;

/** Rasterises a module pattern (scale px per module, 10-module quiet zones) to RGBA pixels. */
function render(modules: string, scale = 3, height = 60) {
  const quiet = 10;
  const width = (modules.length + quiet * 2) * scale;
  const data = new Uint8ClampedArray(width * height * 4).fill(255);
  for (let m = 0; m < modules.length; m++) {
    if (modules[m] !== "1") continue;
    for (let x = (m + quiet) * scale; x < (m + quiet + 1) * scale; x++) {
      for (let y = 0; y < height; y++) {
        const i = (y * width + x) * 4;
        data[i] = data[i + 1] = data[i + 2] = 0;
      }
    }
  }
  return new (globalThis as unknown as { ImageData: typeof PixelImage }).ImageData(data, width, height);
}

describe("scanned code matching", () => {
  const items = [
    { id: "a", barcode: "9782070612758", sku: "LIV-0001" },
    { id: "b", barcode: null, sku: "PAP-0012" },
    { id: "c", barcode: "0012345678905", sku: "FOUS-0003" },
  ];

  it("matches the manufacturer barcode first, then the reference (any case)", () => {
    assert.equal(matchScannedItem(items, "9782070612758")?.id, "a");
    assert.equal(matchScannedItem(items, " pap-0012 ")?.id, "b");
    assert.equal(matchScannedItem(items, "LIV-0001")?.id, "a");
    assert.equal(matchScannedItem(items, "UNKNOWN"), undefined);
    assert.equal(matchScannedItem(items, "   "), undefined);
  });

  it("treats UPC-A and the same code stored as EAN-13 as equal", () => {
    assert.equal(matchScannedItem(items, "012345678905")?.id, "c");
    assert.ok(sameBarcode("0012345678905", "12345678905"));
    assert.ok(!sameBarcode("12345", "123450"));
    assert.ok(!sameBarcode("A-001", "A-01"));
  });
});

describe("Code 128 labels", () => {
  before(async () => {
    const wasmBinary = readFileSync(join(process.cwd(), "node_modules", "zxing-wasm", "dist", "reader", "zxing_reader.wasm"));
    await prepareZXingModule({ overrides: { wasmBinary: wasmBinary.buffer.slice(wasmBinary.byteOffset, wasmBinary.byteOffset + wasmBinary.byteLength) }, fireImmediately: true });
  });

  it("refuses what Code 128 set B cannot carry", () => {
    assert.equal(canEncodeCode128(""), false);
    assert.equal(canEncodeCode128("é"), false);
    assert.equal(code128Modules("x".repeat(65)), null);
  });

  it("starts with START B, ends with STOP, and every symbol is 11 modules", () => {
    const modules = code128Modules("PAP-0001");
    assert.ok(modules);
    assert.ok(modules.startsWith("11010010000")); // START B
    assert.ok(modules.endsWith("1100011101011")); // STOP + final bar
    assert.equal((modules.length - 13) % 11, 0);
  });

  for (const text of ["PAP-0001", "FOUS-0123", "TSH-9999", "SRV-0001", "9782070612758", "a/b.c_D~ 7"]) {
    it(`decodes back to "${text}" with the scanner's reader`, async () => {
      const modules = code128Modules(text);
      assert.ok(modules);
      const results = await readBarcodes(render(modules) as unknown as ImageData, { formats: ["Code128"], tryHarder: true });
      assert.equal(results.length, 1, `no barcode read for ${text}`);
      assert.equal(results[0].text, text);
      assert.equal(results[0].format, "Code128");
    });
  }
});
