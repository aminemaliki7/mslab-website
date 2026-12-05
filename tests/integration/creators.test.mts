/**
 * MSLAB Creators (Phase 1) — RLS and RPC checks through the public REST API (publishable key =
 * anonymous visitor). Run on STAGING after migration 20261205100000 is applied there:
 *
 *   npm run test:integration
 *
 * or against a local stack (`supabase start`), with the local URL, publishable key and a
 * local-only FORM_SUBMISSION_KEY in the environment (they take precedence over .env.local).
 *
 * Every test is skipped while the migration is missing on the target project. Rows created use
 * @example.com addresses. Staff decisions and the creator sign-in need real Auth sessions (staff
 * with MFA, a creator OTP): they are covered by the manual staging checklist in
 * docs/CREATOR_MARKETPLACE_AUDIT.md §6.3, not here.
 */
import assert from "node:assert/strict";
import { createHash, randomUUID } from "node:crypto";
import { describe, it } from "node:test";
import { createClient } from "@supabase/supabase-js";
// Type-only imports: erased by Node's type stripping, resolved by tsc.
import type { Json } from "../../src/lib/supabase/database.types";
import type { CreatorsDatabase } from "../../src/features/creators/db-types";

type Payload = { [key: string]: Json };

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
const submissionKey = process.env.FORM_SUBMISSION_KEY;
if (!url || !key || !submissionKey) throw new Error("Missing env — run with --env-file=.env.local");
// The dev project, or a local Supabase stack (supabase start); never any other project.
const isLocal = /^http:\/\/(127\.0\.0\.1|localhost):\d+$/.test(url);
if (!url.includes("xccgcoznshndfquwsuwq") && !isLocal) throw new Error("Refusing to run: not the mslab-dev project or a local stack");

const db = createClient<CreatorsDatabase>(url, key, { auth: { persistSession: false } });
const ipHash = (seed: string) => createHash("sha256").update(seed).digest("hex");

// Is the migration applied? (PGRST202 = function not found in the schema cache.)
const probe = await db.rpc("creator_sign_in_allowed", { p_email: "probe@example.com", submission_key: submissionKey });
const applied = !(probe.error && (probe.error.code === "PGRST202" || probe.error.code === "42883"));
const skip = applied ? false : "migration 20261205100000_creators_foundation not applied on this project";

function application(overrides: Payload = {}): Payload {
  const id = randomUUID();
  return {
    submission_id: id,
    locale: "fr",
    full_name: "Test Creator",
    email: `creator-${id.slice(0, 8)}@example.com`,
    phone: "+212600000000",
    city: null,
    description: "Automated integration test application for MSLAB Creators.",
    social_links: [{ network: "instagram", url: "https://instagram.com/example" }],
    portfolio_urls: [],
    consent: true,
    ip_hash: ipHash(`creator-${id}`),
    ...overrides,
  };
}

const submit = (payload: Payload) => db.rpc("submit_creator_application", { payload, submission_key: submissionKey });

describe("creator applications (anonymous visitor)", { skip }, () => {
  it("returns a CRE- reference and is idempotent per submission id", async () => {
    const payload = application();
    const first = await submit(payload);
    assert.equal(first.error, null);
    assert.match(first.data ?? "", /^CRE-\d{4}-\d{6}$/);
    const retry = await submit(payload);
    assert.equal(retry.data, first.data);
  });

  it("refuses a second open application for the same e-mail", async () => {
    const payload = application();
    assert.equal((await submit(payload)).error, null);
    const again = await submit(application({ email: payload.email }));
    assert.match(again.error?.message ?? "", /duplicate_application/);
  });

  it("refuses an application without any link to the applicant's work", async () => {
    const { error } = await submit(application({ social_links: [], portfolio_urls: [] }));
    assert.ok(error);
  });

  it("refuses a wrong submission key", async () => {
    const { error } = await db.rpc("submit_creator_application", { payload: application(), submission_key: "wrong" });
    assert.ok(error);
  });

  it("tracks with reference + e-mail only", async () => {
    const payload = application();
    const { data: reference } = await submit(payload);
    assert.ok(reference);
    const found = await db.rpc("track_creator_application", { p_reference: reference, p_email: String(payload.email), submission_key: submissionKey, ip_hash: ipHash(randomUUID()) });
    assert.equal(found.error, null);
    assert.equal((found.data as { status: string }).status, "pending");
    const wrong = await db.rpc("track_creator_application", { p_reference: reference, p_email: "someone-else@example.com", submission_key: submissionKey, ip_hash: ipHash(randomUUID()) });
    assert.equal(wrong.data, null);
  });

  it("does not let a pending applicant receive a sign-in code", async () => {
    const payload = application();
    await submit(payload);
    const { data } = await db.rpc("creator_sign_in_allowed", { p_email: String(payload.email), submission_key: submissionKey });
    assert.equal(data, false);
  });
});

describe("creator tables and staff RPCs (RLS)", { skip }, () => {
  it("hides applications, creators, events and acceptances from visitors", async () => {
    for (const table of ["creator_applications", "creator_application_events", "creators", "creator_account_events", "creator_terms_acceptances"] as const) {
      const { data } = await db.from(table).select("*").limit(1);
      assert.deepEqual(data ?? [], [], table);
    }
  });

  it("lets visitors read terms version numbers only", async () => {
    const { error } = await db.from("creator_terms_versions").select("version, is_current");
    assert.equal(error, null);
  });

  it("refuses direct writes", async () => {
    const { error } = await db.from("creator_applications").insert({ full_name: "x" });
    assert.ok(error);
  });

  it("refuses staff and creator RPCs to visitors", async () => {
    const id = randomUUID();
    assert.ok((await db.rpc("review_creator_application", { p_id: id, p_action: "approve" })).error);
    assert.ok((await db.rpc("set_creator_status", { p_creator: id, p_status: "blocked", p_reason: "test" })).error);
    assert.ok((await db.rpc("publish_creator_terms", { p_version: "2026-12-04" })).error);
    assert.ok((await db.rpc("creator_claim_account")).error);
    assert.ok((await db.rpc("my_creator_access")).error);
  });
});
