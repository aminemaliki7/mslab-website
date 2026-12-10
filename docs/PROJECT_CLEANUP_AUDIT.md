# MSLAB — Project cleanup audit (Phase 1, no deletions)

Date: 2026-12-10 · Base commit `2732777` + uncommitted mobile work · Author: Claude (audit only)

Nothing has been deleted, moved or modified. This report lists candidates. Phase 3 starts only after the owner approves it, item by item or by group.

## How references were verified

Every candidate was checked in all of these places before it was listed:

1. **The whole repository**, all tracked text files: `src`, `scripts`, `supabase` (migrations and seed), `tests`, `docs`, configs and `.github`. Searched by file name, URL path and stem.
2. **Static imports.** A script resolved every `import` / `from` / `import()` (both the `@/` alias and relative paths) to list files that nothing imports. Next.js file conventions (`page`, `layout`, `route`, `icon`, `sitemap`, `robots`, `global-not-found`…) count as entry points.
3. **Dynamic paths.** Template-built paths were read by hand, for example `/mockups/photos/${key}.webp` in `src/features/print-on-demand/placeholder-views.ts` and `-square.webp` crops in `src/config/photos.ts`.
4. **The live database** (`mslab-dev`), with **one read-only `SELECT`**. It scanned every text, JSON and array column of every `public` table for site paths (`/catalog/`, `/shop/`, `/mockups/`, `/portfolio/`, `/brand/`, `/media/`). Nothing was written.
   - `product_images.storage_path` uses 15 `/catalog/mockups/…-cutout.webp` files and 4 `/catalog/products/…` files.
   - `creator_product_revisions.mockups` uses all 20 `/shop/mslab-originals/*` files, **including the `-design.webp` artwork**.
5. **Generator scripts.** Several images are inputs or outputs of `scripts/*.mjs`. An image a script *reads* is kept. An unused image a script *writes* is noted as "regenerated if the script runs again".
6. **Byte-identical files.** `md5sum` across `public`, `src/assets`, `src/app` and `design`.

Risk scale:
- **LOW** = verified unused everywhere, and nothing public links to it.
- **MEDIUM** = unused in code, but something outside the code could depend on it.
- **HIGH** = in use, or its usage cannot be proven.

---

## A. Confirmed unused: recommended DELETE

### A1. Media (18 files, ≈ 0.7 MB)

| # | Path | Why it looks unnecessary | Verification | Risk | Action |
|---|---|---|---|---|---|
| 1 | `public/brand/proposal/mslab-logo-v2.svg`, `mslab-logo-v3.svg` | Logo proposals from 2026-11-16; the final logo is `public/brand/mslab-logo.svg` | 0 references in repo; not in DB | LOW (public URL, but never linked by the site) | DELETE, or move to `design/brand-proposals/` if you want to keep them |
| 2 | `public/portfolio/mslab-ma-home.jpg` | Studio portfolio images live in the Storage bucket, not in `public/`; Studio is switched off (`STUDIO_ENABLED = false`) | 0 references in repo; not in DB | LOW | DELETE |
| 3 | `src/assets/production/heat-press-illustration-navy.jpg` | Navy recolour of the hero illustration; the site imports only the red `heat-press-illustration.jpg` | Not imported; bundled assets are not public URLs | LOW | DELETE |
| 4 | `src/assets/creators/printed-cap-04.webp`, `womens-graphic-tee-02.webp`, `mens-graphic-tee-02.webp`, `mens-graphic-tee-04.webp`, `womens-graphic-tee-04.webp` | Not used by `src/config/creator-photos.ts`; four are byte-identical copies of `public/shop/mslab-originals/*`, which stay | Not imported anywhere; output of `scripts/build-creator-photos.mjs` | LOW | DELETE, and remove the 5 rows from `src/assets/creators/CREDITS.md` |
| 5 | `public/catalog/mockups/…-cutout-square.webp` for **hoodies, tote-bags, corporate-kits, letterhead, paper-bags, flyers, stickers, leaflets, books** (9 files) | Square crops made for every product, but `src/config/photos.ts` uses only 6 of them | Not in code or DB; output of `scripts/build-catalogue-mockups.mjs` (regenerated if the script runs again) | LOW | DELETE |

### A2. Dead code (≈ 190 lines)

| # | Path / symbol | Why | Verification | Risk | Action |
|---|---|---|---|---|---|
| 6 | `src/components/catalog/service-index.tsx` (whole file, 65 lines) | Old services list; no importer since 2026-11-20 | Import resolver and `grep -w ServiceIndex` show 1 hit (itself) | LOW | DELETE |
| 7 | `src/components/print-on-demand/pod-showcase.tsx`: `MockupArt`, `ProductPicker` (≈ 50 lines) | Only `HeroMockups` is imported (print-on-demand page) | `grep -w` shows the declaration only | LOW | DELETE these two functions |
| 8 | `src/components/ui/icons.tsx`: `GlobeIcon` | Never used | declaration only | LOW | DELETE |
| 9 | `src/components/illustrations/index.tsx`: `ProductPlaceholderIllustration` | Replaced by `ProductArt` | declaration only | LOW | DELETE |
| 10 | `src/components/illustrations/service-art.tsx`: `CORE_SERVICE_SLUGS` | Never read | declaration only | LOW | DELETE |
| 11 | `src/config/photos.ts`: `CONTAIN_PHOTOS` | Never read | declaration only | LOW | DELETE |
| 12 | `src/features/admin/labels.ts`: `CONTENT_STATUS_KEYS`, `formatDateTime` | Never used | declaration only | LOW | DELETE |
| 13 | `src/i18n/localize.ts`: `hasTranslation` | Never used | declaration only | LOW | DELETE |
| 14 | `src/components/admin/business/scan-bar.tsx`: `unknownCodeFeedback` | Never used | declaration only | LOW | DELETE |
| 15 | `src/features/business/queries.ts`: `lowStockProducts` | Query never called; the inventory pages compute low stock their own way | declaration only | LOW | DELETE (easy to bring back from git if a low-stock alert is built) |

### A3. Unused CSS (≈ 40 lines of `src/app/globals.css`)

| # | Selectors | Why | Verification | Risk | Action |
|---|---|---|---|---|---|
| 16 | `.logo-lockup`, `.logo-corner-front`, `.logo-corner-flap(-front/-back)` and `@keyframes mslab-corner-front` / `mslab-corner-flap` | Animated corner of an earlier logo; the current wordmark has no such elements | No class in any `.tsx` / `.ts` / `.svg`, including built class names | LOW | DELETE |
| 17 | `.hero-crop-mark(-2/-3/-4)` and `@keyframes mslab-crop-mark-enter` | Earlier hero decoration | as above | LOW | DELETE |
| 18 | `.anim-grow-x` (selector rules only; the `mslab-grow-x` keyframes are still used elsewhere) | No element uses it (`anim-grow-y` is used) | as above | LOW | DELETE |
| 19 | `.settle-frame` / `.reveal-settle` | Scroll-reveal variant no longer used | as above | LOW | DELETE |

### A4. Stray file

| # | Path | Why | Verification | Risk | Action |
|---|---|---|---|---|---|
| 20 | `.brief.tmp.mjs` (repo root, tracked) | One-off Playwright diagnosis script for the brief form ("only custom for diagnosis"), committed by accident in `11c6f70` | Referenced nowhere; not in `package.json` scripts | LOW | DELETE |

---

## B. Uncertain: REVIEW (owner decision needed)

| # | Path | Observation | Risk | Recommendation |
|---|---|---|---|---|
| B1 | `public/catalog/products/corporate-kits.webp`, `custom-hoodies.webp`, `custom-hoodies-back.webp`, `custom-t-shirts.webp` | Not used by the app, the live DB, the current seed or the generator. **But** old migrations (`20261123120000…`, `…150000`, `…180000`) still insert these paths before later migrations replace them. | MEDIUM | **KEEP until the move to the new host is done.** Replaying the migrations on a fresh database (PRODUCTION_DATA_PLAN) passes through these paths. Delete afterwards. |
| B2 | `design/homepage-proposal/` (27 files, 856 KB) | The ADR-032 redesign mock-up, **set aside** on 2026-12-06. 25 of its 26 images are byte-identical copies of live files; only `index.html` is unique. | LOW | Your call: delete (the proposal text stays in `docs/WEBSITE_REDESIGN_PROPOSAL.md`), or keep while the idea is parked. |
| B3 | `design/creators-photos/` (30 files, 10 MB, the largest folder in git) | Source photos and AI upscales read by `scripts/build-creator-photos.mjs`. Needed only to rebuild `src/assets/creators`. | LOW | KEEP in this cleanup. Later option: store the originals outside git (Drive) to slim the repository. |
| B4 | Inline script in `src/app/[lang]/layout.tsx:30` that adds `<html class="logo-intro">` | After A3 #16, the class it sets styles nothing. Removing it also changes the inline-script hash if the CSP pins it. | MEDIUM | Remove together with #16 only after checking `next.config.ts` CSP; otherwise leave it. |
| B5 | `src/features/admin/auth.ts`: `getAdmin`, `requireOwner` | Unused authorization helpers. | MEDIUM (security code) | KEEP. They are the documented way to guard future owner-only actions. |
| B6 | `src/features/catalog/queries.ts`: `categoryTag` | Unused cache-tag helper (its twin `productTag` is used). | LOW | KEEP for consistency (CLAUDE.md names the `category:<id>` tag). |
| B7 | `src/features/print-on-demand/tshirt-template.generated.ts` | Never imported, but `scripts/build-tshirt-mockup.mjs` rewrites it on every run. | LOW | KEEP (deleting it only leaves a diff the next time the script runs). |
| B8 | Out-of-date docs: `TECHNICAL_AUDIT.md` (project start), `DEVELOPMENT_ROADMAP.md` (2026-11-14), `MOBILE_AUDIT_AND_PLAN.md` (superseded by DESIGN_SYSTEM "Phone patterns"), `CATALOG_AUDIT_AND_PLAN.md`, `CX_AUDIT_AND_PLAN.md`, `STUDIO_CX_PLAN.md` (Studio off), `WEBSITE_REDESIGN_PROPOSAL.md` (set aside; 0 references) | Historical plans whose work is done or parked. Other docs link to most of them. | LOW | **Move to `docs/archive/`** and fix the links; don't delete them, because the decision history matters. |
| B9 | `README.md` | Still the `create-next-app` boilerplate (yarn/pnpm/bun, Geist font, Vercel deploy link). | LOW | Replace with a short project README pointing to `CLAUDE.md` and `docs/`. |
| B10 | `CLAUDE.md` §2 and §8 | Stale lines: "Zod (to be added)" (it is a dependency), "Email provider TBD", "Hosting: Vercel" (moving to own host), and §8 "Phase 1… src/app template untouched". | LOW | Update the text; no deletion. |
| B11 | Consolidation: `src/components/layout/footer-group.tsx` and `src/components/ui/phone-fold.tsx` | Both are phone-only folds with the same button and panel logic (both added during the 2026-12-10 mobile work). | LOW | Optionally make `FooterGroup` use `PhoneFold` (about 30 lines saved). Not required. |

---

## C. Verified in use: KEEP (checked so they are not cleaned by mistake)

- **Routes, all 99 files.** None is obsolete.
  1. **Essential public pages (20 + 13):**
     - Home, services and service pages
     - Catalogue categories, product pages
     - Quote, contact, tracking, about
     - Shop, shop product, cart, checkout
     - Creator pages: apply, sign-in, status, workspace, studio, terms, profiles and designs
     - Creator pages that sit behind `CREATORS_ENABLED` carry `noindex` while hidden.
  2. **Essential admin pages (62 in `admin/(panel)` + `login`, `mfa`):**
     - Catalogue, creators, sales/CRM, finance, inventory, operations, production
     - Settings, team, guide, search, notifications
  3. **Legal and compliance:** `legal`, `privacy`, `cookies`, `terms`, `sales`, `delivery`, `returns`, `custom-orders`. Each 6-line page renders `legalDocumentPage(...)`.
  4. **Utility routes:**
     - `admin/export/[kind]` (CSV export)
     - `c/[code]` (creator short links)
     - `[...rest]` (localized 404)
     - `sitemap.ts`, `robots.ts`, `global-not-found.tsx` (enabled by `experimental.globalNotFound`), `global-error.tsx`
  5. **Kept on purpose:**
     - `catalog/page.tsx` is a 301 redirect from the old catalogue URL to home, kept for SEO.
     - `studio/page.tsx` sits behind `STUDIO_ENABLED = false`; it is a feature flag, not dead code.
     - Admin `catalog`, `creators`, `sales` and `settings` index pages are 6-line redirects to their first tab.
- **Media:**
  - **Next.js icon files:** `src/app/icon.svg`, `icon1.png`, `apple-icon.png`, `favicon.ico`.
  - **Search Console verification:** `public/google0519d0a50076684c.html`, used in `src/app/[lang]/layout.tsx`.
  - **Public brand files:** `public/brand/mslab-mark.svg`. It may be linked from outside the site (email templates, social profiles), so it is kept.
  - **All `/shop/mslab-originals/*`:** the database uses them, including the `-design.webp` files.
  - **3D print video:** `public/media/3d-printing/*` (mp4, webm and poster, 4.3 MB, used on the homepage).
  - **Studio photo mockups:** `public/mockups/photos/*`, loaded dynamically by `placeholder-views.ts`.
  - **Generated vector templates:** `public/mockups/svg/*`, output of the `build-*-mockup` scripts and documented in `docs/STUDIO.md`.
  - **Generator inputs:** the 10 `public/catalog/products/*` files that `build-catalogue-mockups.mjs` reads, plus the 4 the database uses.
  - **Script sources:** `design/catalogue-mockups/*`.
- **Byte-identical copies.** These are intentional and stay. The same photo exists in several folders because each copy has a different role: served public URL (database), bundled `next/image` asset, script input. Merging them would mean changing database rows or imports, which is out of scope.
- **Dependencies.** All 8 production and 10 development dependencies are used. Nothing to remove.
  - **Production:**
    - Supabase clients
    - `barcode-detector` (admin scanner)
    - `server-only` (36 files)
    - `zod` (32 files)
    - Next / React
  - **Development:**
    - Playwright and `@axe-core/playwright` (e2e and a11y tests)
    - `@tailwindcss/turbopack` (`next.config.ts`)
    - ESLint, TypeScript, types
  - **None is misplaced:** no development tool sits in `dependencies`.
- **Exported types used only in their own file** (about 150, listed by the audit script). The extra `export` keyword is harmless and no runtime code ships for it.

## D. Technical debt noted (not part of this cleanup)

- **Undeclared script packages.** `scripts/*.mjs` import `sharp` and `zxing-wasm`, which are not declared. They resolve only as transitive dependencies of `next` and `barcode-detector`. Declare them as devDependencies if the scripts must keep working after upgrades.
- **Local folders (git-ignored, no repo impact).** `.next/` is 1.8 GB of dev cache and `playwright-report/` is 652 KB. They can be cleared locally at any time.
- **Unused dictionary keys** in `src/i18n/dictionaries/*.json` were not audited. That needs a key-usage pass of its own, because some keys are read dynamically.

## Summary of the proposed Phase 3

| Group | Items | Size / lines | Risk |
|---|---|---|---|
| A1 media | 18 files | ≈ 0.7 MB | LOW |
| A2 dead code | 1 file + 13 symbols | ≈ 190 lines | LOW |
| A3 CSS | 4 blocks | ≈ 40 lines | LOW |
| A4 stray file | `.brief.tmp.mjs` | 1 file | LOW |
| B (optional) | archive docs, README/CLAUDE.md refresh, homepage proposal, fold consolidation | — | LOW–MEDIUM |

No route, database row, Storage object, dependency, translation or legal page is touched.
