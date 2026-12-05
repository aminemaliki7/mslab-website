import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { pickClientIp } from "../../src/features/inquiries/client-ip.ts";

describe("pickClientIp (rate-limit IP)", () => {
  it("defaults to the first x-forwarded-for entry (Vercel overwrites the header)", () => {
    assert.equal(pickClientIp("203.0.113.7, 10.0.0.1", null, undefined), "203.0.113.7");
    assert.equal(pickClientIp(null, " 198.51.100.2 ", undefined), "198.51.100.2");
    assert.equal(pickClientIp(null, null, undefined), null);
  });

  it("with trusted hops, ignores entries a visitor can prepend", () => {
    // Visitor sent "1.1.1.1"; the single trusted proxy appended the real address.
    assert.equal(pickClientIp("1.1.1.1, 203.0.113.7", null, "1"), "203.0.113.7");
    // Two trusted proxies: the outer one appended the visitor, the inner one the outer proxy.
    assert.equal(pickClientIp("1.1.1.1, 203.0.113.7, 10.0.0.5", null, "2"), "203.0.113.7");
  });

  it("does not trust a chain shorter than the configured hops", () => {
    assert.equal(pickClientIp("203.0.113.7", "198.51.100.2", "2"), "198.51.100.2");
    assert.equal(pickClientIp("", null, "1"), null);
  });

  it("ignores invalid hop values", () => {
    assert.equal(pickClientIp("203.0.113.7, 10.0.0.1", null, "abc"), "203.0.113.7");
    assert.equal(pickClientIp("203.0.113.7, 10.0.0.1", null, "0"), "203.0.113.7");
  });
});
