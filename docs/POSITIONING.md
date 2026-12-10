# MSLAB — Positioning & website direction

_Decided 2026-11-19 with the owner; revised 2026-11-21 (printing-first, six core services); revised 2026-12-10 to **two doors** (owner decision, supersedes the footer-only Creators rule and the three-division header). Source of truth for copy, page priorities, navigation and CTAs._

## 1. Positioning statement — two doors

MSLAB is a **Moroccan printing, reprographics and custom-production company**. The website has
**two doors**, and every page, CTA and piece of copy belongs to one of them:

| | **Door 1 — Impression & production sur mesure** | **Door 2 — MSLAB Creators** |
|---|---|---|
| Who | Businesses, institutions, individuals (in quantity) | Designs by Moroccan creators, bought by anyone |
| What | Custom printing, apparel and personalized products, merchandise, stationery and office supplies, books and brochures, packaging, digital solutions | Creators' designs printed on MSLAB products and sold unit by unit |
| How it sells | **Quotation only** — every order is quoted per project; no cart, no unit prices | **Online shop** — prices set by MSLAB, order without account, cash on delivery |
| Entry CTA | « Demander un devis de production » → quote form | « Devenir créateur » → creator application; « Boutique » → shop |
| Main nav | « Production » (with its menu) | « Creators » |

- **Brand promise (both doors):** Votre idée. Votre design. Notre production. / Your idea. Your design. Our production.
- **Supporting line:** Impression & production sur mesure · MSLAB Creators. / Custom printing & production · MSLAB Creators.
- **Door 1 rule:** bulk orders only, quoted per project. MSLAB does not sell single customized items to
  businesses or institutions through quotation.
- **Door 2 rule:** unit sales are allowed only in MSLAB Creators. Prices appear only once MSLAB sets them
  (`marketplace_prices`, decision D7). The shop follows the creators' own rules (`docs/CREATOR_MARKETPLACE_AUDIT.md`).
- **Digital Solutions** is a service of door 1 (same team, same contact), not a third door. It keeps its own landing
  page (`/fr/services/solutions-digitales`, `/en/services/digital-solutions`) and its own band on the homepage.

Strategic context: `docs/MSLAB_STRATEGIC_ARCHITECTURE.md` (ADR-031) makes the creator/POD direction the primary
growth path; B2B printing stays an important channel. The two doors are how both are shown equally.

## 2. Offers behind door 1 (owner-confirmed; `src/config/production-lines.ts`)

1. Printing & reprographics.
2. Custom apparel & personalized products (including collections under the customer's brand).
3. Corporate & promotional merchandise.
4. Business stationery & office supplies (and school supplies).
5. Books, brochures, flyers & printed materials.
6. Custom packaging & bulk production.

The same six lines appear, in this order, in the Production menu, the Services page, the production page, About
and the footer, in French, Arabic and English. Supplies (items 4–5) are part of door 1, not a separate activity.

**Digital Solutions (service of door 1, owner request 2026-11-21).** Corporate websites, e-commerce websites,
custom web applications, business management platforms, UI/UX design, website maintenance and support. Quote-based.
No portfolio, clients, prices or delivery times until MSLAB provides real ones.

**3D printing (owner, 2026-11-25): offered.** Shown in the Production menu and on the homepage, quote-based.

Not offered: signage (owner, 2026-11-19).

Not known, never invented: minimum order quantities, prices, lead times, capacity, equipment, certifications.
MOQ is an optional per-product field (`products.min_order_quantity`), shown only when set.

## 3. Customer profiles

| Door | Who | Typical need | Entry CTA → destination |
|---|---|---|---|
| **1 — Production** | Businesses, institutions, schools, hotels, agencies, associations, and individuals ordering in quantity | Printed matter, uniforms, merchandise, stationery, packaging, recurring orders | « Demander un devis de production » → quote form |
| **2 — Creators** | Creators and artists (designers) who publish; anyone who buys a creator's design | Approve a design, publish it on MSLAB products; buy one piece | « Devenir créateur » → `/creator-apply`; « Boutique » → shop |

Individuals who want a single product of their own do it through door 2 when a creator offers that design;
otherwise they request a quantity through door 1.

## 4. Problems solved

1. One production partner for several product types instead of coordinating many suppliers.
2. The same identity applied consistently across textile, objects, print and packaging.
3. From an idea and specifications to finished products: quote, validation, production, tracking.
4. Creators can sell their designs without making, stocking or delivering them.

## 5. Homepage narrative (five-second test)

1. Hero — brand promise + lead naming both doors + the two paths: « Production » (quote) and « MSLAB Creators »
   (become a creator), + tracking link.
2. How your project comes to life — animated six-stage journey (quote request → review & quotation → approval →
   production → packaging → delivery).
3. What we print and produce — the six offers of door 1, then 3D printing, then Digital Solutions as a service band.
4. MSLAB Creators — door 2 band (how creators work with MSLAB; shop link).
5. FAQ, About, client logos, closing band with the two actions.

## 6. Navigation

Header: **Production** (menu: six offers, 3D printing, Digital Solutions, « Essayer le studio » only when the studio
is on) · **Creators** (menu: apply, shop, sign-in) · About · Contact. Footer lists both doors.
A creators entry is hidden while `CREATORS_ENABLED` is off; the Production entry never is.

## 7. Changes by page

| Page | Change |
|---|---|
| Home | Two-door narrative above. Live proof asks for a *brand* name, not a personal name. |
| Services | Door 1 first (the six offers), then 3D printing, then Digital Solutions. Creators are linked, not listed as a service. |
| Production page (`impression-a-la-demande` slug kept for URL stability) | « Production sur mesure »; quote-only notice for door 1; FAQ on quantities and MOQ; no "gift" wording. |
| Catalogue / product | MOQ shown when set; quote CTAs for door 1 products. Creators' products link to the shop (door 2). |
| About | « La porte Production, en trois offres » (door 1 offers), then the Creators door. |
| Forms | Quantity never defaults to 1; quick picks start at volume; project type options for corporate / collection / private label. |
| Footer, meta, JSON-LD descriptions | Both doors named, production first, in fr/ar/en. |

## 8. Copy rules

Professional, concrete, short. No "bring your ideas to life", "unlimited possibilities", "one-stop",
superlatives or invented figures. Door 1 language: « en quantité, sur devis ». Door 2 language: « designs de
créateurs marocains », « vendu à l'unité », « fabriqué et livré par MSLAB ». Never say "bulk only" about the
whole site: it describes door 1 only.
Prefer: Demander un devis de production · Démarrer un projet de production · Devenir créateur · Voir la boutique ·
Voir nos services · Discuter de votre projet.
