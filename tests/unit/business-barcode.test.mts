import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { before, describe, it } from "node:test";
import { BarcodeDetector, prepareZXingModule as prepareReader } from "barcode-detector/ponyfill";
import { prepareZXingModule as prepareWriter, writeBarcode } from "zxing-wasm/writer";
import { isStorableCode, normalizeScannedCode } from "../../src/features/business/barcode.ts";
import { matchScannedItem } from "../../src/features/business/scan.ts";

// Browser class the ponyfill uses for bounding boxes (absent in Node).
class Rect {
  x: number;
  y: number;
  width: number;
  height: number;
  constructor(x = 0, y = 0, width = 0, height = 0) {
    this.x = x;
    this.y = y;
    this.width = width;
    this.height = height;
  }
}
(globalThis as { DOMRectReadOnly?: unknown }).DOMRectReadOnly ??= Rect;

const wasm = (dir: string, file: string) => {
  const b = readFileSync(join(process.cwd(), "node_modules", "zxing-wasm", "dist", dir, file));
  return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength);
};

describe("barcode normalisation", () => {
  it("keeps plain codes, removes separators and spaces", () => {
    assert.equal(normalizeScannedCode(" 6111234567895 "), "6111234567895");
    assert.equal(normalizeScannedCode("PAP-0001"), "PAP-0001");
    assert.equal(normalizeScannedCode("ABC 123\r\n"), "ABC123");
    assert.equal(normalizeScannedCode(""), "");
  });

  it("reduces GS1 symbols to the product number (GTIN)", () => {
    assert.equal(normalizeScannedCode("0106111234567895", "databar_omni"), "6111234567895");
    assert.equal(normalizeScannedCode("0106111234567895172712311" + "0LOT42", "databar_expanded"), "6111234567895");
    assert.equal(normalizeScannedCode("]d20106111234567895\u001d10LOT42"), "6111234567895");
    assert.equal(normalizeScannedCode("]C10106111234567895"), "6111234567895");
    assert.equal(normalizeScannedCode("(01)06111234567895(17)271231(10)LOT42"), "6111234567895");
    // GTIN-14 of a carton (indicator digit 1–8) stays a different product.
    assert.equal(normalizeScannedCode("0116111234567892", "databar_omni"), "16111234567892");
  });

  it("reads the product number from GS1 Digital Link QR codes", () => {
    assert.equal(normalizeScannedCode("https://id.gs1.org/01/06111234567895/10/LOT42?17=271231"), "6111234567895");
    assert.equal(normalizeScannedCode("https://brand.example/p/01/6111234567895"), "6111234567895");
    assert.equal(normalizeScannedCode("https://example.com/p/42"), "https://example.com/p/42");
  });

  it("tells which codes can be stored on an item", () => {
    assert.ok(isStorableCode("6111234567895"));
    assert.ok(!isStorableCode("12"));
    assert.ok(!isStorableCode("x".repeat(65)));
    assert.ok(!isStorableCode("café"));
  });
});

describe("every symbology, read like on a phone (all formats on)", () => {
  let detector: BarcodeDetector;
  before(async () => {
    await prepareWriter({ overrides: { wasmBinary: wasm("writer", "zxing_writer.wasm") }, fireImmediately: true });
    await prepareReader({ overrides: { wasmBinary: wasm("reader", "zxing_reader.wasm") }, fireImmediately: true });
    detector = new BarcodeDetector(); // no format list = every format, as the scanner does
  });

  const item = { id: "cahier", barcode: "6111234567895", sku: "PAP-0001" };
  const other = { id: "stylo", barcode: "012345678905", sku: "PAP-0002" };
  const items = [item, other];

  // [writer format, text written, expected item matched or the exact normalised code]
  const cases: Array<[string, string, string]> = [
    ["EAN13", "6111234567895", "cahier"],
    ["UPCA", "012345678905", "stylo"],
    ["UPCE", "01234565", "0012345000065"],
    ["EAN8", "96385074", "96385074"],
    ["Code128", "PAP-0001", "cahier"],
    ["Code39", "ABC-123", "ABC-123"],
    ["Code93", "ABC123", "ABC123"],
    ["ITF", "12345678901231", "12345678901231"],
    ["Codabar", "A123456B", "A123456B"],
    ["DataBar", "0106111234567895", "cahier"],
    ["DataBarLtd", "0106111234567895", "cahier"],
    ["DataBarExp", "(01)06111234567895(17)271231(10)LOT42", "cahier"],
    ["PDF417", "PDF-417", "PDF-417"],
    ["Aztec", "AZTEC-123", "AZTEC-123"],
    ["QRCode", "https://id.gs1.org/01/06111234567895/10/LOT42", "cahier"],
    ["MicroQRCode", "12345", "12345"],
    ["RMQRCode", "RMQR123", "RMQR123"],
    ["DataMatrix", "]d20106111234567895\u001d10LOT42", "cahier"],
    ["MaxiCode", "MAXI123456", "MAXI123456"],
  ];

  for (const [format, text, expected] of cases) {
    it(`${format}: read and ${expected === "cahier" || expected === "stylo" ? `matched to "${expected}"` : `normalised to "${expected}"`}`, async () => {
      const out = await writeBarcode(text, { format: format as never, scale: 4 });
      assert.equal(out.error, "", out.error);
      assert.ok(out.image);
      const [found] = await detector.detect(out.image);
      assert.ok(found, `${format} not read`);
      const code = normalizeScannedCode(found.rawValue, found.format);
      if (expected === "cahier" || expected === "stylo") assert.equal(matchScannedItem(items, code)?.id, expected, `${format} read ${JSON.stringify(found.rawValue)} → ${code}`);
      else assert.equal(code, expected);
    });
  }
});
