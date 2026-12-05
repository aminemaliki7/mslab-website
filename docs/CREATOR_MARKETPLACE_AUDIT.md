# MSLAB Creators — technical audit & Phase 1 proposal

_2026-12-04 · status: **proposal, awaiting owner approval**. No code, migration or production change has been made._

This document answers §17 of the approved MVP specification ("audit the repository, inspect Supabase, checkout, orders and catalogue, identify reuse and risks, propose migrations, then wait for approval"). Read with `docs/POSITIONING.md`, `docs/ERP_ARCHITECTURE.md`, `docs/STUDIO.md`, `docs/SECURITY_STRATEGY.md`.

---

## 0. Summary for the owner

### What helps
The marketplace can be built mostly on things MSLAB already has:
- the **Studio editor**;
- **private uploads**;
- the **order system** used in the back office;
- **roles and permissions**;
- the **audit log**;
- **e-mail** sending.

### What does not exist yet
Three things the specification assumes are missing:
1. **A public checkout.** There is no cart, checkout or online payment on the site, on purpose (see §2.1).
2. **Retail selling.** The current positioning forbids it.
3. **Product specifications in the Studio.** Product photos, print areas in millimetres and the minimum resolution have not been entered yet (0 rows in `studio_views`). Without them, print-resolution validation cannot work.

### Phase 1 is safe to start
Once the decisions in §4 are made, Phase 1 can begin:
- it is additive only;
- it touches no existing order or quotation;
- it needs no new secret key.

---

## 1. Audit — what exists today

### 1.1 Supabase
- **One project:** `mslab-dev` (eu-west-3). It holds real records: 8 messages, 3 quotation requests, 6 sales. **There is no separate staging database.**
- **Migrations:** 33 applied remotely. The local folder has 32 files, and the names do not match one-to-one:
  - present remotely only: `print_on_demand_attach_listed_files`, `mockup_products_hoodie_poster`, `catalogue_hoodie_remove_back_view`;
  - present locally only, under these names: `studio_configuration`, `site_settings_legal_facts`;
  - the tables they create exist remotely (`studio_products` and the others).
- **RLS:** every public table has RLS enabled.
- **Staff check:** staff access is `admin_profiles` row active **and** an MFA session (`aal2`), checked by `private.is_admin()`. Fine-grained rights come from `private.can('<permission>')`, using the tables `roles`, `role_permissions`, `staff_roles` and `permissions` (30 permissions).
- **Plain signed-in users get nothing.** Every existing policy on business data is gated by `is_admin`/`can`. A new creator account would see only what policies written for it allow.
- **Public reads:** `site_settings` and published catalogue rows. The only view granted to `authenticated` (`business_customer_balances`) is `security_invoker`, so it is safe.
- **Audit:** `audit.log` with `audit.capture()` triggers.
- **Notifications:** an in-app `notifications` table.
- **Document numbers:** `document_sequences` with `private.next_document_number()`.

### 1.2 Catalogue
Three product tables, each with its own job:

| Table | Role |
|---|---|
| `products` + `categories` + `product_images` | Public catalogue (18 products, 6 categories). Quote-only: no price column. |
| `mockup_products` (14) + `studio_products` (5) / `studio_views` (0) / `studio_options` (0) | Studio supports: print areas, photos, colours, sizes. **Not yet configured by MSLAB.** |
| `business_products` (10) | Internal stock items and services for the back office (separate from the public catalogue, ADR-028). |

### 1.3 Orders, customers, payments
- **Orders:** `business_sales` + `business_sale_items` + `business_sale_events` + `business_payments`.
  - Created only by staff through `business_record_sale()`, which requires `business.sales.manage`.
  - Idempotent through `client_key`.
- **Order status:** `new → confirmed → in_production → quality_check → ready → delivered | cancelled`.
- **Payment status:** `unpaid | partial | paid`.
- **Payment method:** `cash | transfer | cheque | card | other`.
- **Missing for a marketplace:**
  - statuses: *payment pending*, *shipped*, *delivery failed*, *returned*;
  - carrier and tracking number;
  - refunds and returns;
  - a marker for which channel an order came from.
- **Customers:** `business_customers` (individual or company). Only staff create them; there are no customer accounts.
- **Quotations:** `quotation_requests` can be linked to a sale (`business_sales.quotation_request_id`). Public tracking (`track_quotation`) follows the sale's status.
- **Not present:** public cart, checkout, online payment, delivery partner integration.

### 1.4 Studio (ADR-026)
- **Built:** a complete 2D editor in `components/print-on-demand/studio/*` (about 2,200 lines, no extra dependency). It has:
  - layers, move / resize / rotate, undo/redo;
  - artwork clipped to the print area, with an overflow warning;
  - resolution (DPI) check against the real print size;
  - high-resolution mockup export.
- **Security already in place:**
  - file types are checked from the file's bytes (`file-sniff.ts`);
  - uploads go to the private bucket `custom-uploads` with single-use tickets;
  - the server re-validates every design (`design.ts`, `resolve-design.ts`).
- **Switched off by the owner on 2026-11-24** (`STUDIO_ENABLED = false`).
- **Missing for the marketplace:**
  - template editing with protected elements;
  - saved drafts and design versions;
  - a back view for the photo mockups;
  - real production specifications.

### 1.5 Platform
- Next.js 16.4 with `app/[lang]` (fr/ar/en). `proxy.ts` refreshes the auth session for `/admin` only.
- E-mail through Resend's HTTP API.
- **No server-side Supabase secret key is used anywhere.** Everything goes through RLS and `security definer` RPCs. This is a strength to keep.
- **Hosting:** the Vercel team is suspended for CPU fair use until 2026-12-28, and the move to self-hosting is pending. The marketplace cannot go live before hosting is settled.

---

## 2. Conflicts with the specification (need a decision, not code)

### 2.1 Positioning
`POSITIONING.md` §1 is a hard constraint: *"bulk orders only… No cart, no 'buy now', no unit prices."*

The marketplace sells single items at public retail prices with a cart. Building it means the owner formally amends the positioning.

**Recommendation:** run it as a separate sub-brand area ("MSLAB Creators", `/createurs`, `/boutique`):
- it has its own navigation entry;
- the B2B site, its copy and its quote-only CTAs stay bulk-only;
- otherwise the public site would contradict itself.

### 2.2 "Reuse the existing checkout and customer database"
There is no checkout and no customer database open to the public. The proposal (Phase 4) is:
- a **new public order intake** (a `security definer` RPC) that writes into the **existing** `business_sales` / `business_customers` tables, with prices computed on the server;
- not a second order system.

### 2.3 Payment
- There is no payment provider. **Cash on delivery** is the realistic MVP; online card payment (CMI or similar) is a separate project.
- "Payment confirmed" then means "**cash collected and recorded**" (a `business_payments` row). For COD, the carrier remits the cash later, and that remittance date is what makes a commission payable.

### 2.4 Studio
- The owner switched it off. The proposal is to re-enable it **only inside the creator workspace**, not for the public.
- Print-resolution validation needs MSLAB's real print sizes per product and side. Today there are none (§4 D6).

### 2.5 Prices
- Every price and commission in the specification is illustrative. `CLAUDE.md` §1 forbids inventing business figures.
- Real selling prices and commissions per product and variant come from the owner, entered in the admin, before any product is published.

---

## 3. Target architecture (all phases, for context)

**Principles:**
- One database.
- Existing entities are extended rather than duplicated.
- Creator data sits behind dedicated helpers: `private.current_creator_id()` and `private.is_active_creator()`.

| Spec entity | Decision |
|---|---|
| creator_applications | **New** (Phase 1) |
| creators | **New** (Phase 1). 1:1 with `auth.users`; separate from `admin_profiles` |
| creator_terms_acceptances | **New** (Phase 1). Stores the terms version and a hash of the accepted text |
| creator_templates | **New** (Phase 2). Built on `mockup_products` / `studio_products` (print areas, views) plus a list of editable fields |
| creator_designs | **New** (Phase 2). Same design-spec format as `custom_request_details.design` (`features/print-on-demand/design.ts`), versioned |
| creator_products / creator_product_variants | **New** (Phase 2–3). Reference `products` (public catalogue) and Studio colour/size options; no copy of catalogue rows |
| design_reviews | **New** (Phase 2). Append-only moderation history |
| creator_storefronts | **Merged into `creators`** (slug, bio, avatar, social links): it is a strict 1:1 relationship |
| creator_links / marketplace_attributions | **New** (Phase 3). Clicks stored with hashed IPs only, like the forms |
| orders / order items / customers | **Reuse** `business_sales`, `business_sale_items`, `business_customers`. Additive changes only: a `channel` column ('staff' / 'marketplace'), the new status values, and carrier / tracking columns |
| creator_commission_rules | **New** (Phase 5). Per product or variant, with effective-from / effective-to dates, never updated in place |
| creator_commissions | **New** (Phase 4–5). One row per `business_sale_items.id`. The commission amount and rule id are captured when the item is created. States: pending / on_hold / approved / payable / paid / reversed |
| creator ledger | **New** append-only `creator_ledger_entries` table (signed amounts). The wallet is computed from it, never stored as an editable balance |
| creator_payout_requests / creator_payout_transactions | **New** (Phase 5). Written by staff RPCs only, with audit triggers |

**Internal production costs:** `business_sale_items.unit_cost` and `business_products` stay staff-only. Creator-facing views read only commission rows, never sale rows.

---

## 4. Decisions needed before Phase 1 is applied

_D1–D5 approved by the owner on 2026-12-04 ("Approve Phase 1"). What was built is in §6._

| # | Decision | Recommendation |
|---|---|---|
| D1 | Amend `POSITIONING.md` to allow single-unit B2C retail for creator products only | Yes, as the separate "MSLAB Creators" area (§2.1) |
| D2 | How creators get an account | _Approved 2026-12-04; built differently, see §6.2._ **Invite after approval, no open sign-up.** An approved application unlocks a one-time e-mail code sign-in for that address only, enforced by a Supabase **"before user created" Auth hook** that rejects any e-mail not approved (or not staff). No secret key is needed in the app, and spam accounts are impossible |
| D3 | Where Phase 1 migrations run first | A **Supabase branch or a separate staging project**. The only project today holds live customer data. First reconcile the local migration file names with the remote history (§1.1) |
| D4 | Creator terms (IP and copyright warranty, takedown, commission rules, payouts) and the privacy-policy update (CNDP, loi 09-08) | Draft from the specification, then review by a Moroccan lawyer before the pilot. Phase 1 stores the accepted version, so the text can change later |
| D5 | Workspace languages | FR + AR at launch, EN dictionary keys created at the same time (the site's parity rule) |
| D6 | (Phase 2, start collecting now) Studio specs for the 4 pilot products: photos per side, print area in px **and** mm, colours, sizes, minimum DPI | Owner provides them (`docs/STUDIO.md` §4) |
| D7 | (Phase 4–5) Payment (COD only?), carrier and shipping fee, return/refund policy for personalised items, real prices and commissions, tax treatment of payouts to individuals | Owner + accountant. Nothing is invented in code |

---

## 5. Phase 1 proposal — registration, approval, permissions, database foundation

### 5.1 Scope
1. **Public application page.**
   - URLs: `/fr/createurs/candidature`, `/ar/createurs/candidature`, `/en/creators/apply`.
   - Fields:
     - name, e-mail, phone;
     - city (optional);
     - creator description;
     - up to 5 social links;
     - portfolio: URLs and/or up to 3 images, uploaded to the existing private bucket under a new `creator-applications/` folder with the existing single-use ticket mechanism;
     - consent checkbox.
   - Same protections as today's forms: honeypot, minimum fill time, per-IP-hash rate limit, `submission_key`.
   - On success: a reference `MSC-2026-000001` (new `document_sequences` row) and an acknowledgement e-mail.
2. **Application tracking.** `/createurs/suivi` asks for reference + e-mail and shows the status (`pending / under_review / approved / rejected`, plus the reason when rejected). It reuses the throttled `track_quotation` pattern (`private.tracking_attempts`).
3. **Back office.** New entries under `/admin/creators`:
   - list of applications with filters and a detail page (portfolio files downloaded through the existing `file-check`);
   - actions: *start review*, *approve*, *reject with reason* (reason required);
   - list of creators: suspend / block / reactivate, with a reason;
   - every action goes through an RPC, is logged in `audit.log` and appears in a status history.
4. **Creator sign-in.** `/[lang]/espace-createur/connexion`:
   - one-time e-mail code (Supabase OTP);
   - allowed only for approved addresses (D2);
   - `proxy.ts` also refreshes the session on `/espace-createur/*`;
   - staff and creator sessions stay separate: an admin cannot use the creator workspace as a creator, and a creator is refused by `/admin` (no `admin_profiles` row).
5. **Terms gate.** On first sign-in, and again whenever the terms version changes, the creator must accept the terms before reaching anything else. Accepting records:
   - the version and the SHA-256 of the text;
   - the timestamp;
   - the hashed IP.
6. **Workspace shell.** `/espace-createur` contains:
   - an empty overview;
   - a "My store" profile form: display name, slug, bio, avatar, social links (saved but not public until Phase 3);
   - a **Studio entry that answers "access denied"** unless the creator is approved, active and has accepted the current terms (spec acceptance test 1).
7. **Permissions.** New rows in `permissions`, assigned to the Gérant by default; the owner assigns them to others:
   - `creators.applications.review`
   - `creators.manage`

### 5.2 Proposed migration (one file, additive, not yet written to `supabase/migrations`)
`20261205100000_creators_foundation.sql`:

- **Enums:**
  - `creator_application_status` (`pending, under_review, approved, rejected`);
  - `creator_account_status` (`active, suspended, blocked`).
- **`public.creator_applications`:**
  - `id`, `reference` (unique), `locale`;
  - `full_name`, `email` (domain `public.email_address`), `phone` (E.164), `city`;
  - `description`, `social_links jsonb` (array of {network, url}, checked), `portfolio_urls text[]`;
  - `status`, `rejection_reason` (required when rejected, by check constraint);
  - `reviewed_by → admin_profiles`, `reviewed_at`;
  - `ip_hash`, `created_at`, `updated_at`.
  - Partial unique index on `lower(email)` where status is pending, under review or approved (one open application per e-mail).
- **`public.creator_application_files`:** `application_id`, `storage_path` (private bucket), `mime`, `size`.
- **`public.creator_application_events`:** append-only status history (from, to, note, by, at).
- **`public.creators`:**
  - `id` (= `auth.users.id`), `application_id` (unique);
  - `display_name`, `slug` (unique, lowercase, reserved words rejected), `bio`, `avatar_path`, `social_links`;
  - `status creator_account_status`, `status_reason`;
  - `created_at`, `updated_at`.
- **`public.creator_terms_versions`:** `version`, `text_sha256`, `published_at`, `is_current`.
- **`public.creator_terms_acceptances`:** `creator_id`, `version`, `text_sha256`, `accepted_at`, `ip_hash`. Unique on (creator, version).
- **Helpers** (`security definer`, `search_path = ''`):
  - `private.current_creator_id()`;
  - `private.is_active_creator()`: approved, status active, and current terms accepted.
- **RPCs:**
  - `submit_creator_application` (anon, with the key and throttling);
  - `track_creator_application`;
  - `creator_accept_terms`, `creator_update_profile` (creator; slug and status are protected);
  - `review_creator_application(id, action, reason)` and `set_creator_status(id, status, reason)` (staff with `can()`; they write the history and an audit row).
- **Auth hook:** `private.before_user_created(event jsonb)`. It allows sign-up only when the e-mail is staff-invited or belongs to an approved application with no account yet. Enabling the hook is a dashboard step for the owner.
- **RLS:**
  - applications and files: no anon reads; staff read with `creators.applications.review`; no direct writes (RPC only);
  - `creators`: a creator reads their own row only; staff read with `creators.manage`; direct updates revoked;
  - terms acceptances: a creator reads their own; inserts go through the RPC only;
  - `audit.capture()` triggers on every new table.
- **Seed:** two permission rows and one sequence row. **No creator data and no prices.**

### 5.3 Tests (shipped with the phase)
- **Integration** (`tests/integration`, same harness as `submissions.test.mts`):
  - an anonymous user cannot read applications;
  - creator A cannot read B's row, files or acceptances;
  - a creator cannot change their own `status` or `slug` outside the RPC rules;
  - staff without the permission are refused;
  - a non-approved e-mail cannot sign up (hook);
  - a rejection without a reason fails;
  - a duplicate open application is refused.
- **E2E** (`tests/e2e`): apply in fr and ar (RTL) at 360 px; track the application; admin approves; creator signs in, accepts the terms and reaches the workspace; Studio entry is denied before approval and allowed after; a suspended creator is denied.
- `npm run lint`, `npx tsc --noEmit`, `npm run build`.

### 5.4 What Phase 1 does not touch
- Quotations, sales, payments, stock, CRM and existing admin screens.
- The public catalogue and the B2B copy.
- `STUDIO_ENABLED` stays false for the public.

**Rollback:**
- Phase 1 consists only of new tables and functions, plus two permission rows.
- Dropping them restores today's state; no existing row is ever rewritten.

### 5.5 Order of work once approved
1. Owner decisions D1–D5.
2. Reconcile the migration history and create the staging branch.
3. Write the migration and the RLS tests, and run them on staging.
4. Build the public form, tracking page, admin screens and workspace shell.
5. Run e2e in fr/ar.
6. Ask for **separate, explicit approval** before applying the migration to the live project.

### 5.6 Later phases (unchanged from the specification, with the adjustments above)
_Detailed proposal for Phases 2–4 (creator products, shop pages, cart and orders), with decisions D8–D14 (approved 2026-12-04 as recommended): `docs/CREATOR_SHOP_PROPOSAL.md`._

- **Phase 2:** Studio for creators.
  - Template fields, drafts and versions, front and back.
  - Moderation with an admin preview identical to the public page.
  - Needs D6.
- **Phase 3:** public storefronts `/createurs/[slug]` and products `/boutique/[creator]/[product]`.
  - Tracking links with a configurable 30-day, last-click attribution window, validated on the server through a signed first-party cookie.
- **Phase 4:** cart and public order intake into `business_sales`.
  - COD, server-side prices, attribution and commission captured per order item.
  - New statuses, plus carrier and tracking columns.
  - Needs D7.
- **Phase 5:**
  - commission engine with rules and effective dates;
  - append-only ledger and wallet;
  - manual payouts.
- **Phase 6:** analytics.

---

## 6. Phase 1 — as built (2026-12-04)

Built locally on the working tree. **Nothing has been applied to any Supabase project**, nothing is deployed, and the feature flag `CREATORS_ENABLED` (`src/config/features.ts`) is off unless the build sets `NEXT_PUBLIC_CREATORS_ENABLED=true` (never set on Vercel today), so every creator page returns a real 404 and the admin menu entry is hidden.

### 6.1 Files
| Area | Files |
|---|---|
| Migration (not applied) | `supabase/migrations/20261205100000_creators_foundation.sql` |
| Routes, flag, proxy | `src/i18n/routes.ts` (six `creator-*` sections), `src/config/features.ts`, `src/proxy.ts`, `src/lib/supabase/proxy-session.ts` (`refreshCreatorSession`) |
| Domain module | `src/features/creators/` — `schema.ts` (Zod), `db-types.ts` (temporary types), `submit.ts`, `access.ts`, `actions.ts` (public), `account-actions.ts` (creator), `admin-actions.ts`, `notifications.ts`, `admin-dictionary.ts`, `admin-labels.ts` |
| Terms | `src/content/creator-terms/index.ts` (FR/AR/EN draft, version `2026-12-04`, SHA-256 of the text stored with each acceptance) |
| Public pages | `src/app/[lang]/(creators)/creator-apply`, `creator-status` (route group with its own header and footer, see CREATOR_SHOP_PROPOSAL.md §9) |
| Creator pages | `creator-sign-in`, `creator-terms`, `creator-workspace`, `creator-studio` (gate only) |
| Components | `src/components/creators/*`, `src/components/admin/creator-forms.tsx` |
| Admin | `src/app/admin/(panel)/creators/applications` (+ `[id]`), `creators/accounts` (+ `[id]`); menu entry "Créateurs" under *More* |
| Strings | `creators` block in `src/i18n/dictionaries/{fr,ar,en}.json`; admin text in `admin-dictionary.ts` and `shell-dictionary.ts` |
| Tests | `tests/unit/creator-schema.test.mts` (Zod), `tests/integration/creators.test.mts` (REST, visitor), `tests/sql/creators_flow.sql` (SQL flow as each role, local stack only) |

| Localized URL | fr / ar | en |
|---|---|---|
| Apply | `/fr/devenir-createur` | `/en/become-a-creator` |
| Status | `/fr/suivi-candidature` | `/en/application-status` |
| Sign-in | `/fr/connexion-createur` | `/en/creator-sign-in` |
| Workspace | `/fr/espace-createur` | `/en/creator-workspace` |
| Terms | `/fr/conditions-createurs` | `/en/creator-terms` |
| Studio | `/fr/studio-createur` | `/en/creator-studio` |

Only the apply page is indexable (and listed in the sitemap when the flag is on). Session pages send `X-Robots-Tag: noindex` from the proxy.

### 6.2 Differences from the proposal in §5
- **No "before user created" Auth hook.** Which sign-up paths trigger it is not documented well enough to be sure it never blocks a staff invitation. Instead:
  - the sign-in page sends a code only when `creator_sign_in_allowed(email)` is true (approved application, not blocked), and answers the same way for any address;
  - `signInWithOtp({ shouldCreateUser: true })` creates the Auth user on the first sign-in, so **Auth sign-ups must be enabled** on the project (dashboard setting to check before go-live);
  - after the code is verified, `creator_claim_account()` links the user to the approved application. Staff accounts, blocked creators and addresses without an approved application are refused and signed out again;
  - an Auth user created directly through the public Auth API gets **no** rights: no `creators` row, no `admin_profiles` row, so RLS shows them nothing. Residual risk: unused Auth users; can be cleaned up later or the hook added once tested on staging.
  - The Auth e-mail template for "Magic link / OTP" must show the code (`{{ .Token }}`): the form asks for the code, not a link.
- **Links are checked in the database too.** `private.is_public_https_url`, `private.creator_social_links_valid` and `private.creator_portfolio_valid` back CHECK constraints on `creator_applications` and `creators`: https only, a real host name, ≤ 300 characters, ≤ 6 social links (known networks) and ≤ 5 portfolio links. Added after the local test found that the RPC accepted a `javascript:` link; the Zod schema uses the same rule.
- **Portfolio: links only** (up to 5, https). File uploads are deferred to Phase 2: the existing uploader is tied to print-on-demand tickets.
- **Reference prefix `CRE-YYYY-NNNNNN`** (own sequence). `MSC-` is already used by contact messages.
- **Rate limits:** applications 3 per hour per IP hash; status lookups share `private.tracking_attempts` (10 per 10 minutes); sign-in attempts and wrong codes share the admin sign-in counter (`admin_auth_guard`).
- **Terms:** the text lives in the repository. Staff publish the version in */admin/creators/accounts* (button). If the published version differs from the build's text, nothing can be accepted (the page says so) — this prevents storing an acceptance for a text that was never shown.
- **Store address (slug)** can be reserved from the workspace, but no public store exists yet (Phase 3).
- **Acknowledgement e-mail to the applicant:** not sent in Phase 1 (only the internal staff e-mail, when the e-mail provider is configured). The success screen shows the reference and the status page.

### 6.3 Before the migration can be applied (needs separate approval)
1. ~~Staging: a Supabase branch (paid) or a local Supabase in Docker.~~ Done on a local stack, see §6.4. Still open: reconcile the migration history with the live project (§1.1) before applying there.
2. Regenerate `database.types.ts`, delete `src/features/creators/db-types.ts`, remove the `asCreatorsClient` casts. The generator types nullable RPC arguments as plain `string`: the calls that pass `null` (`p_reason`, `p_slug`, `p_bio`, `ip_hash`/`p_ip_hash`) will then need `?? undefined` or a small wrapper.
3. Auth settings: sign-ups enabled; OTP e-mail template with `{{ .Token }}`; check the OTP expiry.
4. Lawyer review of the terms (D4); then update the privacy policy (creator data).
5. Set `NEXT_PUBLIC_CREATORS_ENABLED=true` for the staging build only (read at build time), test in fr/ar at 360 px, then ask before touching the live project.

### 6.4 Local staging results (2026-12-04)
A local Supabase stack (CLI 3.5.0, Docker; config kept outside the repository, ports 554xx) with **all 33 migrations applied to an empty database** — no error. Nothing was sent to the live project.

| Check | Result |
|---|---|
| `tests/sql/creators_flow.sql` — application, duplicates, rate limit, tracking, RLS per role (visitor, applicant, creator, reviewer, administrator), review transitions, MFA requirement, account claim, terms publish/accept, profile and slug rules, suspend/block, audit rows | **75 / 75 pass** |
| `tests/integration/creators.test.mts` through the local REST API (publishable key, `FORM_SUBMISSION_KEY=local-test-key`) | **10 / 10 pass** |
| Types generated from the local database vs `db-types.ts` | Same tables, columns, enums, RPC names, argument names and return types |
| `npm run test:unit`, `npx tsc --noEmit`, ESLint on the creator files, `npm run build` | Pass (227 unit tests) |

Found and fixed during the run: links were not validated in the database (see §6.2). By design, a visitor reading a creator table gets *permission denied* (`42501`), not an empty list: the `anon` role has no SELECT grant on them.

Also checked in the browser (production build with the flag on, served on :3200 against the local stack): the apply page in fr/ar/en, and the creator sign-in end to end — code e-mail caught by the local Mailpit, account claimed, redirect to the terms. Two settings this needs, both already on the go-live list: `FORM_SUBMISSION_KEY` must be 64 hex characters (the app refuses anything else), and the Auth "Magic link" e-mail template must contain `{{ .Token }}` (the default template only has a link). Not covered yet: staff MFA in the browser and the admin review screens.

**Shop (Phase 3) built locally on the same stack, 2026-12-05:** see `docs/CREATOR_SHOP_PROPOSAL.md` §9 (61/61 shop SQL checks, demo data, pages, cart, checkout stopping at "orders not open yet").

**Re-run locally:** `npx supabase@3.5.0 start` in a folder whose `supabase/` holds a copy of the migrations; then `docker cp` + `psql -f tests/sql/creators_flow.sql` (header of the file), and
`NEXT_PUBLIC_SUPABASE_URL=<local API URL> NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=<local publishable key> FORM_SUBMISSION_KEY=local-test-key node --test tests/integration/creators.test.mts`. The SQL file writes the hash of `local-test-key` into `private.app_config` inside its transaction; for the REST test, set it once in the local database the same way. Never run either file against the live project.
