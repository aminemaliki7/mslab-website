# MSLAB — Business model, architecture assessment and roadmap (ADR-031, draft)

_2026-12-06 · status: **strategic architecture and general roadmap validated by the owner on
2026-12-06, subject to the clarifications in §§1.3, 4.2, 5.3, 6, 8–10.** Phase 0 is **not**
authorized yet: S5 was answered on 2026-12-06 (§4.4); it now waits for the owner's review of
`docs/PRODUCTION_DATA_PLAN.md`.
No database or production change without that plan being shown and approved first.
No code, migration or production change was made to write it. Sources: the repository (`feat/foundation` at `65e2127`), every doc in `docs/`,
the live database `mslab-dev` (read-only queries), and www.mslab.ma (`/ar/createurs`,
`/fr/devenir-createur`)._

Read with `docs/CREATOR_MARKETPLACE_AUDIT.md`, `docs/CREATOR_SHOP_PROPOSAL.md`,
`docs/BUSINESS_MANAGEMENT.md`, `docs/ERP_ARCHITECTURE.md`, `docs/ZERO_COST_HOSTING.md`.

---

## 1. The MSLAB business model, as I understand it

### 1.1 One company, one production floor, three axes

MSLAB's real asset is its **production capacity**: printing equipment, blanks, know-how, quality
control, packaging and delivery. The three axes are three ways of selling either that capacity or
the team's software skills.

| Axis | What MSLAB sells | Who pays | How money comes in | Role |
|---|---|---|---|---|
| **1. POD and creator marketplace** | Finished products made on demand from creators' designs | The end customer, unit by unit | Retail price minus production cost, delivery cost and the creator's share | **Primary business, strategic foundation** |
| (1b. B2B printing on quote) | Print runs and custom production in quantity | Companies, institutions, individuals | Quote per project | Same workshop, second demand channel. It funds the workshop today |
| **2. CRM / business-management SaaS** | The back office MSLAB built for itself | Other companies, by subscription | Recurring revenue | Possible independent product, not validated yet |
| **3. Custom digital solutions** | Websites, e-commerce, ERP/CRM, automation built per client | Client companies | Per project, plus maintenance | Service activity |

**The point that reconciles everything.** POD and B2B printing are not two businesses. They are
**two order channels into the same production floor**. The technology should treat them that way:
one order system, one production queue, one stock of blanks. The channel only changes how an order
arrives (cart vs. quote), how it is priced (price list vs. quote), and who earns on it (a creator,
or nobody).

### 1.2 POD: who does what

| MSLAB (merchant of record, manufacturer) | Creator (design and demand) | Customer |
|---|---|---|
| Base products, colours, sizes, print methods | Original designs, with rights to them | Finds a product through a creator's link or the shop |
| Prepares the design for print, makes mockups, publishes | Chooses products and colours for each design | Orders, pays (cash on delivery today) |
| Sets retail prices and the creator's share | Promotes: Instagram, TikTok, WhatsApp, community | Receives the product, may refuse or return it |
| Produces, checks quality, packs, ships | Builds a personal brand and audience | |
| Collects the money, handles support and returns | Gets paid an agreed share once the sale is final | |
| Pays creators, keeps the books | | |

Consequences of this model that the software must respect:

1. **Working assumption, not a decision: MSLAB is the seller.** If MSLAB owns checkout,
   production and delivery, the customer's contract is probably with MSLAB, which then carries the
   returns, the consumer-law duties, the complaints and the **legal exposure if a creator uploads
   someone else's work**. The draft creator terms and the checkout already behave this way. This
   must be validated by a Moroccan legal professional before launch (§10); the software must
   follow the legal model, not decide it.
2. **A creator's earning is a debt of MSLAB.** It must be computed from rules frozen at order time,
   kept in an append-only ledger, and paid only after the money is really collected and the return
   window is over. Never an editable "balance" field.
3. **Margins are thin and unit-based.** Per item: retail price − blank − ink/film/consumables −
   labour − packaging − delivery not charged to the customer − cost of refused COD parcels −
   creator's share. If the system cannot show this per order, MSLAB can grow at a loss without
   knowing it.
4. **In Morocco, cash on delivery decides profitability.** A refused parcel costs a blank already
   printed with a design nobody else wants, plus two trips. Confirmation before production
   (decision D13, approved) is the main defence; the refusal rate must be measured from day one.
5. **Creators bring the traffic, but most will not.** A few active creators will make most of the
   sales. The system should make those few successful (fast publishing, clear earnings, good
   share links) rather than optimise for hundreds of inactive accounts.

### 1.3 Positioning (decision S1, owner 2026-12-06)

**POD and the creator marketplace are MSLAB's primary strategic direction. B2B printing and bulk
production remain an important revenue channel** and keep their place in the main navigation.
The site gets **two equally clear commercial entry points: "Impression & Production" (quote) and
"Creators" (shop).**

2026-12-10: `docs/POSITIONING.md`, `CLAUDE.md` and the navigation now describe the two doors (Production + Creators); the bulk-only rule applies to the Production door only. The header now shows
both doors (owner, 2026-12-10). The timing of online-order volume stays under decision S1b (§8).

---

## 2. The existing technical architecture

### 2.1 Overview

```
                       www.mslab.ma  (fr · ar RTL · en)
                                 │
          ┌──────────────────────┴───────────────────────┐
          │      ONE Next.js 16.4 application (monolith) │
          │                                              │
          │  [lang]/(site)      B2B site, catalogue,     │
          │                     quote and contact forms, │
          │                     request tracking         │
          │  [lang]/(creators)  MSLAB Creators: shop,    │
          │                     stores, cart, COD        │
          │                     checkout, apply, sign-in,│
          │                     creator workspace        │
          │  /c/[code]          creator share links      │
          │  /admin             back office (staff, MFA) │
          └──────────────────────┬───────────────────────┘
                                 │ supabase-js (publishable key, user session)
                                 ▼
          ┌──────────────────────────────────────────────┐
          │ Supabase project "mslab-dev" (Free, Paris)   │
          │ Postgres 17 · RLS on every table ·           │
          │ security-definer RPCs for every write ·      │
          │ audit.log triggers · permissions (33)        │
          │ Auth: staff (password + MFA), creators (OTP) │
          │ Storage: catalog (public), custom-uploads,   │
          │ business-files, creator-files (private)      │
          └──────────────────────────────────────────────┘
          E-mail: Resend (HTTP API) · CI: GitHub Actions (lint, types, unit, build)
```

**Strong choices to keep:**
- **No service-role key anywhere in the app.** Every privileged write is a database function that
  checks permissions itself. A bug in a page cannot bypass security.
- **RLS + named permissions + MFA for staff** (`private.can('…')`), audit triggers, append-only
  ledgers for stock and payments, `client_key` idempotency on every money operation.
- **Prices, totals and attribution computed in the database**, never trusted from the browser.
- **A single order system:** shop orders already land in `business_sales` (`channel = 'shop'`),
  so the workshop sees B2B and shop orders in the same list.
- No unnecessary dependencies (8 runtime packages), no microservices.

### 2.2 Live state (2026-12-06, read-only check)

| | Count | Note |
|---|---|---|
| Creators | 1 | the house store "MSLAB Originals"; 0 external applications |
| Creator products / variants | 10 / 42 | T-shirts, hoodies, mug, tote; all MSLAB Originals |
| Prices (`marketplace_prices`) | 4 | T-shirt 149, hoodie 299, mug 79, tote 99 MAD; delivery 35 MAD |
| Sales | 1 | it is a shop order |
| Stock items (`business_products`) | 2 | blanks for POD are **not** in stock |
| Public catalogue products | 18 | B2B, no prices |
| Staff accounts | 4 | |
| Database size | 19 MB | of 500 MB (Free plan) |

The shop is live on www.mslab.ma (served from the last Vercel deployment; the Vercel team is blocked
until 2026-12-28 and the Cloud Run setup sits unmerged on `fix/cpu-usage`).

### 2.3 Repository facts that matter

- The production branch is in practice `feat/foundation` (`origin/HEAD` points to it); `main`
  only holds the initial scaffold.
- 37 migration files; the remote history uses different names/versions for some of them (known
  drift, `ERP_ARCHITECTURE.md` §0.2-6). Not reconciled yet.
- **`mslab-dev` is the production database** and holds real customers and orders. There is no
  separate production or staging project, and **no backup** (Free plan).
- Tests: 227 unit tests, SQL flow tests for creators (run on a local stack), Playwright e2e for the
  public site. No automated test runs against the database in CI.

---

## 3. Module map

Status: ✅ built and in use · 🟡 partial · ⬜ planned only · ⛔ built but switched off.

### 3.1 Platform (shared by everything)

| Module | Responsibility | Where | Status |
|---|---|---|---|
| Staff auth | Password + MFA, `admin_profiles` | `features/admin/auth*.ts` | ✅ |
| Roles and permissions | `roles`, `permissions` (33), `private.can()` | ERP Phase 0 migrations | ✅ |
| Audit log | `audit.log` triggers on every business table | ERP Phase 0 | ✅ |
| Document numbering | `document_sequences` (VTE-, CRE-, MSC-…) | ERP Phase 0 | ✅ |
| Notifications | In-app inbox, bell, staff e-mails | Phase 0 + business Phase 3 | ✅ |
| i18n | fr / ar (RTL) / en, localized URLs | `src/i18n` | ✅ |
| Files | Private buckets, byte-level type check, signed URLs | `file-sniff`, `file-check` | ✅ |
| Scheduler / background jobs | Retries, reminders, purges | — | ⬜ none (everything runs inside requests) |
| Backups | | — | ⬜ none |

### 3.2 Axis 1 — POD and creators

| Module | Responsibility | Status | Gap |
|---|---|---|---|
| Creator application and review | Public form, tracking, staff approve/reject | ✅ | 0 applications so far |
| Creator accounts | OTP sign-in for approved e-mails, suspend/block | ✅ | Auth template and sign-up setting to check in the dashboard |
| Creator terms | Versioned text, SHA-256 of accepted text | 🟡 | Not lawyer-reviewed, **not published** → approved creators are blocked at the terms screen |
| Creator workspace | Store profile, slug, share link, clicks, products | 🟡 | **No sales, no earnings, no payout view** |
| Design submission | Upload design, pick products and colours | ✅ | |
| Design moderation and publishing | Staff review, then build products: photos, texts fr/ar/en, variants | ✅ | No IP complaint / takedown workflow, no duplicate detection |
| Print files | "Fichiers à imprimer" on each shop order, design-alone preview | ✅ | House designs are AI-upscaled from photos (680–2660 px): **not print-ready** |
| Shop pages | Creators, store, design, product pages, SEO | ✅ | |
| Share links and attribution | `/c/<code>`, click log (hashed IP), 30-day cookie | ✅ | No link has been created yet (0 rows) |
| Cart and checkout | Browser cart, server re-quote, COD order into `business_sales` | ✅ | |
| Retail prices | `marketplace_prices` per product/size with dates | 🟡 | **No admin screen**: SQL only |
| Customer communication | Order confirmation, tracking | ⬜ | No e-mail/SMS/WhatsApp to the customer, `/track` doesn't cover shop orders |
| Shipping | Carrier, tracking number, shipped / failed / returned | ⬜ | Order statuses stop at `delivered` / `cancelled` |
| COD collection | Carrier remittance reconciliation | ⬜ | Payment is recorded by hand, no carrier statement |
| Returns and refusals | Return flow, restocking, cost of refusals | ⬜ | |
| Production queue | Items to print grouped by product / colour / size / method | 🟡 | Production works per order (statuses, assignee, QC), not per batch |
| Blank stock and cost | Each variant consumes a blank with a known cost | ⬜ | Creator variants are **not linked** to `business_products`; shop lines have **no unit cost** → no margin |
| Commissions | Rule frozen per sale item | ⬜ | Designed (CREATOR_SHOP_PROPOSAL §4.3), not built |
| Creator ledger and payouts | Append-only ledger, payout requests, payments | ⬜ | Designed, not built |
| Online payment | Card (CMI or other) | ⬜ | COD only, by decision |
| Studio editor (customer customizes) | 2D editor, DPI check, mockups | ⛔ | Switched off 2026-11-24; replaced for creators by "upload design, MSLAB places it" |

### 3.3 Axis 1b — B2B production on quote

| Module | Status |
|---|---|
| Public catalogue (18 products, 6 categories), services, production page | ✅ |
| Quote requests (catalogue / custom / digital), contact messages, request tracking | ✅ |
| Request → sale link; request status follows the sale | ✅ |
| Priced quotes (devis PDF), invoices, credit notes, VAT | ⬜ (ERP plan) |

### 3.4 Axis 2 — Back office / CRM (the SaaS candidate)

| Module | Status |
|---|---|
| Customers, notes, balances | ✅ |
| Sales and orders, payments (voids with reason), statuses with QC, assignee, promised date | ✅ |
| Stock items, movements ledger, receive goods by scanning, import from Excel, barcode labels | ✅ |
| Expenses, suppliers, categories | ✅ |
| Day journal, day closing with frozen reports and corrections, tasks | ✅ |
| Analytics, CSV exports, printable reports | ✅ |
| Team, roles (Gérant, Associé, Administrator), activity history | ✅ |
| Leads / prospect pipeline | 🟡 (requests and messages act as intake; prospect stage = migration C, not applied) |
| Priced quotes, invoices, procurement orders, digital projects | ⬜ |
| **Multi-company (tenancy), subscriptions, billing** | ⬜ — nothing in the schema knows about a "company" |

### 3.5 Axis 3 — Custom digital solutions

| Module | Status |
|---|---|
| Public landing page and "digital" quote request kind | ✅ |
| Project delivery tooling (starter template, client hosting, project tracking) | ⬜ |

---

## 4. Gap analysis against the vision

### 4.1 POD: what stands between today and a business that can scale

Ordered by impact on money and on customers.

| # | Gap | Why it matters | Size |
|---|---|---|---|
| G1 | **Production database without backups, named "dev", on the Free plan** | Real orders, customer addresses and (soon) creator earnings could be lost for good | S (owner actions + 1 scheduled job) |
| G2 | **No cost per variant, no link to blank stock** | Margin per order is unknown; blanks are not reserved or deducted automatically; prices were set without a cost basis | M |
| G3 | **Commission engine, ledger and payouts missing** | Cannot onboard a single external creator honestly. Their earnings must be computed from day one, not reconstructed later | M–L |
| G4 | **Fulfilment lifecycle incomplete** (shipped, failed, returned, carrier, tracking, COD remittance) | COD refusals and remittances are where cash leaks; commissions depend on "delivered and collected" | M |
| G5 | **No customer messages or shop-order tracking** | Confirmation call is manual; customers cannot follow their order; more refusals | S–M |
| G6 | **Creator terms unpublished, privacy policy not updated** | Legal blocker for external creators and for shop data | Owner + lawyer |
| G7 | **No production view by batch** | Printing is done by technique and colour, not by order; at volume, per-order work wastes setup time | M |
| G8 | **No price admin screen** | Every price change is a SQL operation | S |
| G9 | **IP and fraud**: no complaint/takedown flow, no duplicate check, rights checkbox only | MSLAB as seller and manufacturer is exposed to infringement claims | S (process) → M (detection) |
| G10 | **Storage limit**: 1 GB on Supabase Free, design files up to 15 MB | Roughly 70–100 full-size designs fill it | S (move creator files to Cloudflare R2, free 10 GB) or plan upgrade once paid for |
| G11 | **Creator earnings dashboard** | Creators who see their sales promote more | S once G3 exists |
| G12 | Hosting blocked, deployment path unclear, production branch ≠ `main`, migration drift | Every release is risky and manual | S–M |

### 4.2 Order architecture: shared production, distinct commercial workflows (owner, 2026-12-06)

One workshop does **not** mean one order workflow. The two channels sell differently:

| | POD (shop) | B2B (quote) |
|---|---|---|
| Commercial steps | product chosen → creator attributed → checkout → confirmation call → COD | request → priced quote → client approval → deposit → balance |
| Pricing | MSLAB price list per product/size, frozen at checkout | Per quote, per project |
| Money | Carrier collects cash, remits later | Deposit + balance, transfer/cheque/cash |
| Documents | Order number, delivery note | Quote (devis), order confirmation, invoice, credit note |
| Who else earns | The creator (commission) | Nobody |
| Typical quantity | 1–3 items per order | Tens to thousands |
| Closes when | Delivered, collected, return window over | Delivered and invoiced, paid |

**What they share:** production jobs and the production queue, print files, blanks and materials
stock, quality control, delivery, customers, payments, and operational reporting (workload,
lead times, costs, margins).

**What stays separate:** the commercial state machine, pricing logic, documents and the
financial follow-up of each channel.

How this maps onto what exists (additive, no rewrite):

```
          COMMERCIAL LAYER (one workflow per channel)          SHARED OPERATIONS LAYER
 ┌──────────────────────────────────┐
 │ POD: shop order details          │
 │ attribution · COD · confirmation │──┐
 │ · commission snapshot            │  │   ┌──────────────────────┐   ┌─────────────────────┐
 └──────────────────────────────────┘  ├──▶│ Order (business_sales)│──▶│ Production jobs     │
 ┌──────────────────────────────────┐  │   │ who, what, how much  │   │ blanks · print file │
 │ B2B: request → quote → approval  │──┘   │ order lines          │   │ QC · stock movements│
 │ → deposit → invoice              │      └──────────────────────┘   └──────────┬──────────┘
 └──────────────────────────────────┘                                            ▼
                                                                       Shipment · payments ·
                                                                       reporting
```

- `business_sales` stays the shared record of *what was sold, to whom, for how much* (needed for
  revenue and customer history). Each channel keeps its own details in its own tables (shop:
  delivery, COD, attribution, commission snapshot; B2B: request, quote versions, deposit, invoice).
- Today one column, `order_status`, mixes commercial and production progress
  (`new → confirmed → in_production → quality_check → ready → delivered`). The target separates a
  **commercial status per channel** from the **production status of each job**, so a B2B order
  can wait for a deposit while a shop order waits for a confirmation call, and the workshop sees
  only jobs that are cleared for production.
- Production never asks "which channel?" to do its work. Reports can still filter by channel.

### 4.2b How the POD pieces should interact (target flow)

```mermaid
flowchart LR
  subgraph Creator
    D[Design uploaded] --> R[Review & IP check]
  end
  R -->|approved| P[Creator product<br/>variants colour×size]
  B[Base product<br/>+ blank SKU + cost<br/>+ print method] --> P
  PR[Price list<br/>retail per product/size] --> P
  CR[Commission rules<br/>effective dates] --> P

  L[/c/code share link/] --> SHOP[Shop page] --> CART[Cart] --> O
  P --> SHOP

  O[Order<br/>business_sales channel=shop] --> I[Order items<br/>price, cost, rule frozen]
  I --> CM[Commission rows<br/>status pending]
  I --> J[Production jobs<br/>per item]

  O -->|call confirmed| J
  J -->|blank reserved → printed → QC| SH[Shipment<br/>carrier, tracking]
  SH -->|delivered| COL[Cash collected<br/>carrier remittance]
  SH -->|refused / returned| RET[Return: restock or scrap<br/>commission reversed]
  COL -->|return window over| CM2[Commission payable]
  CM2 --> LED[Creator ledger<br/>append-only] --> PAY[Payout batch<br/>manual transfer]
```

Rules this flow enforces:
- **Frozen at order time:** unit price, unit cost of the blank, commission rule and amount. Later
  price or rule changes never rewrite past orders.
- **Commission states follow money, not promises:** `pending` (ordered) → `on_hold` (shipped) →
  `approved` (delivered **and** cash remitted) → `payable` (return window over) → `paid` (payout),
  or `reversed` (refused, returned, cancelled). The formula and the adjustment rules are a business
  decision to make **before** any of this is built (§9).
- **Production is channel-agnostic:** a B2B order and a shop order both create production jobs;
  the job carries the print file, the blank SKU, colour, size, method and quantity.
- **Creators never see customer identity, costs or margins**, only item, variant, status and their
  own commission (already the approved rule).

### 4.3 CRM as a SaaS: gaps

1. **No tenancy.** Every table, policy, RPC, sequence, setting and storage path assumes one company.
   Adding `company_id` means touching almost every policy and function of a live system that
   MSLAB depends on daily.
2. **MSLAB-specific logic is inside the business module**: shop channel, creator print files on the
   order page, MSLAB's roles (Gérant / Associé), French-first labels, Moroccan formats.
3. **No subscription, billing, onboarding, per-company settings or data export/deletion.**
4. **No backups, no SLA, no support process**: not sellable yet (`ZERO_COST_HOSTING.md` §0.4).
5. **Unvalidated demand**: no other company has used it yet.

### 4.4 The "sensitive documents stay local" constraint

Nothing is built for this yet (invoices themselves are not built). The architecture should separate
**the data** (amounts, dates, customer, status — needed by the app) from **the document file**
(the invoice PDF, scanned statements). Options, cheapest first:

| Option | How | Fits when |
|---|---|---|
| A. Generate, don't store | Invoice PDFs are produced on demand from the data; staff save the official copy on the office machine/NAS | The concern is about files, and numbering/data in the cloud is acceptable |
| B. Document vault adapter | The app stores only metadata + SHA-256; the file goes to a storage backend chosen per deployment: Supabase Storage, an S3-compatible server on site (MinIO on a NAS), or the client's own bucket | Some files must never leave the premises |
| C. On-premise instance | The whole app + Postgres run on a local server (Docker) for that company | The data itself must stay local (rare; costly to support) |

Decision **S5** (§8.2) is answered by four questions:
1. **Which documents?** Sales invoices issued, supplier invoices and receipts, bank statements,
   annual financial statements, payroll, contracts, others.
2. **Files or figures?** Only the documents (PDFs, scans), or also the amounts and lines that the
   back office stores in its database?
3. **Why?** A legal or accounting duty, the accountant's request, or the owner's preference
   (confidentiality, independence from a provider)?
4. **Where is "local"?** An office computer, a NAS, an external drive; who maintains it and how is
   it backed up?

The answer also decides where the off-site database backup may live
(`docs/PRODUCTION_DATA_PLAN.md` §5.3).

**S5 — owner's answer (2026-12-06):**

| Question | Answer |
|---|---|
| Which documents | Sales invoices issued, supplier invoices and receipts, bank statements, annual financial statements |
| Files or figures | **Files only.** Amounts and lines may stay in the cloud database |
| Why | Owner's preference (confidentiality, independence from a provider), not a legal duty |
| Where | An office computer |

**Consequences (option B, simplified — a "local document register"):**
1. The back office keeps the **figures** (sales, payments, expenses) as today. For each financial
   document it stores only a **record**: type, reference, date, amount, file name on the office
   computer and the file's **SHA-256 fingerprint**. The fingerprint is computed **in the browser**:
   the file is never uploaded. Later, anyone can prove a local file is the one recorded.
2. **Invoices MSLAB issues** (when invoicing is built) are generated as PDFs in the browser and
   saved to the office computer; the database keeps the number, the figures and the fingerprint.
3. **Change to existing behaviour:** today, expense receipts and purchase invoices are uploaded to
   the cloud bucket `business-files` (`features/business/files.ts`, folder `expenses`; 1 file
   stored). Under S5 this upload is replaced by the local register, and the existing file is moved
   to the office computer then deleted from the bucket. Product photos and journal photos are not
   financial documents and keep using the bucket. **This is a code and data change: it will be
   proposed with its plan and needs its own approval.**
4. **Risk to manage:** a single office computer is a single point of failure for every financial
   document. Minimum: a **second copy on an external drive**, refreshed weekly and kept apart from
   the computer, and a monthly check that the copy opens. Optional, owner's choice: an encrypted
   copy whose key only the owner holds (a provider would store unreadable data). Details in
   `docs/PRODUCTION_DATA_PLAN.md` §5.5.
5. The cloud database backup is allowed off-site (figures may be in the cloud): encrypted, EU.

### 4.5 Custom digital solutions: gaps

No reusable starting point and no rule on where client projects live. Risk seen already: a
secondary project (Hirely) on a shared hosting quota took MSLAB offline on 2026-11-28.

---

## 5. Target architecture

### 5.1 Principle: three products, not one application

```
┌───────────────────────────── MSLAB app (this repository) ─────────────────────────────┐
│  Modular monolith, one deploy, one database. Owns the POD business end to end.       │
│                                                                                       │
│  Presentation:  B2B site · MSLAB Creators shop · creator workspace · /admin          │
│                                                                                       │
│  Domains (src/features/<domain>, SQL functions per domain):                          │
│   ① Creators       applications, accounts, terms, designs, moderation, links         │
│   ② Catalogue      public catalogue · base products · variants · blank SKUs ·        │
│                    print methods · price lists                                       │
│   ③ Orders         customers, orders (channels: staff, quote, shop), items, payments │
│   ④ Production &   production jobs, print files, QC, shipments, carriers,            │
│     Fulfilment     COD remittances, returns                                          │
│   ⑤ Creator        commission rules, commissions, ledger, payouts                    │
│     Finance                                                                          │
│   ⑥ Back office    stock, expenses, journal, closing, tasks, analytics               │
│   ⑦ Platform       auth, permissions, audit, numbering, files, e-mail, i18n, jobs    │
└───────────────────────────────────────────────────────────────────────────────────────┘

┌──────── CRM / ERP product (later, separate) ────────┐   ┌──── Client projects ────┐
│ Starts as single-tenant copies of ③⑥⑦ for pilot     │   │ One repo + one hosting  │
│ clients; becomes its own multi-tenant app only once │   │ account per client,     │
│ paying demand is proven (§5.4).                     │   │ owned by the client.    │
│ MSLAB-specific domains ①②④⑤ never go into it.       │   │ Shared starter template,│
└─────────────────────────────────────────────────────┘   │ no shared runtime.      │
                                                          └─────────────────────────┘
```

**Dependency direction inside the MSLAB app:** Creators → Orders → Production; Creator Finance reads
Orders and Production; Back office reads everything. **Orders, stock and back office never import
creator code.** Where the order page needs creator information (print files), it goes through a
small extension point ("order line details" provided by the production domain), so the generic
back office stays extractable. That is the only discipline the SaaS option needs today.

### 5.2 What changes in the data model (additive, in phases)

| Domain | New or changed | Reuses |
|---|---|---|
| Catalogue | `pod_variant_blanks`: (product key, colour, size) → blank `business_products` row + print method + consumables cost; cost history with dates | `studio_options`, `business_products`, `marketplace_prices` |
| Orders | `business_sale_items.unit_cost` filled for shop lines from the blank mapping; `creator_id`, `creator_product_revision_id` on items; statuses `shipped`, `delivery_failed`, `returned` | `business_sales`, `business_sale_items`, `business_payments` |
| Production | `production_jobs` (one per item or per quantity of an item: status, print file, blank, method, operator, QC result); batch view grouped by method/blank/colour | print files (`sale_print_files`), order statuses |
| Fulfilment | `shipments` (carrier, tracking, fee, status, dates), `carrier_remittances` + lines (COD collected net of fees, matched to orders), `returns` | `business_payments` (a remittance line records the payment) |
| Creator finance | `creator_commission_rules`, `creator_commissions` (one per item, frozen), `creator_ledger_entries` (signed, append-only), `creator_payout_batches` + items | designs in CREATOR_SHOP_PROPOSAL §4.3 |
| Creators | `ip_reports` (complaint, design, status, decision); later a perceptual hash on designs | `design_reviews` history, audit log |
| Platform | Scheduled jobs (Supabase `pg_cron`, free) for: overdue confirmations, return-window expiry → `payable`, click purge after 90 days, nightly integrity checks | |

No table is duplicated, no existing row is rewritten, every write stays a permission-checked RPC.

### 5.3 Infrastructure target (reliability first — owner, 2026-12-06)

Free infrastructure is **not** a primary architecture requirement. Production data, orders,
customers and creator earnings are business-critical: **reliability, backups and tested recovery
come first**. The owner declined the paid Supabase plan (2026-12-06), so the database stays on
Free and MSLAB builds and tests its own backups (twice a day, off-site and on site). Details,
steps and approvals: **`docs/PRODUCTION_DATA_PLAN.md`**.

| Need | Choice | Cost |
|---|---|---|
| Production DB | The **current project** becomes `mslab-prod` (no data move: logins, MFA and files stay put), **on the Supabase Free plan** (owner, 2026-12-06: no Pro plan) | Free |
| Backups | MSLAB's own, since Free has none: encrypted database dump **twice a day** + nightly Storage file copy to Cloudflare R2 (EU) · weekly copy on the office computer · manual snapshot before every migration. Restore tested monthly, then quarterly | Free tiers |
| Development / staging | Local Supabase in Docker with the repo's migrations and synthetic data | Free |
| Large files | Supabase Storage (1 GB on Free); creator files move to Cloudflare R2 (10 GB free) when usage passes ~60 % | Free |
| App hosting | Docker image on Cloud Run, pay per use, in MSLAB's own account (prepared on `fix/cpu-usage`). Vercel Hobby is excluded for a commercial shop | Near zero at current traffic |
| Monitoring | Uptime monitor, Supabase usage alerts, backup-failure e-mails | Free tiers |
| Later | Point-in-time recovery once daily order volume makes a 24 h loss unacceptable | Paid add-on |

Scale reality check: a single Postgres instance comfortably handles tens of thousands of orders per
month for this kind of workload. The limits MSLAB will meet first are **storage** (design files),
**operational** (manual confirmation calls, manual remittance matching) and **people**, not CPU.
No microservice, queue or separate API is justified at this stage.

### 5.4 CRM SaaS: staged path

| Stage | What | Trigger to move on |
|---|---|---|
| S-0 Now | Keep the back office free of MSLAB-specific imports (§5.1); keep labels and roles configurable | — |
| S-1 Pilots | Sell it as a **service** (axis 3): a dedicated copy for a client, on the client's own Supabase and hosting accounts. No tenancy work. Also answers "documents stay local" (options B/C). Charge setup + monthly maintenance | 2–3 paying pilots and a clear list of what they all need |
| S-2 Product | Build the multi-tenant app **as a separate codebase and database**, porting the proven modules (③⑥⑦) with `organization_id` + membership-based RLS from the first line, plus onboarding, billing, per-tenant settings/numbering, export and deletion | Enough paying demand to fund support, backups and a paid plan |
| S-3 (optional) | MSLAB runs its own back office on the SaaS as tenant #1; the MSLAB app talks to it through an API for shop orders | Only if maintaining two back offices costs more than the integration |

Retrofitting tenancy into MSLAB's live database now would put the core business at risk for a
market that is not yet proven. I recommend against it.

### 5.5 Custom digital solutions

- **One repository and one hosting account per client, owned by the client** where possible.
- A **starter template** extracted from this codebase's proven parts (Next.js + Supabase setup, RLS
  and RPC patterns, staff auth with MFA, admin UI kit, i18n with RTL, form protections, CI). Copied,
  not shared at runtime: a client project never breaks because MSLAB changed something.
- The projects are tracked as **customers, sales and tasks in MSLAB's own back office**; no
  separate project-management system until the volume asks for one.

---

## 6. Roadmap

Roadmap validated by the owner on 2026-12-06. The objective of 2027 is to prove one business cycle:

> **A creator uploads a design → attracts a customer → an order arrives → MSLAB produces and
> delivers it → the creator gets paid → MSLAB makes a predictable margin.**

No new dashboards or modules beyond what this cycle needs. Owner actions are marked 🔒. Each
phase starts only when the decisions it needs (§8) are made.

### Phase 0 — Protect the business
1. 🔒 S5 answered; `docs/PRODUCTION_DATA_PLAN.md` approved, then executed step by step:
   production project (Free), own backup layers, `hirely` paused, migration history reconciled,
   **first restore test passed**.
2. 🔒 Hosting reliable and repeatable in MSLAB's own account (Cloud Run, `fix/cpu-usage`).
3. Branch hygiene: `main` = what runs in production; feature branches from it.
4. 🔒 Lawyer and accountant engaged now (their answers take weeks): legal model §10, creator
   economics §9, privacy policy and CNDP for the shop **that already takes orders**.
5. Supabase Auth settings for creator sign-in (OTP template, sign-ups), recorded in the settings
   checklist.

### Phase 1 — Make POD economically viable (on MSLAB Originals)
1. **Product costing:** each variant linked to its blank stock item; blank, print, consumables and
   packaging cost; cost history (G2).
2. **Pricing:** price admin screen (G8); current prices reviewed against real costs.
3. **Production workflow:** production jobs and queue grouped by method / blank / colour / size;
   commercial status separated from production status (§4.2); print-file readiness; QC (G7).
4. **Inventory consumption:** blank deducted when production starts (made to order).
5. **COD controls and delivery:** confirmation before production for every order; a
   "needs confirmation by phone/WhatsApp" flag for suspicious orders (rules from the owner);
   carrier and tracking; `shipped` / `delivery_failed` / `returned`; refusal and return records;
   carrier cash reconciliation; failed-delivery report by product, city and (later) creator (G4).
6. **Customer side:** order confirmation message and shop orders in `/track` (G5).
7. 🔒 Print-ready artwork for the house designs; blanks in stock; carrier and its COD terms.

**Exit criterion:** real house-store orders produced and delivered with a known margin per order,
refusal rate and lead time, in volumes the owner trusts. This also supplies the cost data the
commission formula (§9) depends on.

### Phase 2 — Launch the creator economy
Already built and to verify end to end: registration and approval, design upload, storefronts,
product publishing, share links and attribution. To build once §9 and §10 are decided:
1. Commission calculation per the approved formula, with a **financial snapshot per order line**.
2. Adjustments for cancellations, refusals, returns, partial refunds and IP holds.
3. Append-only creator ledger, payout batches (recorded manual transfers), payout details stored
   privately.
4. Creator workspace: their orders (no customer data), earnings by state, statements, payouts (G11).
5. IP complaint and takedown workflow (G9).
6. Final creator terms published (lawyer-reviewed).

### Phase 3 — Validate the marketplace
Invite a small group of creators chosen for their audience. Measure: visits and orders per link,
conversion, margin per order, refusal rate by creator and city, production lead time, payout
punctuality, creator satisfaction. Header entry "Creators" beside "Impression & Production" (S1b)
at the latest at this phase.

### Phase 4 — Scale
Creator acquisition; automation (carrier API, notifications, online payment if COD refusals stay
high); catalogue expansion and MSLAB templates for creators; invoicing (with S5); and only then,
investigation of the CRM as a commercial product through paid pilots (§5.4 S-1).

### Parallel, low effort
- **SaaS S-0:** keep the back office free of creator/shop imports (normal code review).
- **Custom solutions:** extract the starter template when the first client project starts.

---

## 7. Main risks

### 7.1 Technical

| Risk | Likelihood · impact | Mitigation |
|---|---|---|
| Data loss: production on a Free project with no backup | Medium · **critical** | Phase 0: `docs/PRODUCTION_DATA_PLAN.md` (own backups twice a day, office copy, restore tests) |
| Hosting outage or blocked deploys (already happened) | Happened · high | Own hosting account, documented deploy, uptime alert |
| A security-definer function or RLS policy mistake exposes customer or creator data | Low · high | Keep the "RPC per write" pattern, SQL tests per role in CI against a local stack, security advisor after each migration |
| Migration drift makes a future migration fail or diverge | Medium · medium | Reconcile during the prod split; migrations only from the repo |
| Storage quota reached by design files | High within months on Free · medium | Monthly usage check; creator files to R2 past ~60 % (G10) |
| Hidden coupling between creators and the generic back office | Medium · medium (blocks SaaS) | Dependency rule §5.1 |
| No background jobs → time-based rules (return window, reminders) never run | Certain once commissions exist · medium | `pg_cron` |

### 7.2 Business

| Risk | Mitigation |
|---|---|
| **COD refusals** eat the margin | Confirmation call before production (approved), measure refusal rate per city/creator, consider a deposit for repeat refusers, card payment later |
| **Unknown unit economics**: current retail prices were proposed without a cost model | Phase 1 cost mapping; review prices against real costs before promoting |
| **Print quality**: house designs are upscaled from photos | Replace with real artwork before pushing traffic; DPI check on creator uploads |
| **IP infringement** by creators, with MSLAB as seller and manufacturer | Rights statement (exists), moderation, takedown process, terms reviewed by a Moroccan lawyer |
| **Creator cold start**: creators sign up but don't sell | Hand-pick a few creators with real audiences; give them earnings visibility and good links |
| **Spreading thin over three axes** with a small team | POD first (Phases 0–2); SaaS and custom work only as paid client work |
| **Positioning confusion** (bulk-only B2B vs retail shop) | Decision S1; two clear front doors |

### 7.3 Financial and legal

| Risk | Mitigation |
|---|---|
| Paying creators before cash is collected, or for returned items | Commission becomes payable only after remittance + return window |
| Tax and social status of payouts to individuals | Accountant decision before the first payout (D7) |
| Consumer-protection duties on returns of personalised items (Morocco, law 31-08) | Lawyer review; the returns page states the real policy |
| Personal data (customers' addresses, creators' bank details) | CNDP declaration, privacy policy, payout details in a staff-only table, minimum retention |
| SaaS liability without backups or SLA | No external company on the system before backups and a support process exist |

---

## 8. Decisions: what is decided, what is needed now, what can wait

### 8.1 Decided by the owner (2026-12-06)

| # | Decision |
|---|---|
| S1 | POD and the creator marketplace are the primary strategic direction; B2B printing stays an important revenue channel with its own entry in the main navigation ("Impression & Production" and "Creators") |
| S2 | Target architecture validated: one modular MSLAB application; shared production, stock and reporting; **distinct commercial workflows** for POD and B2B (§4.2) |
| S3 | Roadmap validated: Phase 0 protect → 1 POD economics → 2 creator economy → 3 validate → 4 scale |
| — | CRM SaaS stays independent of the MSLAB application until external paying customers are validated |
| — | Development and production separated as a priority; tested backups and recovery are mandatory; production stays on Supabase Free (Pro plan declined), covered by MSLAB's own backups |
| — | Creators pilot: a small invited group |
| — | No database or production change without the migration and recovery plan shown first |

### 8.2 Needed now (blocks Phase 0)

| # | Decision | Who | Recommendation |
|---|---|---|---|
| S5 | ~~Which documents and figures must stay local~~ **Decided 2026-12-06:** financial document files only, on an office computer, by preference (§4.4) | Owner | — |
| S5b | Approve the consequence: replace cloud upload of expense receipts by the local document register; move the one existing file | Owner | Yes, as a small Phase 0/1 change with its own plan |
| P1–P6 | Approvals in `docs/PRODUCTION_DATA_PLAN.md` §9 (production project, backup destinations, each step) | Owner | Option A approved; Pro plan declined; remaining steps one by one |
| H1 | Hosting: Cloud Run in MSLAB's own account | Owner | Yes (already prepared) |
| L0 | Engage a Moroccan lawyer and an accountant now: their answers gate Phase 2, and the live shop already handles customer data | Owner | Yes |

### 8.3 Needed before Phase 1 is built

| # | Decision | Who |
|---|---|---|
| S4 | Production facts: print method per product, blank suppliers and unit costs, consumables, packaging, labour estimate | Owner |
| C1 | Carrier(s), delivery zones and fees, COD remittance terms (delay, fees) | Owner |
| C2 | What makes an order "suspicious" (first order + high value, distant city, repeated refusals on the phone number…) | Owner |
| C3 | Return policy for personalised items (initial version, pending the lawyer) | Owner + lawyer |

### 8.4 Needed before Phase 2 is built

| # | Decision | Who |
|---|---|---|
| E1–E8 | Creator economics (§9.4) | Owner + accountant |
| L1–L10 | Legal model (§10) | Lawyer |

### 8.5 Can safely wait (Phase 3–4)

Header switch timing (S1b, at the latest Phase 3) · pilot creator list and success thresholds ·
promo codes · online card payment · carrier API · MSLAB templates for creators · invoicing
details (except what S5 already fixes) · point-in-time recovery · CRM SaaS pilots.

Once Phase 0 starts, `POSITIONING.md`, `SYSTEM_ARCHITECTURE.md` and `CLAUDE.md` (introduction)
are updated to reflect §8.1, in the same change as the first implementation step.

---

## 9. Creator economics: the model to decide before building commissions

**Owner rule (2026-12-06):** no commission system is built before a reliable financial model
exists. The commission engine is Phase 2; the cost data it needs comes from Phase 1.

### 9.1 What the draft creator terms already say

`src/content/creator-terms/index.ts` (version 2026-12-04, **not published, not lawyer-reviewed**):
MSLAB sets the price and a **fixed commission per product** from a published schedule; a schedule
change applies only to later orders; commission becomes payable only after delivery, collection
and the return/refund checks; cancelled, uncollected or refunded orders earn nothing; a partial
refund reduces it proportionally; delivery charges are not commissionable; the creator requests
payout of the available balance and MSLAB pays manually. These are proposals to confirm, not
decisions.

### 9.2 Calculation basis: options

Let **P** = selling price of the item paid by the customer (VAT included if MSLAB charges VAT),
**V** = VAT in P, **D** = discount on the item, **C** = full unit cost (blank + print +
consumables + packaging + labour share), **S** = delivery cost not recovered from the customer,
**R** = expected cost of refusals per delivered item.

| Option | Creator earns | For the creator | For MSLAB | Verdict |
|---|---|---|---|---|
| A. Fixed amount per product/size | **k** MAD | Simple, predictable | Margin = P − V − D − C − S − R − k; known per product | **Recommended for the pilot** (matches the draft terms) |
| B. % of selling price | x % × P | Simple | Pays commission on VAT and ignores discounts: avoid | Not recommended |
| C. % of net merchandise revenue | x % × (P − V − D) | Follows price changes, discounts shared | Margin shrinks if prices drop while costs don't | Good alternative |
| D. % of profit | x % × (P − V − D − C − S − R) | Must trust MSLAB's costs; earnings vary with things they don't control | Disputes, cost disclosure, audit burden | **Not recommended** |
| E. Base price + creator markup | the markup m, chosen by the creator within limits; P = base + m | Controls own price and earning | Margin protected by the base price | Common POD model; consider after the pilot (changes "MSLAB sets the price") |

Whatever the option: **delivery fees are never commissionable**, VAT is never commissionable,
and MSLAB's margin per product must be positive **after** commission, refusal cost and
delivery subsidy, checked with Phase 1 cost data before any rate is published.

### 9.3 Order-line financial snapshot (frozen at checkout)

Each shop order line stores, at the moment of the order: price, VAT, discount, cost per unit
(from the cost table), delivery share, commission rule id, commission basis, commission amount,
creator, product revision and attribution. Later changes to prices, costs or rules never rewrite
it. Reports and creator statements are computed from snapshots, so a creator's statement can always
be explained line by line.

### 9.4 Adjustments and payout rules to decide

| # | Event | Proposed treatment | Decision needed |
|---|---|---|---|
| E1 | Order cancelled before production | No commission, no cost | Confirm |
| E2 | **Refused at delivery (COD)** | No commission; MSLAB bears production and both trips; refusal counted in the creator's and city's refusal rate | Confirm; and whether a creator with an abnormal refusal rate is reviewed |
| E3 | Returned within the return window | Commission reversed; if already paid, a negative ledger entry offsets future earnings | Return window length (legal input) |
| E4 | Production defect (MSLAB's fault) | Reprint at MSLAB's cost; commission unchanged | Confirm |
| E5 | Partial refund | Commission reduced in proportion (draft terms) | Confirm |
| E6 | IP complaint on a design | Commissions on that design held until resolved; reversed if infringement confirmed | Confirm |
| E7 | When commission becomes payable | Delivered + cash remitted by the carrier + return window over | Confirm |
| E8 | Payout | Monthly cycle, minimum threshold, bank transfer, statement per payout, tax treatment per accountant (withholding, creator status) | Threshold, cycle, tax |

A worked example with real figures (one T-shirt) will be filled in once S4 and C1 provide the
costs; no figure is invented here.

---

## 10. Legal model: assumptions to validate with a Moroccan legal professional

**Owner rule (2026-12-06):** the software must not silently decide the legal business model. This
register lists every legal assumption the current design relies on, where it is already encoded,
and what would change if the lawyer decides otherwise. Points marked (A) are also for the
accountant.

| # | Assumption today | Already encoded in | If decided otherwise | Question |
|---|---|---|---|---|
| L1 | **MSLAB is the seller of record**: the customer buys from MSLAB, MSLAB collects the full price and pays the creator a share (A) | Checkout, orders in MSLAB's sales, customer records, draft terms §1 ("MSLAB fabrique, vend, livre") | If the creator is the seller and MSLAB a manufacturer/payment agent: documents in the creator's name, creators need a legal status, MSLAB's revenue becomes a fee, checkout wording changes | Which model is lawful and practical when most creators are individuals without a company? |
| L2 | Creator **keeps ownership** and grants MSLAB a **non-exclusive licence** for the duration of publication | Draft terms §3 | Scope and duration of rights change what MSLAB may sell after a creator leaves | Scope (products, marketing use of mockups on social media), effect of termination on orders in progress, moral rights |
| L3 | Creator **warrants** rights; MSLAB reviews and may remove; no indemnity clause | Draft terms §3, design submission rights checkbox | Liability split for infringement claims | Is a warranty/indemnity enforceable against individuals? Required takedown procedure (law 2-00 on copyright)? |
| L4 | The creator's share is a **commission** (A) | Draft terms §4–6, workspace wording | Legal nature (commission, royalty, service fee) changes tax, documents and withholding | Nature of the payment, withholding, whether creators need auto-entrepreneur status or must invoice |
| L5 | **MSLAB sets prices**; creators cannot | Draft terms §4, price table | Option E (§9.2) would change it | None if kept; review if markup model is adopted |
| L6 | Consumer duties apply to MSLAB: information before purchase, returns, delivery delays (law 31-08) | Returns and delivery pages, checkout | Return policy, withdrawal right and its exception for personalised goods | What applies to personalised items sold online with COD? |
| L7 | A COD order may be **confirmed by phone before production** and cancelled if unconfirmed; repeat refusers may be flagged | Decision D13; planned refusal tracking | Flagging phone numbers is personal data processing | Is pre-production confirmation and refusal flagging lawful, and how must it be disclosed? |
| L8 | MSLAB is the **data controller** for customers; creators never receive customer data; share-link cookie is functional (hashed IP, 90 days) | Shop RPCs, creator views, `/c/` links, cookie page | Consent banner, retention, declarations | CNDP declarations needed (customers, creators, staff, click tracking) and privacy policy content |
| L9 | MSLAB may sell the **MSLAB Originals** designs | House store (10 products) | Products withdrawn or redesigned | The house designs come from **AI-generated photos**: what rights does MSLAB hold over them for commercial use? |
| L10 | Accepting terms by checkbox, stored with the text's SHA-256, is a valid electronic agreement | Creator terms acceptance, checkout consent | Different acceptance flow or signature | Valid under law 53-05 on electronic exchange of legal data? |
| L11 | Each shop sale needs (or doesn't need) an invoice to the consumer; VAT treatment of shop sales (A) | Not built (orders only) | Invoicing becomes part of Phase 1 instead of Phase 4; interacts with S5 | Invoice and VAT obligations for B2C online sales |

**Exposure today:** the house store already takes cash-on-delivery orders. L6, L8 and L9 apply now,
not only when creators join. Until the lawyer answers: no external creator is activated, the shop
is not promoted beyond its current footer entry, and the privacy policy and returns page are
reviewed first (Phase 0 item 4).
