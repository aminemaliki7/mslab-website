# MSLAB Creators — creator products & shop: proposal (Phases 2–4)

_2026-12-04 · status: **decisions D8–D14 approved by the owner on 2026-12-04** ("Approve recommendations": the recommendations in §7 are the decisions). D6 and D7 are still open. No code, migration or production change has been made for it._

Follows `docs/CREATOR_MARKETPLACE_AUDIT.md` (audit, Phase 1 as built, decisions D1–D7). It covers what the approved specification calls Phase 2 (Studio, uploads, templates, moderation), Phase 3 (storefronts, product pages, tracking links) and Phase 4 (checkout, attribution, production). Phase 5 (commission engine, wallet, payouts) and Phase 6 (analytics) are outlined only where Phase 4 must prepare for them.

---

## 0. Summary for the owner

**What the shop will be.** A separate "MSLAB Creators" area of the site (decision D1):
- each approved creator has a public page with their bio, links and products;
- each creator product has its own page: mockups, description, colours and sizes, **price set by MSLAB**, add to cart;
- the cart and checkout create a normal order in the **existing back office** (`/admin/sales`), marked as a shop order, paid **cash on delivery**;
- production staff see, for every item, the exact design, the original files and the variant to print.

**What is reused, not rebuilt:** the Studio editor, private uploads, the catalogue's Studio products and options, the order, customer and payment tables, document numbers, roles and permissions, the audit log, e-mail sending, the public tracking page.

**What I need from you before each phase.** Nothing is invented in code: prices, commissions and production specifications come from you.

| Before | You provide |
|---|---|
| Phase 2 (creator products) | D6: for each pilot product, photos per side, print area in px **and** mm, colours, sizes, minimum DPI. Answers to D8–D9 |
| Phase 3 (shop pages) | Answers to D10–D11. Nothing else: pages can be built and shown locally with demo data |
| Phase 4 (orders) | D7: selling prices and commissions per product/size, payment (COD only?), carrier, shipping fee and zones, return policy for personalised items, tax treatment of payouts. Answers to D12–D14. Settled hosting (the Vercel team is suspended until 2026-12-28) |

**Recommended order:** 2a (own artwork) → 3 (shop pages) → 4 (orders) → pilot with a few creators → 2b (MSLAB templates) → 5 (commissions, wallet, payouts). This gets a working shop sooner; templates need MSLAB to design them first.

---

## 1. Customer journey (target)

1. A visitor follows a creator's link (`mslab.ma/c/<code>`, shared on Instagram, TikTok, WhatsApp…). The server records the click and sets a first-party cookie: attribution for 30 days, last link wins.
2. They land on the creator's page or directly on a product page.
3. They choose colour, size and quantity and add to cart. They can add products from several creators.
4. **Cart** shows lines and the total **recomputed by the server**.
5. **Checkout** (no account): name, phone, city, address, optional e-mail, consent. Payment: cash on delivery. The shipping fee is shown before confirming.
6. The order is created with a number. The confirmation screen and the optional e-mail give the number; `/track` shows its status.
7. MSLAB calls to confirm (recommended, D13), produces, ships, delivers and records the cash. Only then can a commission become payable (Phase 5).

---

## 2. Phase 2 — creator products (Studio for creators, moderation)

### 2.1 Creator side
- **"Mes produits"** in the creator workspace: list by status — draft, submitted, under review, changes requested (rejected with reason), approved, published, paused.
- **New product:** pick a pilot product (T-shirt, hoodie, tote, mug… only those with a complete Studio configuration, D6), then the existing Studio editor in a creator mode:
  - **2a, own artwork:** PNG/JPG (SVG optional, see §7), text in the site fonts; move, resize, rotate; front and back where the product has them; print-area boundaries; resolution check against the real print size; colours and sizes the creator **enables** among MSLAB's options (not prices).
  - **2b, MSLAB templates (later):** MSLAB designs a template; the creator can change only the fields MSLAB marked as editable (text, colour from a palette, predefined element choices). Protected elements (branding, placement) cannot be changed.
- **Drafts** are saved on the server (design spec + private files). **Submit** freezes a **revision** that cannot change afterwards.
- **Title and description** written by the creator: French required, Arabic recommended, English optional (D14).
- Mockups are generated in the browser by the existing exporter (`studio/export-mockup.ts`), uploaded privately, and regenerated on each submission.
- **Editing a published product** creates a new draft revision; the published one stays online until the new one is approved.

### 2.2 MSLAB side (`/admin/creators/products`)
- Queue of submitted revisions, oldest first.
- **Preview identical to the public page** (same component, revision data), plus the design inspection panel already used for quotations (`studio-design-panel.tsx`): layers, placement in mm, resolution, original files (checked by their bytes, downloaded, never rendered inline).
- Actions: start review, approve and publish, request changes (reason required, shown to the creator), reject, pause, remove. Every action goes into an append-only history (`design_reviews`) and the audit log.
- On approval, the mockups are copied to the **public** catalogue bucket (`catalog/creators/…`). Originals stay private for production.
- Suspending or blocking a creator (Phase 1) hides their page and all their products at once.

### 2.3 Data (Phase 2)
| Table | Content |
|---|---|
| `creator_products` | creator, Studio product key, slug, title/description per language, status, current draft revision, published revision |
| `creator_product_revisions` | number, design spec (current `StoredDesign` format, version 2 adds template fields), private artwork and mockup paths, enabled colour/size option ids, submitted at. **Immutable once submitted** |
| `creator_product_variants` | colour × size combinations of the published revision (references `studio_options`); orders reference these |
| `design_reviews` | append-only moderation history: revision, action, reason, staff, date |
| `creator_templates` (2b) | MSLAB template: product, design spec, list of editable fields and allowed values |
| Storage | new **private** bucket `creator-files` (`<creator_id>/…`, written by the creator through single-use tickets like ADR-021, read by staff); published mockups in the public `catalog` bucket |

Permissions: new `creators.products.review` (moderation). Creator access through RLS on their own rows only; every write through `security definer` RPCs (`creator_save_draft`, `creator_submit_product`, staff `review_creator_product`).

---

## 3. Phase 3 — shop pages and tracking links

### 3.1 Pages
| Page | fr / ar | en | Indexed |
|---|---|---|---|
| Creators landing (who they are, apply) | `/fr/createurs` | `/en/creators` | yes |
| Creator page | `/fr/createurs/<creator>` | `/en/creators/<creator>` | yes |
| Product page | `/fr/boutique/<creator>/<product>` | `/en/shop/<creator>/<product>` | yes |
| Tracking link | `/c/<code>` (redirects, not localized) | | no |
| Cart, checkout (Phase 4) | `/fr/panier`, `/fr/commande` | `/en/cart`, `/en/checkout` | no |

(URL names are decision D10.) The existing `creator-apply` page stays; the landing links to it.

- **Creator page:** display name, profile image, bio, social links, published products (cards: mockup, title, price "from").
- **Product page:** mockups per side and colour, description, colour and size pickers (only enabled, active options), price for the chosen size, delivery information (from D7), product details from the catalogue (`products.specifications`), add to cart, the creator's card.
- **Positioning (D1):** prices, cart and "buy" appear **only** in this area. The B2B pages keep quote-only wording; the creators area gets its own entry (D11).
- **Performance:** pages are static shells cached with `'use cache'` + `cacheTag('creator:<id>' | 'creator-product:<id>')`, refreshed with `updateTag` on publish, pause, suspend and price change. Images through `next/image` from the catalogue bucket.
- **SEO:** localized metadata and hreflang; `Product` JSON-LD with `offers` only once a real price exists; sitemap lists published products and active creators.
- **Public data access:** creator tables stay closed to visitors. Pages read through `security definer` RPCs that return only public fields of active creators and published revisions (same pattern as the catalogue). Phase 3 adds a profile image (`creators.avatar_path`, uploaded by the creator; staff can remove it).

### 3.2 Tracking links and attribution
- `creator_links`: one default link per creator, optional links per product, unique random code, can be disabled.
- `/c/<code>`: the server records a click (`creator_link_clicks`: random id, link, creator, product, **hashed IP only**, time) and sets an `httpOnly`, `SameSite=Lax` cookie holding the click id, for the configured window (30 days default, editable by MSLAB). A new link replaces the cookie: **last click wins**.
- The cookie holds no creator id: at checkout the server looks the click up and checks it is inside the window and the creator is still active. Creators cannot claim sales by hand.
- Creators see their click counts in the workspace (Phase 3) and attributed orders (Phase 4). Click rows older than 90 days are purged (retention to confirm in the privacy policy, D4).
- The cookie is functional (needed to pay the creator), not advertising; the cookies page will describe it (to confirm with the lawyer, D4).

---

## 4. Phase 4 — cart, checkout, orders and production

### 4.1 Cart and checkout
- **Cart in the browser** (`localStorage`: variant ids and quantities, nothing else). No server state for anonymous visitors, so the shop pages stay cacheable. The cart page asks the server for current prices and availability.
- **Checkout** form: name, phone (Moroccan format), city (delivery zones, D7), address, optional e-mail, consent, honeypot + minimum fill time + per-IP-hash rate limit (same guards as the quote forms).
- The server action re-validates everything with Zod and calls one **`submit_marketplace_order`** RPC (`security definer`, submission key, idempotent through a client key), which:
  1. checks every variant is published, active, and its creator active; caps quantities;
  2. takes **prices from MSLAB's price table** (never from the browser) and the shipping fee from the zone;
  3. resolves attribution from the click id (§3.2);
  4. finds or creates the customer in `business_customers` (match on normalized phone among shop customers, D12);
  5. creates the order in `business_sales` (`channel = 'marketplace'`, next number from `document_sequences`, status *new*, payment *unpaid*, method COD), one `business_sale_items` row per variant with the creator, product revision and attribution, plus a shipping line;
  6. creates one **pending commission** row per item with the rule and amount **captured now** (rules and amounts from D7);
  7. notifies staff (in-app notification + e-mail).
- Confirmation screen with the order number; optional customer e-mail; `/track` extended to shop orders (number + phone).

### 4.2 Order statuses (existing back office)
Existing: `new → confirmed → in_production → quality_check → ready → delivered | cancelled`. Added (additive enum values): **`shipped`**, **`delivery_failed`**, **`returned`**. Payment stays `unpaid | partial | paid`; "collected" = a `business_payments` row (cash), recorded when the carrier remits it. New columns on `business_sales`: `channel`, `carrier`, `tracking_number`, `shipped_at`, `delivered_at`.

Shop orders appear in `/admin/sales/orders` with a "Boutique" badge and filter. For each item the order page shows the creator product, variant, design panel, original files and mockups: what production needs.

### 4.3 Commissions prepared for Phase 5
- `creator_commission_rules`: fixed amount per Studio product, optionally per size; `effective_from` / `effective_to`; can be paused; **never updated in place** (a change closes the old rule and opens a new one).
- `creator_commissions`: one row per order item, amount and rule captured at order time, status `pending`. Phase 5 adds the transitions (`on_hold → approved → payable → paid`, `reversed`), the append-only ledger, the wallet and payouts.
- **Who earns** on an item is decision D8.
- Creators see their orders through an RPC that returns item, variant, quantity, order status and commission status, **never** the customer's name, phone or address, nor MSLAB's costs or margins.

### 4.4 Prices
`marketplace_prices`: retail price per Studio product, optionally per size, with effective dates; history kept. Set by MSLAB in `/admin/creators/pricing`, which also shows the expected margin per product (cost from `business_products`, staff only). Creators cannot change prices or commissions.

---

## 5. Data model summary

| New (phase) | Extended (Phase 4, additive) |
|---|---|
| `creator_products`, `creator_product_revisions`, `creator_product_variants`, `design_reviews` (2) | `business_sales`: `channel`, `carrier`, `tracking_number`, `shipped_at`, `delivered_at` |
| `creator_templates` (2b) | `business_sale_items`: `creator_id`, `creator_product_variant_id`, `creator_product_revision_id`, `attribution_click_id` |
| `creator_links`, `creator_link_clicks`; `creators.avatar_path` (3) | `business_order_status`: `shipped`, `delivery_failed`, `returned` |
| `marketplace_prices`, `creator_commission_rules`, `creator_commissions` (4) | `/track`: shop orders |
| ledger, payout requests and transactions (5) | |

No catalogue, customer or order data is duplicated. Every new table: RLS on, policies reviewed against `docs/DATABASE_SCHEMA.md`, audit triggers on everything financial or moderated, writes only through `security definer` RPCs, no Supabase secret key in the app (kept from Phase 1).

---

## 6. Security

- Creators read only their own products, revisions, links, clicks and commissions; never other creators' data, customers, costs or margins.
- Designs and originals are private until approved; only approved mockups become public.
- Uploaded files are identified by their bytes (`file-sniff.ts`), size-capped, and SVG is never rendered in the admin.
- Prices, shipping, attribution and commissions are computed in the database at order time, never taken from the browser.
- Public order intake follows the existing pattern: submission key, honeypot, fill time, hashed-IP rate limit, idempotency.
- COD abuse (fake orders): rate limits, plus the recommended confirmation call before production (D13).

---

## 7. Decisions

D8–D14 and the blank-stock rule: **approved 2026-12-04 as recommended**. D6 and D7: still open (owner input).

| # | Decision | Recommendation (approved for D8–D14) |
|---|---|---|
| D6 | Studio specifications for the pilot products (already open) | Start with T-shirt, hoodie, tote, mug (the specification's examples); photos per side, print area px + mm, colours, sizes, min DPI |
| D7 | Prices, commissions, payment, carrier, shipping fee and zones, returns for personalised items, tax on payouts (already open) | COD only at launch; owner + accountant provide the figures |
| D8 | Who earns the commission on an item | **The product's creator, on every sale of their product**, whatever link the visitor used. Attribution is still stored (analytics, disputes) |
| D9 | Templates (method B) in the first release? | **After the pilot.** Own artwork first; templates need MSLAB-designed content |
| D10 | URL names | `/fr/createurs/…`, `/fr/boutique/…`, `/en/creators/…`, `/en/shop/…`; Arabic uses the French slugs like the rest of the site |
| D11 | Where the shop appears in the site navigation | A distinct "MSLAB Creators" entry in the footer and on the About page during the pilot; header entry once there are enough products. **Updated 2026-12-06 (owner):** « Créateurs » is now a B2B header menu (Devenir créateur, Boutique, Espace créateur), in the place of the removed Catalogue menu, between Production and Solutions digitales |
| D12 | Customer records | Match shop customers on normalized phone, otherwise create; shop customers marked so staff can tell them apart |
| D13 | Confirmation call before production | **Yes**: order *new* → *confirmed* only after a call (status already exists) |
| D14 | Languages of creator product texts | French required, Arabic recommended, English optional; moderation checks them |
| — | Blank stock | Deducted by staff when production starts, not at order time (made-to-order) |

---

## 8. What can start now

- **Without any decision:** Phase 3 pages, cart and checkout screens built and shown **on the local Supabase stack** with demo products and placeholder prices clearly marked as demo (never on the live site).
- **After D6** (D8, D9 approved): Phase 2a migration and screens, tested locally first like Phase 1.
- **Not before D7 and hosting:** taking real orders.

---

## 9. Phase 3 local build (2026-12-04/05)

Built and checked **on the local Supabase stack only** (nothing applied to the live project, nothing committed). Behind `NEXT_PUBLIC_CREATORS_ENABLED`; every shop page returns 404 when it is off.

**Database:** migration `20261206100000_creators_shop.sql` — creator products, frozen revisions, variants, MSLAB price table (`marketplace_prices`, per size or per product), tracking links and clicks, public read RPCs (`shop_creators`, `shop_products`, `shop_creator`, `shop_product`, `shop_slugs`, `shop_cart_quote`), `record_creator_link_click`, `creator_shop_overview`. RLS on every table, audit triggers. `tests/sql/creators_shop.sql`: 61 checks pass; `tests/sql/creators_flow.sql` still 75/75.

**Demo data:** `tests/sql/creators_shop_demo.sql` — three fictional creators, six products, **fictional prices** (local only; the script refuses to run on a database that has sales or quotation requests). Never load it into the live project. (The `NEXT_PUBLIC_SHOP_DEMO` banner was removed on 2026-12-05: the site has no demo mode.)

**Pages:** `/fr/createurs`, `/fr/createurs/<creator>`, `/fr/boutique`, `/fr/boutique/<creator>/<product>`, `/fr/panier`, `/fr/commande` (+ ar, en). Cart in the browser (variant ids and quantities only); every price comes from `shop_cart_quote`. Checkout validates the form and re-quotes the cart on the server, then answers **"orders not open yet"** — nothing is stored (Phase 4 waits for D7). `/c/<code>` records the click, sets the httpOnly `mslab_ref` cookie (30 days) and redirects. Creator workspace: "Ma boutique" (store address, share link with copy button, clicks, products and status). Footer entry "MSLAB Creators" (D11). Sitemap: creators home, shop index, creator and product pages; cart and checkout are noindex.

**Checked:** `tsc`, ESLint, 227 unit tests, production build. In the browser (fr desktop, ar 375 px): size required before adding; XL shows its own price (300 vs 280); cart 2 × 300 + 100 = 700; quantity and remove; checkout field errors then "not open"; `/c/nourdemo` → 307 + cookie; unknown code → creators page; unknown creator / product → 404; sitemap entries. Fixed on the way: the cart button scrolled out of view on phones.

**Live project, 2026-12-05 (owner: "go prod"):** both creator migrations applied to `mslab-dev` (as `creators_foundation`, `creators_shop`; no demo data). All 12 new tables have RLS and policies; the security advisor shows only the intended "callable RPC" warnings, same pattern as the existing forms. `CREATORS_ENABLED` is now on by default (off with `NEXT_PUBLIC_CREATORS_ENABLED=false`); the shop is linked from the footer only. Code pushed on `feat/foundation`; it reaches www.mslab.ma at the next deploy (Vercel blocked until 2026-12-28, or Cloud Run).

**Own header and footer, 2026-12-05 (owner request):** every MSLAB Creators page (creators, creator store, shop, product, cart, checkout, apply, status, sign-in, terms, workspace, studio) moved to the route group `src/app/[lang]/(creators)/` with its own layout: `components/creators/layout/creators-header.tsx` (MSLAB Creators lockup, Boutique / Créateurs / Devenir créateur, language, cart) and `creators-footer.tsx` (shop and creator links, all legal pages, contact from site settings, link back to the main site). URLs are unchanged. The B2B header never linked to the shop until 2026-12-06, when the owner put « Créateurs » in the header menu (see D11). SEO: keyword titles and descriptions, `CollectionPage` + `ItemList` JSON-LD on the creators and shop pages, a visible FAQ with `FAQPage` data on the apply page (removed from the shop page in the "Édition" redesign) (copy restates existing facts only), `ProfilePage`/`Person` on creator stores, the approved mockup as Product image and share image.

**"Édition" redesign, 2026-12-05 (owner-approved direction):** the section was redesigned as an editorial, product-first shop: ivory surface, serif headings, hairlines, square controls, 4:5 white product tiles; header and footer rebuilt in the same style; Boutique reduced to breadcrumb, sort, filter sheet, type tabs and grid; Devenir créateur explains the process with real photos and the commission model without figures. Details and rules: `docs/DESIGN_SYSTEM.md` §13.

**Before creators can use it on the live site (owner, Supabase dashboard / admin):**
1. Auth → e-mail template "Magic link" must contain `{{ .Token }}` (creators sign in with a 6-digit code).
2. Auth → sign-ups must be allowed for e-mail OTP (approved creators get their account on first sign-in).
3. Lawyer review of the creator terms (D4), then publish them in `/admin/creators` — until then approved creators see "terms not available yet".
4. Privacy policy: add creator applications and shop data.

**Still to do:** D7, real prices in `marketplace_prices`, Phase 4 order intake. Until then the live shop pages are empty ("the first creations are coming soon") and checkout cannot be reached with real products.

---

## 10. Phase 2 as built: creators send designs, MSLAB makes the products (2026-12-05)

**Owner decision (2026-12-05), replacing §2.1's "Studio editor in creator mode":** an approved creator uploads **only a design** (artwork file). The creator chooses which products it should go on — **T-shirt, hoodie, mug, tote bag** — and, per product, the colours they want among MSLAB's configured options. **MSLAB decides placement and sizes**, makes the photos and publishes the products. Each design gets its **own share link** (`/c/<code>`); it opens the public **design page** (`/<lang>/createurs/<creator>/<design>`, every product made from that design) once something is published, and the creator's store before that.

**Database:** migration `20261207100000_creators_designs.sql`, applied live as `creators_designs` on 2026-12-05 (owner: "Apply to live when built").
- `creator_designs` (status submitted → under_review → approved / rejected, reason shown to the creator) and `creator_design_requests` (one row per requested product: product key, requested colour ids, the product MSLAB made).
- `creator_products.design_id`, `creator_links.design_id`: one link per design, the creator's main link stays unique.
- Private bucket `creator-files` (15 MB; PNG, JPEG, WebP, SVG, PDF). A creator writes and reads only `<creator_id>/…`, at most 30 uploads a day; staff read. MSLAB's product photos go to the public `catalog` bucket under `creators/`.
- RPCs: `creator_submit_design` (file must exist and belong to the creator, 20 designs a day, colours checked against `studio_options`, unique slug, creates the link), `review_creator_design`, `publish_design_product` (frozen revision with the original file, variants = colours × sizes), `set_creator_product_status`, public `shop_design`; `shop_slugs`, `creator_shop_overview` and `record_creator_link_click` extended. RLS on both new tables (staff read, creator reads own, no direct writes); the security advisor shows only the intended "callable RPC" warnings.

**Screens:**
- Creator: "Mes designs" (`/fr/studio-createur`): send form (title, file, products, colours, description, rights statement) and the list of designs with status, products, link and clicks. The file's type is checked from its bytes on the server.
- MSLAB: `/admin/creators/designs` (permission `creators.products.review`; staff e-mail on each new design): file download and preview, accept / decline with reason, then per requested product: up to three photos (front required), titles and descriptions fr/ar/en, colours and sizes sold → publish; pause, resume or remove afterwards.

**Owner-side before it is useful:** colours and sizes for T-shirt, hoodie, mug and tote must be configured in `/admin/catalog/studio` — until then creators see "MSLAB will suggest the colours" and staff publish one variant without colour/size. Retail prices (D7) are still needed before anything can be sold.

---

## 11. House store "MSLAB Originals" and cash-on-delivery orders (2026-12-05)

**Owner decisions (2026-12-05):** sell the house designs from the owner's photo set under MSLAB's own name (never as a creator's work); only T-shirt, hoodie, mug and tote (10 photos; cap, cushion, sweatshirts and the folded-tees photo are left out); a **real checkout, cash on delivery**; prices set by Claude at the owner's request ("give each one a price"), then approved with "Apply with these prices".

**Migration** `20261208100000_shop_house_store_orders.sql`, applied live as `shop_house_store_orders`:
- `creators.is_house` (one house store; no application, no auth user — the auth link moved to the generated column `user_id`, same cascade for real creators).
- Studio options: T-shirt colours Blanc, Noir, Crème, Bleu ardoise; hoodie colours Crème, Vert sauge; sizes S–XXL for both. (Also offered to creators and in the Studio; edit in `/admin/catalog/studio`.)
- **Prices (MAD):** T-shirt 149, hoodie 299, mug 79, tote 99 (`marketplace_prices`); **delivery 35 MAD** flat (`private.app_config` `shop_delivery_fee`). To change a price, close the open row (`effective_to`) and insert a new one; no admin screen yet.
- Orders go into the existing sales: `business_sales.channel` (`staff` | `shop`), `delivery_city`, `delivery_address`, `creator_click_id`; `business_sale_items.creator_variant_id`. `submit_shop_order` (anon, submission key, idempotent on the form's submission id, 5 orders per IP hash per hour): prices from the database, one customer per phone number, number `VTE-…`, a "Livraison" line, status *new* / *unpaid*; staff get the usual "new order" notification.
- `shop_cart_quote` also returns `shipping` and `total`.
- The 10 products, published (each in the colour of its photo; T-shirts and hoodies in S–XXL). Photos: `public/shop/mslab-originals/` (copies of `src/assets/creators`).

**App:** checkout records the order and shows its number (cart emptied); cart and checkout show delivery and total; `/admin/sales/orders/<id>` shows "online shop order", the phone and the delivery address. `productPhoto` no longer lends these photos to other products.

**Checked:** an order run inside a rolled-back transaction on the live database (2 × T-shirt M + mug = 377 + 35 = 412 MAD, VTE number, 4 staff notifications, same submission id → same order, invalid input rejected); nothing was left behind.

**Before shipping the first order (owner):**
1. **Print files:** the designs exist only as photos (originals about 300 px, enlarged). Production needs print-ready artwork for each design.
2. Blank stock in the colours and sizes listed above.
3. Privacy policy: shop orders (name, phone, address) — see §9.
4. Not built: order tracking for shop customers, confirmation e-mail, creator commissions (no creator products yet).

---

## 12. Print files on every shop order (2026-12-05)

**Owner request:** "the admin should receive the exact design to print".

**Migration** `20261209100000_order_print_files.sql`, applied live as `order_print_files` (owner: "Yes, apply it"):
- Storage (private bucket `creator-files`): staff with `creators.products.review` upload print files under `<creator_id>/print/` and remove the ones no design uses; staff with `business.read` read the files a design uses (signed links only).
- `set_product_print_file` (staff): records the file a product prints. A creator product's design gets the new file (the creator's original stays in the bucket; only a replaced staff upload is deleted). A house product without a design gets an approved design row, linked to the product.
- `sale_print_files` (staff, `business.read`): for each shop line of an order, the product, creator, colour (name + hex), size, quantity, mockups and the design file.

**App:** `/admin/sales/orders/<id>` shows a **"Fichiers à imprimer"** section on shop orders: one block per line with the photo, colour swatch, size, quantity and a **download button** (30-minute signed link; file named `<order number>-<line>-<product>.<ext>`), the file's pixel size and a warning under 2000 px on the longest side. Staff who manage designs attach or replace the file there (PNG, JPEG, WebP, SVG or PDF, 15 MB max; the change applies to every order of that product). Each new shop order also sends an internal e-mail (when e-mail is configured) listing what to make and linking to the order.

**House designs:** the 10 MSLAB Originals designs exist only inside the photos. Print files were extracted from the photos and enlarged with Real-ESRGAN (680–2660 px, background in the fabric colour, not transparent). They are usable for small prints only; replace each with real print-ready artwork when it exists.

**The design alone beside every product** (owner, same day: "for each product the design alone should be aside too", in the admin and on the shop):
- **Admin:** `/admin/creators/products` (tab "Produits boutique", `creators.products.review`) lists every published or paused product: its photo, the design alone beside it (the print file, on a checkerboard), download, pixel size and low-resolution warning, add/replace.
- **Shop:** the product page shows "Le design" beside the product photo when the published revision has a mockup with `view: "design"`: a public web preview, never the print file. Staff add it with the new "Le design seul" photo in the publish form (`/admin/creators/designs/<id>`). The 10 house products got theirs (`public/shop/mslab-originals/<slug>-design.webp`, max 900 px).
- The wave design's extract had the model's hair at its edge: trimmed and painted out in both files.
