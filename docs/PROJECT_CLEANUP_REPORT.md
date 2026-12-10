# MSLAB — Project cleanup report (Phases 3–4)

Date: 2026-12-10 · Scope: group **A** of `docs/PROJECT_CLEANUP_AUDIT.md`, approved by the owner ("Yes, delete A").
Group B (review items) was **not** touched. Nothing is committed yet.

## Result in numbers

| | Count |
|---|---|
| Files removed | **20**: 18 images, 1 component file, 1 stray script |
| Images removed | **18** (772 KB) |
| Dependencies removed | **0** (all 18 packages are in use) |
| Dead code removed | 1 file (65 lines) + 11 declarations (≈ 100 lines) + 7 now-unused imports |
| CSS removed | ≈ 68 lines of `src/app/globals.css` (4 selector blocks + 4 orphan `@keyframes`) |
| Routes removed | **0**: all 99 route files preserved |
| Components consolidated | **0** (the only candidate, B11, is optional and not approved) |
| Database / Storage changes | **none** (one read-only `SELECT` during the audit) |

## What was removed

**Images (A1)**
- `public/brand/proposal/mslab-logo-v2.svg`, `mslab-logo-v3.svg` (the empty `proposal/` folder went with them)
- `public/portfolio/mslab-ma-home.jpg` (the empty `portfolio/` folder went with it)
- `src/assets/production/heat-press-illustration-navy.jpg`
- `src/assets/creators/printed-cap-04.webp`, `womens-graphic-tee-02.webp`, `mens-graphic-tee-02.webp`, `mens-graphic-tee-04.webp`, `womens-graphic-tee-04.webp`
  - The four T-shirts are still on the site as house-store photos in `public/shop/mslab-originals/`.
  - `src/assets/creators/CREDITS.md` was updated with a note.
- 9 unused square crops in `public/catalog/mockups/…`: hoodies, tote bags, corporate kits, letterhead, paper bags, flyers, stickers, leaflets, books. The 6 crops the homepage uses are kept.

**Dead code (A2)**
- `src/components/catalog/service-index.tsx`
- `MockupArt`, `ProductPicker` (`pod-showcase.tsx`) and their `ArrowIcon` / `studioSelect` imports
- `GlobeIcon`, `ProductPlaceholderIllustration`, `CORE_SERVICE_SLUGS`, `CONTAIN_PHOTOS`
- `CONTENT_STATUS_KEYS` and `formatDateTime` (`features/admin/labels.ts`), and their `formatAdminDateTime` / `AdminLang` imports
- `hasTranslation`
- `unknownCodeFeedback` and its `Link` / `format` / `BusinessDict` imports
- `lowStockProducts`

**CSS (A3)**
- `.logo-lockup` / `.logo-corner-*` and `@keyframes mslab-corner-front` / `mslab-corner-flap`
- `.hero-crop-mark*` and `@keyframes mslab-crop-mark-enter`
- `.anim-grow-x`. The `mslab-grow-x` keyframes stay; another rule uses them.
- `.settle-frame` / `.reveal-settle` and `@keyframes mslab-settle`

**Stray file (A4):** `.brief.tmp.mjs`.

**Docs updated:** `docs/DESIGN_SYSTEM.md` no longer lists `ProductPlaceholderIllustration` or `anim-grow-x`.

## Validation

| Check | Result |
|---|---|
| `npm run typecheck` (route types + `tsc --noEmit`) | ✅ no errors |
| `npm run lint` | ✅ no errors, no warnings |
| `npm run test:unit` | ✅ 227 / 227 pass |
| `npm run build` | ✅ compiled; 336 / 336 static pages generated |
| Leftover references to anything removed (code, docs, CSS) | ✅ none. The hits that remain are historical docs, the generator script's list and the CREDITS note. |

**Pages fetched on the dev server (live data, read only).** Every page answered 200; the two redirects are expected:

- **Public pages:**
  - Home in fr, ar and en; Services in fr, ar and en
  - Catalogue category in fr and ar; product page in fr and en
  - Print on demand, About
  - Shop in fr and ar, plus a shop product in fr and ar
  - Devenir créateur in fr and ar
  - Quote form in fr and en, tracking, Contact in fr and ar
  - Legal notice, privacy, terms
  - `/fr/cookies` redirects to the localized `/fr/politique-cookies` (200).
  - `/fr/catalogue` returns the planned 301 to home.
- **Admin, signed in:** login, dashboard, products, requests, customers, inventory, finance. The panel loads, not the login form.
- **SEO files:** `sitemap.xml`, `robots.txt`.

**Image references.** Every image, video and poster URL found in those pages was requested again, including the URLs behind `next/image`. All 37 distinct files load (**0 broken**). On the Arabic shop product page, no `<img>` failed to load.

**Visual check.** The French homepage (header logo, hero, collage) and the Arabic shop product page (RTL breadcrumb, photo) look as before.

## Kept on purpose (usage could not be ruled out, or the owner decides)

These are the group B items of the audit. They are unchanged:

- **B1** — `public/catalog/products/corporate-kits.webp`, `custom-hoodies.webp`, `custom-hoodies-back.webp`, `custom-t-shirts.webp`. Old migrations still insert these paths, so they stay until the new production database has been built from the migrations.
- **B2** — `design/homepage-proposal/`: the redesign mock-up that was set aside.
- **B3** — `design/creators-photos/`: 10 MB of script sources.
- **B4** — The inline `logo-intro` script in `src/app/[lang]/layout.tsx`. With the A3 CSS gone it no longer has any visible effect, but removing it may change the CSP script hash, so it waits for a separate check.
- **B5 / B6** — The `getAdmin` / `requireOwner` auth helpers and the `categoryTag` cache helper.
- **B7** — `tshirt-template.generated.ts`, a generated file.
- **B8–B10** — Archiving old plan docs, replacing the boilerplate `README.md`, refreshing stale lines in `CLAUDE.md`.
- **B11** — Optionally merging `FooterGroup` into `PhoneFold`.

## Remaining technical debt

- **Generator scripts can bring deleted files back.** `scripts/build-catalogue-mockups.mjs` and `scripts/build-creator-photos.mjs` still write the deleted square crops and creator photos when re-run. Delete them again afterwards, or trim the scripts' lists in a later change.
- **The `logo-intro` inline script (B4) no longer does anything.**
- **Undeclared script packages.** `scripts/*.mjs` import `sharp` and `zxing-wasm` without declaring them; today they resolve only as transitive dependencies.
- **Dev warnings on admin pages (already there before the cleanup).** In development, Next.js reports "uncached data accessed outside `<Suspense>`" on several admin pages (team, sales orders, finance analytics, settings, search, notifications…). They don't fail the build, but they are worth a separate pass.
- **Dictionary keys were not audited for unused entries;** some keys are read dynamically.
- **Local, git-ignored folders.** `.next/` (1.8 GB of dev cache) and `playwright-report/` can be cleared locally at any time.
