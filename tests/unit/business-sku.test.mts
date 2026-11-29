import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { formatSku, nextSku, skuPrefix } from "../../src/features/business/sku.ts";

describe("automatic item references", () => {
  it("builds the prefix from the category name", () => {
    assert.equal(skuPrefix("Papeterie", "product"), "PAP");
    assert.equal(skuPrefix("Fournitures scolaires", "product"), "FOUS");
    assert.equal(skuPrefix("Fournitures de bureau", "product"), "FOUB");
    assert.equal(skuPrefix("Équipements", "material"), "EQU");
    assert.equal(skuPrefix("T-shirts", "product"), "TSH");
    assert.equal(skuPrefix("  encres & toners ", "material"), "ENCT");
  });

  it("falls back to the item type without a usable category name", () => {
    assert.equal(skuPrefix(null, "product"), "PRD");
    assert.equal(skuPrefix("", "material"), "MAT");
    assert.equal(skuPrefix("قرطاسية", "service"), "SRV");
    assert.equal(skuPrefix("A", "product"), "PRD");
  });

  it("takes the next free number for the prefix", () => {
    assert.equal(formatSku("PAP", 7), "PAP-0007");
    assert.equal(nextSku("PAP", []), "PAP-0001");
    assert.equal(nextSku("PAP", ["PAP-0001", "pap-0009", "PAPB-0050", "PAP-12A", null, "MAT-0100"]), "PAP-0010");
    assert.equal(nextSku("PAP", ["PAP-9999"]), "PAP-10000");
  });

  it("only produces references the database accepts", () => {
    const db = /^[A-Za-z0-9][A-Za-z0-9._/-]{0,39}$/;
    for (const name of ["Papeterie", "T-shirts", null, "قرطاسية", "Fournitures de bureau"]) {
      assert.match(nextSku(skuPrefix(name, "product"), []), db);
    }
  });
});
