# MSLAB marketing website — audit and redesign proposal (ADR-032, draft)

_2026-12-06 · Phases 1–3 of the owner's brief "Brand positioning and website redesign". Status:
**proposal, nothing implemented.** No route, component, dictionary or database change was made to
write it. Homepage mock-up: `design/homepage-proposal/index.html` (static, French, real assets)._

> **Set aside (owner, 2026-12-06).** The owner chose to keep the existing marketing pages and their
> images (« all the images already used are the right ones ») and only add small touches that say
> plainly what MSLAB does. The redesign below (IA, Figma file, signature-ink and image decisions of
> §2.7c) is **not** to be implemented; it stays here as a record. First touch shipped: a three-line
> « Ce que nous faisons » list in the homepage hero (make / supply / build), linking to each
> division — `src/app/[lang]/(site)/page.tsx` → `OfferList`, strings `cx.hero.offer` (fr/ar/en).

Sources: the repository (`feat/foundation` at `65e2127`), `docs/POSITIONING.md`,
`docs/ART_DIRECTION.md`, `docs/DESIGN_SYSTEM.md`, `docs/ROUTING_STRATEGY.md`,
`docs/MSLAB_STRATEGIC_ARCHITECTURE.md` (ADR-031), and www.mslab.ma (fr/ar/en, read-only).

---

## Part 1 — Audit

### 1.1 What the public site is today

**Routes** (`src/app/[lang]/…`, localized by `src/i18n/routes.ts`; fr / ar / en, Arabic uses the
French Latin segments):

| Area | Pages (French URL) | Source of content |
|---|---|---|
| Home | `/fr` | dictionaries + `site_settings` + services/catalogue from DB |
| Services | `/fr/services`, `/fr/services/<slug>` — incl. `impression-a-la-demande` (titled « Production sur mesure ») and `solutions-digitales` | `services` table + dictionaries |
| Catalogue | `/fr/catalogue`, `/fr/catalogue/<category>`, `/fr/produits/<slug>` | `products`/`categories` |
| Conversion | `/fr/devis` (`?type=production` / `?type=digital` / `?product=`), `/fr/contact`, `/fr/suivi-commande` | forms → RPCs |
| Company | `/fr/a-propos`, 8 legal pages | `site_settings`, `content/legal` |
| Studio | `/fr/studio` | **off** (`STUDIO_ENABLED = false` since 2026-11-24) |
| MSLAB Creators ("Édition" layout) | `/fr/createurs`, `/fr/createurs/<creator>[/<design>]`, `/fr/boutique[/<creator>/<product>]`, `/fr/panier`, `/fr/commande`, `/fr/devenir-createur`, `/fr/suivi-candidature`, `/fr/connexion-createur`, `/fr/espace-createur`, `/fr/studio-createur`, `/fr/conditions-createurs` | creators tables; `CREATORS_ENABLED` on |
| Other | `/c/<code>` (creator share link → cookie → redirect), `sitemap.ts`, `robots.ts` | |

**Navigation.** Header (`components/layout/navigation.ts`): *Production* (mega-menu: production
page, six catalogue categories, 3D printing → `/fr#impression-3d`) · *Catalogue* (office/school
supplies, books, customizable) · *Solutions digitales* (5 anchors) · *À propos* · *Contact* ·
FR/ع/EN · « Demander un devis ». **Creators is absent from the header**: it is reached only from a
footer band (decision D11). The Creators section has its own header and footer with a link back.

**Languages.** fr / ar / en dictionaries have identical key sets (1 164 keys each, checked).
`<html lang dir>` is set per locale; logical CSS utilities are the rule. Arabic serif headings
(Noto Naskh) exist only in the Creators section.

**Design system — two systems live side by side:**

| | Main site "Atelier" (2026-11-19) | Creators "Édition" (2026-12-05) |
|---|---|---|
| Page background | white; ivory `#F7F6F2` only on bands/boxes | ivory everywhere |
| Headings | Anton capitals (hero/titles), Jost light | Instrument Serif / Noto Naskh |
| Shape | pills, 12 px fields, 20 px cards | square (radius 0) |
| Colour | teal `#0B6E8A` actions, navy `#193642` bands, CMYK control strip, teal closing band | teal for the one main action, crimson `#9C0D29` as tiny marker |
| Hero | Anton tagline + product collage | bright 3×3 colour-tile mosaic (owner exception) |

**SEO** (live, read-only): every checked page has a title, description, canonical, reciprocal
hreflang (`fr-MA, ar-MA, en, x-default`) and an OG image. JSON-LD: Organization + WebSite (home),
Service + BreadcrumbList (service pages), CollectionPage (Creators, shop), FAQPage (become a
creator). Weak spots:
- Production page description is the tagline (« Votre idée. Votre design. Notre production. »);
  the Digital page description is one generic sentence. Neither says what the page offers.
- `/ar/CREATORS` (the URL in the brief) answers **200** with canonical `/ar/createurs` instead of a
  308. Harmless for ranking thanks to the canonical, but it creates a duplicate.
- No page targets "impression sur textile", "t-shirts personnalisés", "uniformes", "packaging
  personnalisé" or "impression à la demande" as a landing topic; they are catalogue categories.

**Conversion paths today**

| Goal | Path |
|---|---|
| B2B quote | header CTA, hero, closing band → `/fr/devis#formulaire`; production page form `#demande` |
| Web project | Digital page → `/fr/devis?type=digital` |
| Order tracking | hero secondary button, footer → `/fr/suivi-commande` |
| Buy a creator product | footer only → `/fr/createurs` → `/fr/boutique` → cart → COD checkout |
| Become a creator | footer only → `/fr/devenir-createur` |
| WhatsApp | floating button + closing band (verified number in settings) |

### 1.2 Photography inventory — what is honest to show

| Set | Files | What it really is | Use |
|---|---|---|---|
| Catalogue mockups | `public/catalog/products/*`, `public/catalog/mockups/**` | product mockups carrying the MSLAB logo | ✅ product families — honest as "product examples" |
| MSLAB Originals | `public/shop/mslab-originals/*` | house-store designs + their mockups | ✅ Creators/shop section |
| Creators set | `src/assets/creators/*` (15) | **AI-generated**, owner-approved, ~300 px originals upscaled 4×, faces cropped | ⚠ acceptable inside Creators; visibly soft/artefacted at large sizes |
| Production "photos" | `heat-press-garment.jpg`, `event-tote-bags.jpg`, `mug-press.jpg`, `printed-sweatshirts.jpg`… | owner-supplied stock/mockups **with the MSLAB logo pasted on** (`scripts/brand-mockups.mjs`) | ⚠ must not be presented as MSLAB's workshop or a client job |
| Illustration | `heat-press-illustration.jpg` (red) | owner illustration | ✅ |
| 3D printing film | `public/media/3d-printing/*` | **the owner's own printer timelapse** | ✅ the only genuine footage of MSLAB equipment |
| Division cards | `division-digital.jpg` (Unsplash laptop), `division-catalogue.jpg` (rights TODO) | stock | ❌ replace |

**Conclusion: the site has no authentic photograph of MSLAB's production.** The brief's central
request — "a real production business, not a reseller" — cannot be met with the current images.
Presenting the branded heat-press stock photo as "our workshop" would be the invented-facility
claim the brief forbids. A one-day photo shoot (§2.6) is the single highest-value action of this
project; the layout below is designed so each photo slot can be filled as pictures arrive.

### 1.3 Problems, by impact

1. **Creators is invisible.** The business that ADR-031 calls primary is a footer link. A first-time
   visitor cannot learn that MSLAB has a marketplace, nor how it works.
2. **The homepage explains structure, not the company.** H1 is the slogan; the lead lists
   "impression et solutions digitales"; the first section is "Trois activités" where the three are
   *Production / Catalogue & fournitures / Solutions digitales* — the Catalogue division does not
   match the owner's new three activities, and Creators is not one of them.
3. **Repetition.** Production appears three times (divisions card, "Ce que nous imprimons", "Ce que
   MSLAB simplifie") with near-identical lists; the six-step journey is generic to every division.
4. **3D printing** has a full homepage section and a menu entry, while `POSITIONING.md` still says
   "Not offered: 3D printing". The owner's own timelapse suggests it *is* offered — the docs and the
   site disagree.
5. **Two visual languages.** Atelier (white, Anton caps, pills, CMYK strip) and Édition (ivory,
   serif, square) make the Creators area feel like a different company.
6. **No proof of capability.** No real photos, no methods named, no client references (the logo
   strip was removed by the owner on 2026-11-22), no example projects.
7. **Digital Solutions** reads like a separate agency (stock laptop photo, generic headline) instead
   of "the team that built MSLAB's own shop and ERP also builds yours" — which is true and verifiable.

---

## Part 2 — Proposal

### 2.1 Positioning sentence

> **MSLAB imprime et fabrique des produits personnalisés au Maroc — pour les entreprises, les
> institutions et les créateurs. Nous développons aussi des outils numériques sur mesure.**

The slogan « Votre idée. Votre design. Notre production. » stays as the brand signature (closing
band, social, packaging), no longer as the H1: the H1 must say what MSLAB does.

### 2.2 Three activities (replaces the current three divisions)

| # | Activity | Who | How they buy | Destination |
|---|---|---|---|---|
| 1 | **Impression & production** — textile & uniforms, merch, business printing & stationery, packaging, books, (3D) | businesses, institutions, groups, brands | quote, in quantity | `/fr/production` (+ `/fr/entreprises`) |
| 2 | **MSLAB Creators** — marketplace & print-on-demand | creators (supply) and their customers (demand) | unit price, COD | `/fr/createurs`, `/fr/boutique`, `/fr/devenir-createur` |
| 3 | **Solutions digitales** — websites, e-commerce, CRM/ERP, dashboards, automation | businesses | quote | `/fr/services/solutions-digitales` |

Office/school supplies and books remain in the **catalogue**, reached from *Impression & production*
and the footer, not as a fourth headline activity.

### 2.3 Information architecture

```
Header:  Impression & production ▾ · Créateurs ▾ · Solutions digitales · À propos      [FR ع EN]  Suivi · [Demander un devis]
Footer:  4 columns — Impression & production · MSLAB Creators · Solutions digitales · Entreprise (à propos, contact, devis, suivi) + legal row

/fr                                   Home (new structure §2.4)
/fr/production                  NEW   Print & production capabilities (landing)
/fr/entreprises                 NEW   Business & institutional printing (landing, B2B quote)
/fr/catalogue/…                       unchanged (product families, supplies)
/fr/createurs                         unchanged — becomes a header destination
/fr/createurs/comment-ca-marche  ?    optional: POD model explained for buyers + creators (or a section of /devenir-createur)
/fr/boutique, /fr/devenir-createur    unchanged
/fr/services/solutions-digitales      unchanged URL, page reworked
/fr/services                          kept as the index of all services (SEO, links)
/fr/a-propos, /fr/contact, /fr/devis, /fr/suivi-commande   unchanged
```

**Menus.** *Impression & production*: overview (`/production`), Pour les entreprises
(`/entreprises`), the six catalogue families, 3D (if confirmed), « Tout le catalogue ».
*Créateurs*: Découvrir les créateurs, Boutique, Devenir créateur, Espace créateur (sign-in).
This implements ADR-031's "two equal entries" and **supersedes D11 (footer-only)**.

**URL changes and redirects** (route map + proxy, no DB change):

| Old | New | Status |
|---|---|---|
| `/{fr,ar}/services/impression-a-la-demande`, `/en/services/<en slug>` | `/{locale}/production` | 308 (keep the service row for the Services index, linking to the new page) |
| `/fr#impression-3d` | `/fr/production#impression-3d` | anchor link update only |
| `/ar/CREATORS` and other case variants of section segments | lowercase canonical | 308 (proxy: lowercase the first localized segment) |
| new route keys | `production` (fr/ar/en: `production`), `business` (fr/ar: `entreprises`, en: `business`) | added to `routes.ts`, sitemap, hreflang |

### 2.4 Homepage structure

Each section answers one question from the brief, in order. One H1. Database-driven parts hide when
empty, as today.

| # | Section | Answers | Content | CTA |
|---|---|---|---|---|
| 1 | **Hero** | What MSLAB does | H1 = positioning sentence (moderate size, not a poster); one line naming the three audiences; one large production photograph + two small product photos | Demander un devis · Visiter la boutique créateurs · (utility) Suivre une commande |
| 2 | **Trois façons de travailler avec MSLAB** | The activities, at a glance | index of three rows (hairlines, not cards): photo, name, one sentence, "pour qui", link | one link per row |
| 3 | **Ce que nous fabriquons** | Production capabilities | product-family grid with real product images (textile, uniformes, tote bags & accessoires, objets, imprimés & papeterie, packaging); a short "Dans notre atelier" strip listing **only owner-confirmed methods** (`TODO(content)`; hidden until supplied) | Voir les capacités → `/production` |
| 4 | **MSLAB Creators** | The marketplace & POD model | three-column explainer *Vous créez → MSLAB fabrique → Vous touchez votre part* (fabrication, contrôle qualité, emballage, livraison named explicitly); 4 newest shop products from DB | Devenir créateur · Visiter la boutique |
| 5 | **Pour les entreprises et institutions** | Business printing | what they order (uniformes, papeterie, kits, packaging, imprimés d'événement); how (devis, BAT, production, livraison, commandes récurrentes); client references **only if the owner re-authorises them** | Demander un devis entreprise |
| 6 | **Solutions digitales** | Digital, without looking like an agency | quiet band: "Les outils que nous construisons pour nous, nous les construisons pour vous" — the shop, the creator workspace and the internal ERP are MSLAB's own work (verifiable); list of deliverables | Parler de votre projet → `/devis?type=digital` |
| 7 | **Comment travailler avec nous** | How to start | three short paths side by side (Entreprise / Créateur / Projet digital), 3–4 steps each — replaces the six generic steps | one CTA per path |
| 8 | Qui sommes-nous (owner text) · FAQ · closing band with the signature slogan | Trust, objections | existing data | Devis · Contact · WhatsApp |

Removed from the homepage: the 3D section (moves to `/production#impression-3d`, film kept),
"Ce que MSLAB simplifie" (merged into §5), the separate catalogue division card.

### 2.5 Visual direction — one system for the whole site

Converge on the **Édition** language the owner approved on 2026-12-05, adapted for the company site,
so the main site and Creators feel like one house:

- **Colour.** Page background ivory `#F7F6F2` (brief); white only for product tiles and forms.
  Text navy `#193642`. Teal `#0B6E8A` = the one primary action per block, links, focus. Red
  `#9C0D29` = small markers only (current-page dot, a single rule under the Creators heading,
  counts) — never a fill or a button. ~~The CMYK control strip is retired from the marketing
  pages~~ — **reversed 2026-12-06, see §2.7c: the process inks (cyan, yellow, black — no magenta) are the brand signature.**
- **Type.** Headings Instrument Serif (Latin) / Noto Naskh Arabic (Arabic) — already loaded for
  Creators; h1 ≤ 3.5 rem, h2 ≤ 2.25 rem. Body and UI Jost 15–16 px. Anton only inside the logo.
  No uppercase eyebrows, no capitals headlines.
- **Shape and structure.** Square corners for images and blocks; hairline rules (`ink/15`) for
  structure; buttons rectangular (as `editionButtonClass`). No shadows, gradients, glass, blobs.
- **Photography first.** Large, calm, natural light; people shown wearing products (cropped or
  full, owner's choice); hands at work; finished products on neutral surfaces. Captions state
  what is shown, plainly.
- **Motion.** None on scroll for new sections; hover = underline/colour; the existing catalogue
  card motion and the Creators hero stay as they are.
- **RTL.** Logical properties only; image/text columns swap automatically; arrows mirrored;
  numerals and Latin brand names wrapped in `<bdi>`.

### 2.6 Photography brief (needed before Phase 4 ships)

Shot list for one production day (phone with good light is enough; no models needed if staff or
creators agree to appear):

| # | Shot | For |
|---|---|---|
| 1 | Wide view of the real workspace with machines running | Hero, About |
| 2 | Hands placing a transfer / closing the press on a T-shirt | Hero, `/production` |
| 3 | Close-up of each machine MSLAB really has (one per method) | `/production` methods |
| 4 | Stack of finished printed T-shirts / hoodies, folded | Production, Creators |
| 5 | A woman and a man wearing printed T-shirt / hoodie (chest-down acceptable) | Creators, hero alt |
| 6 | Tote bags and accessories, flat lay on the workbench | Product families |
| 7 | Business cards, letterhead, brochures freshly printed | `/entreprises` |
| 8 | Packed creator order: product, packaging, label | Creators "MSLAB fabrique et livre" |
| 9 | Quality check: a person inspecting a print | Production, Creators |
| 10 | A team uniform order folded by size | `/entreprises` |

Until a slot has a real photo, it shows the honest product mockup (never the branded stock
heat-press scene) — the mock-up marks those slots « Photo à réaliser ».

### 2.7 Decisions needed from the owner

| # | Question | Why it blocks |
|---|---|---|
| R1 | Confirm Creators gets a **header entry** now (supersedes D11) | IA §2.3 |
| R2 | Is **print-on-demand for individuals (single items) only through Creators**, or does MSLAB also take single custom items directly? | The bulk-only rule (`POSITIONING.md` §1) vs. "print-on-demand" in activity 1 |
| R3 | Which **printing methods and machines** does MSLAB really operate (DTF, sublimation, heat press, embroidery, offset/digital paper printing, laser, 3D…)? | "Ce que nous fabriquons" and `/production` cannot name any until confirmed |
| R4 | Is **3D printing** an active service? | Site and `POSITIONING.md` disagree |
| R5 | May the 9 **institutional client logos** come back (removed 2026-11-22)? | Strongest trust proof for §5 |
| R6 | Approve **ivory background + serif headings** for the whole site | Visual change on every page |
| R7 | Photo shoot (§2.6): when, and may staff/creators appear? | Hero quality |

### 2.7b Owner answers (2026-12-06) — binding for the design and the build

| # | Decision |
|---|---|
| R1 | **Yes.** "Créateurs" is a main-navigation entry, easy to discover. D11 (footer-only) is superseded. |
| R2 | **Two separate workflows, never mixed.** Direct MSLAB production = quotation-based **bulk** orders only; one-off custom production is **not** advertised. Individual purchases exist **only** in the Creators Marketplace (published creator designs; MSLAB produces and fulfils). |
| R3 | Machines and methods **not confirmed**. « Dans notre atelier » stays **hidden** (not even a placeholder on the public page). No equipment, technology or capability is named. |
| R4 | 3D printing is **not presented** as an available service: out of the homepage, menu and service lists until its status is confirmed. |
| R5 | **No client logos** in this redesign. No partnership or endorsement is implied anywhere. |
| R6 | **Ivory `#F7F6F2` background approved.** Teal `#0B6E8A`; red restrained accent only. Serif **only for selected large editorial headings**; clean sans (Jost) for body, navigation, forms and UI. Coherent site, not a magazine template. |
| R7 | No shoot date. Design proceeds with **clearly identified temporary placeholders** + photography direction. Staff and creators may appear later with explicit consent. Generated images are never presented as photographs of the workshop or staff. |

**Reference design (2026-12-06):** Figma file « MSLAB — Site vitrine (refonte 2026) »
(`https://www.figma.com/design/SqP5AB5OChlMFb6D8ZGw6I`), page *Accueil*: desktop FR 1440, mobile FR
390, mobile AR RTL 390 (excerpt), and a notes panel; page *Fondations*: colour variables, text
styles, components (Bouton, Statut image, Emplacement photo à réaliser, Lien texte, Tuile produit,
Logo) and the image library. It supersedes the static HTML mock-up in `design/homepage-proposal/`,
which predates R1–R7 (it still shows the 3D/methods box, the client-logo note and a heat-press
brief).

Design consequence: **every image in the design will be replaced by real MSLAB photography**
(owner, 2026-12-06). Each image slot in the Figma file carries a status label — **MAQUETTE**
(neutral white-background product mockup, shows the product family only, no style value),
**STYLE DE RÉFÉRENCE** (generated image the owner chose as the photo direction: real photos must
reproduce this style; never published as a photo of the workshop or staff), or **PHOTO À RÉALISER**
(empty slot with its shot brief).

**Photography style (owner choice, 2026-12-06)** — the reference set is the MSLAB Originals /
Creators images (`public/shop/mslab-originals/`, `src/assets/creators/`). Real photos follow it:
- soft natural daylight; no flash, no hard shadows;
- warm neutral backgrounds (off-white, beige, light wall), very few props;
- worn products cropped on the torso; faces not required;
- the printed design is the subject: centred, sharp, readable;
- muted natural palette: sage, sand, terracotta, navy, ecru;
- products alone: folded stacks or flat lays on a neutral surface; mug and tote on a plain ground;
- matte rendering, true-to-product colour, no saturated filter;
- real MSLAB products and real people (written consent).
The §2.6 shot list is shot in this style. Operational claims shown are limited to
facts already true on the live site (quotes, order tracking, Creators shop with cash on delivery,
MSLAB produces/packs/delivers creator orders).

### 2.7c Signature colours and image source (owner, 2026-12-06)

After the first Figma version the owner found it too dry (« add some spices ») and made the
process inks of the control strip **the brand signature** (« keep those 4 colors, it is our
signature »), then excluded pink (« no pink »). The signature is therefore **three inks** — the
magenta bar is removed from the strip and magenta is not used anywhere:

| Ink | Hex | Tint (backgrounds) | Use |
|---|---|---|---|
| Cyan (MSLAB teal) | `#0B6E8A` | `#D3E6EC` | primary action, links, focus, italic heading accents |
| Yellow | `#F2C14E` | `#FBEAC0` | ink bars, Creators section band (tint), accents on the navy band |
| Black (navy ink) | `#0E1A2B` | `#D8DCE1` | text, ink bars, « Fabriqué au Maroc » stamp |

Rules that keep the "spice" inside the brand constraints:
- the **control strip** (three 40 × 8 bars: cyan, yellow, black) is a signature element: under the
  hero headline, in the closing block and in the footer — never as decoration elsewhere;
- **6 px ink bars** on top of the three activity columns and the three "comment commencer" paths
  (cyan / yellow / black), never more than one bar per block;
- **tints** only as flat backgrounds behind product images and in one section band (Creators,
  yellow tint); no gradients, blobs or ink mixes;
- **one italic serif word** per editorial heading may take an ink colour (e.g. « en série »);
- buttons stay teal / outline; yellow is never a button fill, and yellow text is used only on the
  navy band (contrast);
- no pink / magenta; the old red `#9C0D29` marker becomes cyan.

**Image source (owner, 2026-12-06): « use only the images in the upscaled folder ».** The only
images allowed in the design are the 15 files in `design/creators-photos/upscaled/` (worn tees,
hoodies and sweats, folded apparel, cap, cushion, mug, tote — all labelled STYLE DE RÉFÉRENCE). The
earlier white-background mock-ups (business cards, letterhead, brochures, mailer box, paper bag,
plain tees/hoodies/mug) are removed. The folder contains nothing for **printed matter / stationery**
or **packaging**, so those slots show « PHOTO À RÉALISER » until real photos exist.

Figma: variables `color/ink/{cyan,yellow,black}` and `color/tint/*`, component « Bande de contrôle
CMJN », image set « Images — dossier upscaled » on page *Fondations*. The v2 frames apply all of
this: « Accueil — Desktop FR (1440) · v2 », « Accueil — Mobile FR (390) · v2 » and « Accueil —
Mobile AR, RTL (390) · extrait · v2 ». The v1 frames stay for comparison (same images, v1 colours).

Ribbon separators are small yellow diamonds (shapes, not the ✳ character, which renders as a
coloured emoji on many systems). In Arabic, accents are colour only (no italic Arabic), the ribbon
reads right to left, and the « Fabriqué au Maroc » stamp is left out until an Arabic version is
written; the Arabic ribbon words need native review like the rest of the Arabic copy.

### 2.8 Implementation plan (after approval)

**Phase 4 — Homepage** (no DB change, no new dependency):
`src/app/[lang]/(site)/page.tsx` (new section order), new `components/home/{activities-index,
product-families, creators-explainer, business-band, digital-band, work-paths}.tsx`, retire
`divisions.tsx`/`print-3d.tsx` from the homepage, header menu in `navigation.ts`, dictionary keys
`home.*` in fr/ar/en, token changes in `globals.css` (page background, heading font on `(site)`),
`docs/POSITIONING.md` + `DESIGN_SYSTEM.md` updated in the same change. Verified at 360/768/1280 px in
fr and ar, axe check, Lighthouse on the built site.

**Phase 5 — Landing pages:** `/production`, `/entreprises` (new route keys + redirects + sitemap),
Digital page rework, About; Creators explainer if R2 is answered; responsive and RTL pass.
Forms, quotation, tracking, shop and Creators flows are not modified — only linked differently.
