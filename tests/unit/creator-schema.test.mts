import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  applicationSchema,
  profileSchema,
  readPortfolioUrls,
  readSocialLinks,
  signInCodeSchema,
  toCreatorFieldErrors,
  trackApplicationSchema,
} from "../../src/features/creators/schema.ts";

/** MSLAB Creators (Phase 1): server-side validation of the public and workspace forms. */
const valid = {
  fullName: "Test Créatrice",
  email: "Creator@Example.com",
  phone: "06 12 34 56 78",
  city: "Errachidia",
  description: "Illustratrice, je publie des motifs inspirés de l'artisanat du Sud.",
  socialLinks: [{ network: "instagram", url: "instagram.com/test" }],
  portfolioUrls: [],
  consent: "on",
  locale: "ar",
  sourcePath: "/ar/devenir-createur",
};

const errors = (schema: { safeParse: (v: unknown) => { success: boolean; error?: unknown } }, input: unknown) => {
  const result = schema.safeParse(input);
  return result.success ? {} : toCreatorFieldErrors(result.error as Parameters<typeof toCreatorFieldErrors>[0]);
};

describe("applicationSchema", () => {
  it("accepts a complete application and normalizes it", () => {
    const result = applicationSchema.parse(valid);
    assert.equal(result.email, "creator@example.com");
    assert.equal(result.phone, "+212612345678");
    assert.deepEqual(result.socialLinks, [{ network: "instagram", url: "https://instagram.com/test" }]);
    assert.equal(result.locale, "ar");
  });

  it("requires at least one link to the applicant's work", () => {
    assert.equal(errors(applicationSchema, { ...valid, socialLinks: [], portfolioUrls: [] }).portfolioUrls, "no_work");
    assert.deepEqual(errors(applicationSchema, { ...valid, socialLinks: [], portfolioUrls: ["behance.net/test"] }), {});
  });

  it("rejects unsafe or local addresses and forces https", () => {
    for (const url of ["javascript:alert(1)", "ftp://example.com/x", "http://localhost:3000", "https://user:pw@example.com", "192.168.1.2/a", "nodot"]) {
      assert.equal(errors(applicationSchema, { ...valid, portfolioUrls: [url] })["portfolioUrls.0"], "invalid_url", url);
    }
    assert.deepEqual(applicationSchema.parse({ ...valid, portfolioUrls: ["http://example.ma/work"] }).portfolioUrls, ["https://example.ma/work"]);
  });

  it("limits the number of links and the description length", () => {
    const six = Array.from({ length: 7 }, (_, i) => ({ network: "website", url: `https://site${i}.ma` }));
    assert.equal(errors(applicationSchema, { ...valid, socialLinks: six }).socialLinks, "too_many_links");
    assert.equal(errors(applicationSchema, { ...valid, description: "Trop court." }).description, "too_short");
    assert.equal(errors(applicationSchema, { ...valid, socialLinks: [{ network: "myspace", url: "https://a.ma" }] })["socialLinks.0.network"], "invalid_option");
  });

  it("requires consent and a valid phone", () => {
    assert.equal(errors(applicationSchema, { ...valid, consent: undefined }).consent, "consent_required");
    assert.equal(errors(applicationSchema, { ...valid, phone: "123" }).phone, "invalid_phone");
  });
});

describe("FormData readers", () => {
  it("reads indexed rows, drops empty ones and bounds the count", () => {
    const data = new FormData();
    data.set("socialLinks.0.network", "tiktok");
    data.set("socialLinks.0.url", " tiktok.com/@a ");
    data.set("socialLinks.1.network", "instagram");
    data.set("socialLinks.1.url", "");
    data.set("socialLinks.9.url", "https://ignored.ma");
    data.set("portfolioUrls.0", "https://a.ma");
    data.set("portfolioUrls.1", "   ");
    data.set("portfolioUrls.7", "https://ignored.ma");
    assert.deepEqual(readSocialLinks(data), [{ network: "tiktok", url: "tiktok.com/@a" }]);
    assert.deepEqual(readPortfolioUrls(data), ["https://a.ma"]);
  });
});

describe("profileSchema", () => {
  const profile = { displayName: "Studio Atlas", slug: "", bio: "", socialLinks: [] };

  it("keeps the store address optional", () => {
    assert.equal(profileSchema.parse(profile).slug, null);
    assert.equal(profileSchema.parse({ ...profile, slug: " Studio-Atlas " }).slug, "studio-atlas");
  });

  it("rejects malformed and reserved addresses", () => {
    for (const slug of ["ab", "-atlas", "atlas-", "at--las", "atlas_studio", "a".repeat(41)]) {
      assert.equal(errors(profileSchema, { ...profile, slug }).slug, "invalid_slug", slug);
    }
    assert.equal(errors(profileSchema, { ...profile, slug: "admin" }).slug, "slug_reserved");
  });
});

describe("sign-in and tracking", () => {
  it("accepts a numeric one-time code only", () => {
    assert.ok(signInCodeSchema.safeParse({ email: "a@example.com", code: " 123456 ", locale: "fr" }).success);
    assert.equal(errors(signInCodeSchema, { email: "a@example.com", code: "12ab56", locale: "fr" }).code, "invalid_code");
  });

  it("normalizes the application reference", () => {
    assert.equal(trackApplicationSchema.parse({ reference: " cre-2026-000123 ", email: "a@example.com" }).reference, "CRE-2026-000123");
    assert.equal(errors(trackApplicationSchema, { reference: "MSC-2026-000123", email: "a@example.com" }).reference, "invalid_reference");
  });
});
