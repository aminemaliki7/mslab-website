# MSLAB Admin — Audit & Proposed Reorganisation (ADR-029, draft)

> **Status: steps 1–2 implemented 2026-11-28 on `feat/admin-reorganisation` (uncommitted).** Design system, application shell, route reorganisation with redirects, merged dashboard and the new pages below. **No database change** — migrations A–D (§6) are not written yet and each needs its own approval.
> Written 2026-11-27 for the "Complete Admin Dashboard Reorganisation & Redesign" brief.
> Builds on `docs/ERP_ARCHITECTURE.md` (ADR-027) and `docs/BUSINESS_MANAGEMENT.md` (ADR-028); it does
> not replace them. CLAUDE.md rules stay in force: no invented data, RLS everywhere, every remote
> migration needs a fresh explicit approval.

---

## 1. What exists today

### 1.1 Live data (`mslab-dev`, read-only check 2026-11-27)

| Data | Rows |
|---|---|
| Staff accounts (`admin_profiles`) | 4, **all Administrators** (no Gérant / Associé / other role assigned yet) |
| Business module (customers, products, sales, payments, expenses, journal, tasks, reports) | **0 everywhere** |
| Quotation requests / contact messages | 1 / 7 |
| Public catalogue: products / categories / services | 18 / 6 / 6 |
| Roles / permission keys | 11 / 30 |
| `erp_settings` / `document_sequences` / `tax_rates` / `departments` | 1 / 11 / 0 / 0 |

So the reorganisation puts no real business data at risk. Dashboards will honestly show `0` / "—" until the team records operations.

### 1.2 Routes (42 pages + 1 export route), current sidebar

| Current group | Route | Purpose | Backend |
|---|---|---|---|
| *(top)* | `/admin` | Website dashboard: new requests/messages, quick actions (add product, category, portfolio item, company info), site counts, recent requests/messages. Gérant/Associé are redirected to `/admin/business` | inline queries |
| **Gestion commerciale** | `/admin/business` | Business overview: period filter, revenue · collected · operating result · receivables, open orders, low stock, tasks, latest operations | `business_period_summary` RPC |
| | `/admin/business/journal` | Daily journal (activity types, timeline, comments, attachments) | RLS |
| | `/admin/business/sales` `/new` `/[id]` | Sales = orders: lines, totals, order status, payments, cancellation, history | RPCs |
| | `/admin/business/customers` `/new` `/[id]` | Customers with balances, notes, sales, payments, linked requests | RLS |
| | `/admin/business/products` `/new` `/[id]` | **Internal** products / materials / services, stock, costs, movement form | RLS + stock RPCs |
| | `/admin/business/stock` | Stock ledger (all movements) | append-only ledger |
| | `/admin/business/expenses` `/[id]` | Expenses, stock purchases, investments, receipts, void | RPCs |
| | `/admin/business/tasks` `/[id]` | Tasks (assign, status, comments) | RLS |
| | `/admin/business/closing`, `/reports` `/[id]` | Day closing, frozen daily reports, corrections, comments | RPCs |
| | `/admin/business/analytics` | Trend, ageing, margins by product, expenses by category, stock value, customer activity | `business_analytics` RPC |
| | `/admin/business/settings` | Product & expense categories, suppliers | RLS |
| | `/admin/business/team` | Staff list, role assignment, attach invited account | Phase 0 RPCs |
| | `/admin/business/export/[kind]` | CSV exports | — |
| **Demandes** | `/admin/quotations` `/[id]` | Incoming **requests** (catalogue / custom / digital), status, files, brief | inline queries |
| | `/admin/inquiries` `/[id]` | Contact messages | inline queries |
| **Site web** | `/admin/products` `/new` `/[id]` | **Public** catalogue products (no prices) | inline queries |
| | `/admin/categories` `/[id]` | Public catalogue categories | inline queries |
| | `/admin/services` `/new` `/[id]` | The 6 public service lines | inline queries |
| | `/admin/print-on-demand` (+ `/portfolio/[id]`, `/studio/[key]`) | Studio products/views/options, portfolio, production options | inline queries |
| **Paramètres** | `/admin/settings` | Public company information (`site_settings`, incl. legal facts) | RLS |
| *(shell)* | `/admin/notifications` + bell | Personal notification inbox | Phase 3 |
| *(auth)* | `/admin/login`, `/admin/mfa` | Password + mandatory TOTP (aal2) | Supabase Auth |

### 1.3 Security layering (good, keep)

`requireAdmin()` (active profile **and** MFA aal2) → `requirePermission()` / `authorize()` in pages and actions → RLS with `private.can()` → SECURITY DEFINER RPCs for every money/stock write, `client_key` idempotency, closed-day lock, audit trigger on every business table.

---

## 2. Findings

### 2.1 Duplicates and overlaps

| # | Finding | Impact |
|---|---|---|
| D1 | **Two dashboards**: `/admin` (website & requests) and `/admin/business` (business). Which one you land on depends on a redirect rule | The manager has no single "company situation" page |
| D2 | **Two "Produits"** in the menu: `/admin/products` (public catalogue presentation) and `/admin/business/products` (internal items with stock & cost), and **two sets of "Catégories"** (catalogue categories vs `business_categories`) | Confusing; nothing says which is which |
| D3 | **Two "Paramètres"**: `/admin/settings` (public site facts) and `/admin/business/settings` (which actually holds categories and suppliers, not settings). `erp_settings`, `document_sequences`, `tax_rates`, `departments` have **no screen at all** | Configuration scattered or missing |
| D4 | **Two order lifecycles**: `quotation_requests.status` (`accepted → in_production → ready → delivered`, used by public order tracking) and `business_sales.order_status` (`new → confirmed → in_production → ready → delivered`). A sale can link to its request (`quotation_request_id`) but statuses are **not synchronised** | Public tracking can show a stale status; staff update two places |
| D5 | The menu entry "Devis" (`/admin/quotations`) lists **requests**, not priced quotes. No priced quotation document exists | Terminology mismatch with the brief's "Quotations" |
| D6 | Customer identity is still copied into each request/message. `customer_id` exists on `quotation_requests` and `inquiries` but **no screen links or converts** a request into a customer | Duplicate customer records likely once activity starts |

### 2.2 Permissions (most important finding)

| # | Finding |
|---|---|
| P1 | **One permission, `business.read`, opens SELECT on every business table** (sales with amounts, payments, expenses, analytics, daily reports, `business-files` bucket). The Associé role holds it, so **any associate sees all financial information**. Hiding menus would not fix this: it must change in RLS |
| P2 | The roles *Commercial, Production, Stock & achats, Comptabilité* exist but hold **no business permission**. Assigning one today gives an almost empty admin |
| P3 | There is no "assigned to me" scope on orders (`business_sales` has no assignee), so an associate cannot be limited to their own orders |
| P4 | `audit.read` exists and `recent_activity()` / `audit_timeline()` RPCs exist, but there is **no activity-log screen** |
| P5 | Request/message pages call `requireAdmin()` only and rely on RLS (correct, but the page then renders empty instead of redirecting) |

### 2.3 Missing relationships / capabilities (vs. the brief)

| Brief item | Today | Gap |
|---|---|---|
| Orders: assigned associate, deadline, production details, internal comments, QC step | `business_sales` has `due_date` (payment), `notes`, events history | No assignee, no delivery deadline, no production spec, no comment thread, no `quality_check` status |
| Quotations (priced) | none | Not built (ERP Phase 3). Requests pipeline only |
| Invoices | none (`document_sequences` seeded only) | Not built; needs the accountant's rules (ERP decision D4: TVA, numbering, mentions) |
| Payments list | payments exist, shown per sale + CSV | No payments page (UI only, no DB change) |
| Leads / prospects | requests + messages; customers have no `stage` | Prospect stage missing on customers |
| Customer activity timeline | sales, payments, notes, linked requests on the profile | No unified timeline (can be built from existing rows + `audit_timeline`) |
| Stock: suppliers, purchase entries, materials vs finished | `item_type` product/material/service; purchases = expenses with `treatment = stock_purchase`; suppliers exist | Good enough; needs its own section instead of hiding under Expenses / Settings |
| Finance: gross margin | estimated margin per product in analytics (from recorded unit cost) | Show only where cost is recorded (already flagged "~"); **net profit is not computable** (no COGS for all lines, no depreciation/tax) → never shown |
| Daily operations per associate | journal entries with `responsible`, tasks, closing | No structured "my day" entry (quantities manufactured, problems); no comparison by associate/date |
| Social media & marketing | **nothing** (only social links in `site_settings`) | Entirely new module; generator needs an AI provider, publishing/performance need the Meta Graph API |
| Notification preferences, user preferences | language cookie only | No table |

### 2.4 Design / usability

| # | Finding |
|---|---|
| U1 | The admin **inherits the public website's design**: Jost brand font, 20 px card radius, pill buttons, 2xl–28 px page titles, `p-10` page padding, 4xl numbers on tiles, the teal brand colour as the active-menu fill. It reads like a website, not a work tool |
| U2 | No collapsible sidebar, no top bar with breadcrumbs / search / quick actions on desktop; the mobile menu is a `<details>` drop-down with ~20 items |
| U3 | Tables are good on phones (rows become cards) but have **no sorting and no pagination** (hard `limit 100/200`) |
| U4 | Missing building blocks: confirmation dialog (only `window.confirm`), side panel, toast (only inline `Notice`), activity timeline, KPI card, shared date-range picker (only the business period filter) |
| U5 | 19 admin pages build Supabase queries inline, against the CLAUDE.md rule "data access lives in `features/*/queries.ts`" |
| U6 | Two very large dictionaries (`admin/dictionary.ts` 1 782 lines, `business/dictionary.ts` 1 902 lines) with overlapping vocabulary |

---

## 3. Proposed information architecture

Principle: **one document per business fact, several views of it.** A sale *is* the order: Sales & Customers shows it commercially (amount, payment), Production shows the same row in its production lifecycle. No duplicate tables.

Legend: ✅ exists (move/rename only) · 🔀 merge · 🧩 UI to build on existing backend · 🛠 needs a migration · ⛔ not built: shown as "not available yet", never faked.

| # | Section | Pages (proposed route) | Source today | Status |
|---|---|---|---|---|
| 1 | **Vue d'ensemble** | `/admin` — role-aware home: today's revenue & sales, new orders, pending requests, in production, awaiting delivery, low stock, pending actions, recent activity; filters Today / Yesterday / 7 d / 30 d / custom | `/admin` + `/admin/business` | 🔀 (merges D1) |
| | | `/admin/notifications` | same | ✅ |
| 2 | **Ventes & clients** | Clients `/admin/sales/customers` (+ profile with timeline) | `/admin/business/customers` | ✅ + 🧩 timeline |
| | | Prospects & demandes `/admin/sales/requests` (catalogue / custom / digital) + link/convert to customer | `/admin/quotations` | ✅ + 🧩 link (D6) |
| | | Messages `/admin/sales/messages` | `/admin/inquiries` | ✅ |
| | | Ventes `/admin/sales/orders` (+ new, detail) | `/admin/business/sales` | ✅ |
| | | Paiements `/admin/sales/payments` | per-sale only | 🧩 |
| | | Devis chiffrés, Factures | — | ⛔ (ERP phases 3–4, decision D4) |
| 3 | **Production & commandes** | Board + list `/admin/production` with tabs: All · New / to confirm · Confirmed · In production · Quality control · Ready · Delivered · Cancelled | `business_sales.order_status` | 🧩 board; 🛠 QC status, assignee, deadline, production details, comments, request-status sync (D4, P3) |
| 4 | **Catalogue & offre** | Produits du catalogue `/admin/catalog/products`, Catégories `/admin/catalog/categories` | `/admin/products`, `/admin/categories` | ✅ |
| | | Services de production `/admin/catalog/services` | `/admin/services` | ✅ |
| | | Personnalisation (Studio, options, portfolio) `/admin/catalog/studio` | `/admin/print-on-demand` | ✅ |
| | | Solutions digitales (packages) | — | ⛔ (ERP Phase 2, decision D8) |
| | | Variants | public products have no variants; internal items are single SKUs | ⛔ (ERP Phase 2) |
| 5 | **Stock & achats** | Vue du stock `/admin/inventory` (filters: products · materials · low stock) + item detail | `/admin/business/products` | ✅ renamed "Articles" to end D2 |
| | | Mouvements `/admin/inventory/movements`, Ajustement (form) | `/admin/business/stock` | ✅ |
| | | Achats / entrées de stock `/admin/inventory/purchases` | expenses with `treatment = stock_purchase` | 🧩 filtered view, same rows |
| | | Fournisseurs `/admin/inventory/suppliers` | `/admin/business/settings` | ✅ moved |
| 6 | **Finance & rapports** | Synthèse `/admin/finance` (revenue · collected · outstanding · operating expenses · operating result · estimated gross margin where costs exist; definitions on screen) | overview + analytics | 🔀 |
| | | Dépenses `/admin/finance/expenses` | `/admin/business/expenses` | ✅ |
| | | Créances `/admin/finance/receivables` | analytics ageing + balances view | 🧩 |
| | | Analyses `/admin/finance/analytics` | `/admin/business/analytics` | ✅ |
| | | Rapports journaliers / mensuels `/admin/finance/reports` | `/admin/business/reports` (daily); monthly = analytics grouped by month + print | ✅ + 🧩 monthly |
| 7 | **Opérations quotidiennes** | Ma journée / Journal `/admin/operations` (quick entries: work done, production, sale, expense, problem, note) | `/admin/business/journal` | ✅ + 🛠 optional structured fields (qty, item) |
| | | Tâches `/admin/operations/tasks` | `/admin/business/tasks` | ✅ |
| | | Clôture du jour `/admin/operations/closing` | `/admin/business/closing` | ✅ |
| | | Revue (manager): compare dates & associates | — | 🧩 from journal + tasks + sales `created_by` |
| 8 | **Réseaux sociaux** | Calendrier, Brouillons, Publiés (manual tracking) | — | 🛠 new tables |
| | | Générateur de contenu | — | ⛔ needs an AI provider decision (key server-side) |
| | | Instagram / Facebook publishing & performance | — | ⛔ needs a Meta app, Graph API tokens, app review |
| 9 | **Équipe & accès** | Membres `/admin/team`, Rôles & permissions `/admin/team/roles`, Journal d'activité `/admin/team/activity`, Affectations (from orders/tasks) | `/admin/business/team`; audit RPCs | ✅ + 🧩 roles matrix, activity (P4) |
| 10 | **Paramètres** | Entreprise (public facts) `/admin/settings/company` | `/admin/settings` | ✅ |
| | | Configuration commerciale (categories, units, thresholds) `/admin/settings/business` | `/admin/business/settings` + `erp_settings` | ✅ + 🧩 |
| | | Numérotation des documents `/admin/settings/numbering` | `document_sequences` (no UI) | 🧩 |
| | | Notifications, préférences | — | 🛠 small table (later) |

**Old URLs**: every current `/admin/...` path gets a permanent redirect to its new address (notification e-mails link to `/admin/quotations?ref=…`), so nothing breaks.

---

## 4. Roles and backend permissions

> **Owner decision:** only two business roles are used — **Gérant** (1) and **Associé** (3). The extra roles below (Ventes, Production, Stock, Finance) stay unassigned; the matrix is kept because permissions are rows and can be granted later without code. The open point is the Associé's access to finance.

Target matrix (rows are DB permissions, enforced in RLS and RPCs, not only in the menu):

| Capability | Gérant / Admin | Associé (partner, remote) | Ventes | Production | Stock | Finance |
|---|---|---|---|---|---|---|
| Overview with money | ✓ | ✓ *(decision Q1)* | own sales | — | — | ✓ |
| Customers, requests, messages | ✓ | read | ✓ | — | — | read |
| Orders with amounts & payments | ✓ | read | ✓ | — | — | read |
| Orders, production view (no prices) | ✓ | read | read | **assigned + all read** | read | — |
| Stock & movements | ✓ | read | availability | consume / record | ✓ | valuation |
| Expenses, finance, analytics, reports | ✓ | read | — | — | — | ✓ |
| Journal / my day, tasks | ✓ | comment, assign | own | own | own | own |
| Team, roles, activity log | Admin | — | — | — | — | — |

Implementation (one reviewed migration, applied only after approval):

1. Split `business.read` into `business.ops.read` (products, stock, customers, tasks, journal), `business.sales.read` (orders with amounts, payments), `business.finance.read` (expenses, period summary money, analytics, report figures, receipts in `business-files`).
2. Production staff read orders through a SECURITY DEFINER RPC that returns **no money columns**, scoped to orders assigned to them (or all, with `business.production.read_all`).
3. Grant the existing *Commercial / Production / Stock & achats / Comptabilité* roles their business permissions; existing Administrator accounts are unaffected.
4. RLS tests per persona (rolled back), as in Phases 1–3.

---

## 5. Admin design system (separate from the public site)

Scoped to the admin root layout (`data-surface="admin"`), so the public site is untouched.

| Token / rule | Admin value | Public site today |
|---|---|---|
| Font | system UI stack (Inter-like, no new package); Arabic: IBM Plex Arabic (already loaded) | Jost |
| Base size | 14 px UI, 13 px table cells, page title 20 px / 600 | 16 px, 28 px titles |
| Background / surface | `#f6f7f9` canvas, `#ffffff` surfaces, `#e4e7ec` borders | ivory / white bands |
| Radius | 6 px controls, 8 px panels; buttons not pills | 12 / 20 / 28 px, pills |
| Colour | neutral greys; MSLAB teal only for primary action, focus and active indicator (left bar, not a filled pill); status colours: grey (draft), blue (new), amber (waiting), green (done), red (problem) | brand teal everywhere |
| Shadows | none on panels; one subtle shadow for menus, dialogs, side panels | soft shadows |
| Density | 36 px controls, 40 px table rows (44 px touch targets on phones) | 44–56 px |
| Motion | none decorative; 120 ms for panel/dialog open only | animated catalogue |

Shell: collapsible sidebar (240 px ↔ 64 px icons, remembered per user) with the 10 groups, active bar indicator, user block at the bottom; top bar with breadcrumbs, global search (customers, orders, requests, items), quick-create menu (sale, expense, journal entry, task), notifications bell, account menu. Pages follow one template: title + one-line description + primary action → filters → data view → contextual actions.

Phones: bottom bar with 4 role-based shortcuts (e.g. associate: *Ma journée · Tâches · Commandes · Plus*; manager: *Accueil · Ventes · Production · Plus*) and a full-screen menu sheet; tables become record cards (already the case); forms single-column with sticky submit.

Phone pass (2026-12-10, owner: "really difficult to use on mobile"; audit of every admin page at 375 px, fixes checked at 360 / 375 / 768 / 1280 px): (1) fields use 16 px text on touch screens (`globals.css`), so iOS Safari no longer zooms into a field; disclosure rows (`summary`) are 44 px tall; (2) list filters fold behind one **Filtrer** button that counts the active filters (`components/admin/filter-panel.tsx`; search stays visible on Ventes; dates side by side), the custom period folds the same way and the quick periods scroll on one line (`period-filter.tsx`, `date-range.tsx` with `fold`), so the first results are on the first screen; (3) section tabs scroll the current tab into view and fade at the edge that hides more tabs, and are dropped on phone record pages (the back link leads to the list); (4) long forms keep their save button in a bar stuck to the bottom of the screen, above the phone menu bar (`admin-form.tsx`), and translations (AR/EN) fold behind one "Traductions · n/2" row on phones (`fields.tsx`); (5) finance analytics no longer overflows sideways; the team permission grid becomes one block per role on phones; empty production columns no longer take 192 px each. Tablet and desktop layouts are unchanged except the sticky save bar on long forms.

Components (no new dependency; built on native `<dialog>`, URL search params and existing `combobox.tsx`): DataTable (server-side sort, filter, pagination via the URL), searchable select, StatusBadge (one tone map), DateRangePicker (generalised period filter), ConfirmDialog, SidePanel (record preview from a list), structured Form sections with progressive disclosure (`Advanced` exists), EmptyState, Skeletons sized like content, Toast (flash after redirect), ActivityTimeline, KpiCard (value + definition + comparison), Export button (existing CSV route).

---

## 6. Implementation plan (after approval)

| Step | Scope | DB change |
|---|---|---|
| 1 | Admin design tokens + shell (sidebar, top bar, breadcrumbs, mobile bottom bar) + shared components | none |
| 2 | Route reorganisation into the 10 sections with redirects; move inline queries into `features/*/queries.ts`; merge the two dashboards into the role-aware home; payments page; stock/purchases/suppliers section; settings pages for `erp_settings` and `document_sequences`; activity log page | none |
| 3 | ~~Permissions split~~ — not needed: Associés read finance by owner decision (§7); current grants already match | none |
| 4 | Orders/production: `quality_check` status, assignee, delivery deadline, production details, comments, request ↔ order status sync for public tracking; production board; associate home "my orders / my tasks / my day" | **migration B (approval)** |
| 5 | Customers: prospect stage, link/convert requests & messages, unified timeline; manager review of daily activity by associate/date | **migration C (small, approval)** |
| 6 | Social media: calendar, drafts, published log (manual) | **migration D (approval)**; generator & Meta integration only after decisions Q4 |
| 7 | QA: lint, types, unit, build, e2e for every route & permission, 360 / 768 / 1280 px, fr + ar (RTL) | — |

Not in this reorganisation: priced quotes, invoices, variants, digital service packages. They stay visible as "not available yet" entries only if the owner wants them in the menu (decision Q3).

---

## 7. Decisions

**Owner answers (2026-11-27):** the team has **two roles only — 1 Gérant and 3 Associés** (plus the technical Administrator role). URLs move to the new sections with permanent redirects. Unbuilt modules are hidden from the menu. Steps 1–2 approved; each migration still needs its own approval.

**Owner answer (2026-11-28): the Associés see financial figures, read-only.** This is exactly what the database already enforces: the Associé role holds `business.read` (SELECT on every business table) plus `business.journal.comment` and `business.tasks.assign`, and no write permission; every write goes through RLS / RPCs that check `*.manage`. **Migration A (permission split) is therefore not needed** for the two roles in use. It stays available if a staff role without finance access is ever created.

### Original questions

| # | Question | Recommendation |
|---|---|---|
| Q1 | Who are the "associés"? The current **Associé** role = partner who monitors remotely and sees everything; the brief's associates = staff who record work and must not see finance | Keep both: *Associé (partenaire)* with read access incl. finance, and operational roles (Ventes, Production, Stock) without finance |
| Q2 | Move URLs to the new sections (with redirects) or keep URLs and only regroup the menu | Move with permanent redirects (clear structure, nothing breaks) |
| Q3 | Show not-built modules (priced quotes, invoices, social publishing) in the menu with a "not available yet" status, or hide them until built | Hide from the menu; list them on a single "Roadmap" note in Settings |
| Q4 | Social media: manual calendar first, AI generator / Meta publishing later? | Yes: calendar + drafts first; the generator and Meta API need separate decisions (provider, keys, Meta app review) |
| Q5 | Approve migrations A–D one at a time on `mslab-dev` when each step is ready | Yes, as before |


---

## 8. Implementation log

### Steps 1–2 (2026-11-28) — no database change

| Area | What changed | Where |
|---|---|---|
| Admin design surface | `<html data-surface="admin">` overrides the semantic tokens only for the back office: neutral greys, canvas `#f5f6f8`, 6/8 px radii, Inter, 14 px UI text, tabular figures. The public site is untouched | `src/app/globals.css` (end), `src/app/admin/layout.tsx`, `src/lib/fonts.ts` (`inter`, `adminFontVariables`) |
| Admin buttons | Same API as `components/ui/button` (drop-in import swap) but sentence case, small radius, compact height, 44 px on touch screens | `src/components/admin/button.tsx` |
| Navigation model | 9 visible sections (social media hidden until built), entries filtered by permission, quick-create list, phone shortcuts per role | `src/features/admin/navigation.ts` |
| Shell | Collapsible sidebar (state in cookie `mslab-admin-sidebar`), account menu, top bar (FR / EN / ع language switch always visible from 640 px, breadcrumbs, search, quick create, notifications); on phones the switch heads the full-screen menu, phone bottom bar (Gérant: Accueil · Ventes · Production · Journal; Associé: Accueil · Tâches · Journal · Rapports) + full-screen menu (`<dialog>`) | `src/components/admin/shell.tsx`, `icons.tsx`, `src/app/admin/(panel)/layout.tsx` |
| Text | fr / en / ar for sections, shell and new pages (types force identical keys) | `src/features/admin/shell-dictionary.ts` |
| UI kit | Denser `AdminPageHeader`, `Panel` (+ `id` for `#new` anchors), `Table`, `FilterBar`, `Notice`, `EmptyState`; new `KpiCard`, `Tabs`, `RowList`, `SeeAll`, `DateRangeFilter` | `src/components/admin/ui.tsx`, `date-range.tsx` |
| Routes | Pages moved into the sections; every former URL answers a **308** to its new address (query kept) | `next.config.ts` → `redirects()` |
| Dashboard | `/admin` and `/admin/business` merged into one role-aware home (pending actions, my tasks, period KPIs, counters, recent operations, journal, low stock, latest requests); website-only members see the inbox | `src/app/admin/(panel)/page.tsx` |
| New pages (existing tables only) | Payments, Production board (by `order_status`), Purchases (expenses `stock_purchase`), Suppliers (moved out of settings), Finance summary (outflows by nature, receivables, explicit "net profit not calculated"), Activity log (`recent_activity()` RPC, `audit.read`), Numbering (sale sequence, `settings.company.manage`), global Search | `sales/payments`, `production`, `inventory/purchases`, `inventory/suppliers`, `finance`, `team/activity`, `settings/numbering`, `search` |
| Removed | Old sidebar component (replaced by the shell); `/admin/business` overview page (merged into `/admin`) | — |

Final route map:

| Section | Routes |
|---|---|
| Vue d'ensemble | `/admin`, `/admin/notifications`, `/admin/search` |
| Ventes & clients | `/admin/sales/customers`, `/admin/sales/requests`, `/admin/sales/messages`, `/admin/sales/orders`, `/admin/sales/payments` |
| Production | `/admin/production` |
| Stock & achats | `/admin/inventory` (+ `/items/new`, `/items/[id]`), `/admin/inventory/movements`, `/admin/inventory/purchases`, `/admin/inventory/suppliers` |
| Finance & rapports | `/admin/finance`, `/admin/finance/expenses`, `/admin/finance/analytics`, `/admin/finance/reports` |
| Opérations du jour | `/admin/operations` (journal), `/admin/operations/tasks`, `/admin/operations/closing` |
| Catalogue | `/admin/catalog/products`, `/admin/catalog/categories`, `/admin/catalog/services`, `/admin/catalog/studio` |
| Équipe & accès | `/admin/team`, `/admin/team/activity` |
| Paramètres | `/admin/settings/company`, `/admin/settings/business`, `/admin/settings/numbering` |
| CSV | `/admin/export/[kind]` |

Checks: `tsc`, ESLint, 171 unit tests, `next build`, Playwright `admin.spec.ts` (desktop + mobile: every new route redirects signed-out visitors to the login page; 9 former URLs answer 308 to the right address). Shell checked visually at 1366 px (expanded and collapsed), 1280 px (quick-create and account menus) and 375 px in Arabic (RTL, no horizontal overflow, bottom bar, full menu) on a temporary preview page that was then deleted.

**Not verified:** signed-in walkthrough of each page with real accounts (needs the owner's password + MFA; the signed-in Playwright tests were updated for the new shell and run with `E2E_ADMIN_EMAIL` / `E2E_ADMIN_PASSWORD`).

**Known, not caused by this change:** in `next dev`, routes behind `requireAdmin()` log "`Date.now()` while prerendering" — the Supabase session check compares token expiry with the clock while Next prefetches the route (`docs` → optimizing-prefetching). The production build passes. Fix candidate: mark the admin session read as request-time (`connection()`) in `features/admin/auth.ts`.

### Simplification (2026-11-28, owner feedback)

The owner found the first version overwhelming: the Gérant works with customers in front of him, so the
back office must let him record and move the workflow forward in a few taps. Nothing was deleted; the
navigation and the home page were reduced.

| Before | After |
|---|---|
| 9 sections, 27 menu entries | **6 entries** — Aujourd'hui · Ventes · Clients · Stock · Caisse · Journal — plus a folded **Plus** group (Site web · Équipe · Paramètres) |
| One menu entry per page | Related pages are **tabs** above the content (shell `SectionTabs`): Ventes = Ventes · Paiements · Suivi; Clients = Clients · Demandes · Messages; Stock = Articles · Mouvements · Achats · Fournisseurs; Caisse = Synthèse · Dépenses · Rapports · Analyses; Journal = Journal · Tâches · Clôture; Site web = Produits · Catégories · Services · Studio; Équipe = Membres · Journal d'activité; Paramètres = Entreprise · Catégories internes · Numérotation |
| Dashboard with period filter, 4 money KPIs, 6 counters, 5 panels | **Aujourd'hui**: up to 4 big actions (Nouvelle vente, Dépense, Client, Noter au journal — only those the member may do; Associé: Nouvelle tâche), today's 3 figures (ventes du jour, encaissé aujourd'hui, reste à encaisser), an **À faire** list of at most 5 non-zero lines (+ "Clôturer la journée") |
| Quick-create: 7 items | 5 (vente, dépense, client, journal, tâche) |
| Phone bar per role | Gérant: Aujourd'hui · Ventes · Stock · Journal; Associé: Aujourd'hui · Ventes · Caisse · Journal; then Plus |

Period figures, recent operations and low-stock lists remain on their own pages (Caisse › Synthèse,
Stock › Articles "stock bas", Journal). URLs did not change. Navigation model: `src/features/admin/navigation.ts`
(`NAV`, entries → tabs); text: `shell-dictionary.ts` (`entries`, `tabs`, `home`).

## 9. Audit — workflow connections (2026-11-28)

Method: followed the real chain *website request / message → customer → sale → production → delivery →
payment → stock → cash → daily journal* page by page and checked that each step leads to the next
without retyping anything. Every fix below uses existing tables and RPCs (no migration).

### Fixed

| # | Finding | Fix |
|---|---|---|
| A1 | A **request** page had no way to reach the business side: the backend could already pre-fill a customer (`?from_request`) and a sale (`?request=`), but no button led there | New **Client** panel on the request page: linked customer + "Nouvelle vente", or existing customers with the same e-mail/phone with a one-click **Lier** (no duplicate record), or "Créer le client" pre-filled; plus the list of **sales from this request** (`components/admin/business/customer-link-panel.tsx`) |
| A2 | A **message** could not be linked to a customer from its page (RPC supported it) | Same panel on the message page; "Créer le client" pre-fills from the message (`?from_inquiry=`, new) and links it |
| A3 | Tasks about an order or a customer were only visible in Journal › Tâches | **Tâches liées** panel on the order and customer pages; "+ Nouvelle tâche" opens the task form already attached (`?sale=` / `?customer=`) |
| A4 | The production board showed numbers and names, not the work | Board cards and stage lists show the order **contents** (`2 × T-shirt brodé`, no prices) |
| A5 | Suppliers were a dead-end list | Supplier names open their **purchases** (current year); purchases filter by supplier; supplier names in the purchases list filter too |
| A6 | Two different pages were both called "Produits", and two "Catégories" | Titles: **Produits du site / Catégories du site** (website catalogue) vs **Articles en stock** (internal stock), in fr/en/ar |
| A7 | Every admin page logged "`Date.now()` while prerendering" in dev | `features/admin/auth.ts` marks the session read as request-time (`connection()`); verified: no new errors on page loads |
| A8 | Unused UI components left from the first design | `Tile` and `Timeline` removed |

### Still open (needs a decision or a migration)

| # | Finding | Proposed |
|---|---|---|
| O1 | Orders have no assignee, delivery deadline or quality-control step | Migration B (§6 step 4) |
| O2 | The website request status (public order tracking) is not updated when its sale moves forward | Migration B: trigger sale status → request status |
| O3 | Associés can comment but not write journal entries, though the brief wants associates to record their work | Owner decision; an administrator can grant `business.journal.write` to the Associé role in Équipe (no code) |
| O4 | Duplicate detection by phone only matches numbers stored without spaces | Normalise phone numbers on save (small migration or action change) |
| O5 | ~19 older pages still query Supabase inline (CLAUDE.md: data access in `features/*/queries.ts`) | Refactor gradually, page by page |
| O6 | No signed-in walkthrough yet (needs the owner's account + MFA) | Run `admin.spec.ts` with `E2E_ADMIN_EMAIL` / `E2E_ADMIN_PASSWORD`, then a manual pass |

Checks after the audit: `tsc`, ESLint, 175 unit tests, `next build`, Playwright `admin.spec.ts` (52 passed, 6 signed-in skipped).

## 10. Migration B — orders & production (**applied to mslab-dev 2026-11-28**, owner approval)

File: `supabase/migrations/20261130100000_orders_production.sql` (additive, 353 lines).

| Change | Detail |
|---|---|
| Quality-control step | `business_order_status` gains `quality_check` (after `in_production`) |
| Order assignment & planning | `business_sales.assigned_to` (member), `delivery_due` (date promised to the customer — distinct from the payment `due_date`), `production_notes` (what/how to produce); editable by `business.sales.manage` through the existing RLS update policy |
| Order comments | `business_sale_events.event_type` accepts `comment`; RPC `business_add_sale_comment(sale, note)` for the Gérant and the Associés (`business.journal.comment`), insert-only |
| Public tracking follows the order | trigger `business_sales_sync_request`: new/confirmed → request `accepted`; in_production/quality_check → `in_production`; ready → `ready`; delivered → `delivered`; cancelled → request untouched. Existing triggers then stamp the date and write the tracking history |
| Reports | `private.business_summary` and `business_analytics` copied byte-for-byte from phase 2/3 (generator script, diff = 1 line each) so "open orders" = every status except delivered/cancelled |

Pre-checks on `mslab-dev` (read-only, 2026-11-28): 0 sales; constraint name `business_sale_events_event_type_check` confirmed; live `business_summary` identical to the repo (md5); live `business_analytics` identical except SQL comments.

After approval: apply to `mslab-dev` → regenerate `database.types.ts` → app: QC column on the production board and labels (fr/en/ar), assignee / promised date / production notes form and comments on the order page, "Mes commandes" for the assignee on the home page → persona tests in rolled-back transactions (Gérant moves a request-linked sale ⇒ request status + tracking history; Associé comments but cannot assign; QC counted as open in summary and analytics).

**Applied 2026-11-28** (`orders_production`), types regenerated (22 lines, nullable RPC args kept). App: QC status (fr/en/ar), QC column on the board with responsible + promised date (late in red), order page **Production** panel (responsible, promised date, details) and internal comments, home "Commandes qui me sont confiées". Verified end-to-end with the DEMO workflow (`docs/DEMO_WORKFLOW.md`): request tracking new → accepted → in_production → ready, QC counted as open, comments in history.

## 11. Clarity pass — one word, one meaning (2026-11-29, owner request)

The owner found the relation between sections hard to follow. Audit of all 55 pages: the
structure was sound, the vocabulary was not — the same word named different things.

| Confusion | Change |
|---|---|
| "Produits" (website) vs "Articles" (stock) | tabs "Produits du site" / "Catégories du site"; both page descriptions say which one changes stock |
| "Journal" (day) vs "Journal d'activité" (audit) | menu entry "Journée" (tab "Journal du jour"); audit renamed "Historique des modifications" |
| "Catégories internes" vs website categories | "Catégories stock & dépenses", description points to the website ones |
| Closing in *Journal*, its reports in *Caisse* | "Rapports" tab moved next to "Clôture" in *Journée* (URL `/admin/finance/reports` kept) |
| Analytics titled "Rapports & analyses" | "Analyses" |
| Tabs repeating the entry name, "Suivi" used twice | "Toutes les ventes", "Fiches clients", "Production", "Demandes de devis", "Messages du site" |
| A stock purchase listed in Stock *and* Cash | kept (same row, two views); both descriptions say so |

Every list page description now says where its data comes from and goes (sale → stock,
production, payments; purchase → stock and expenses; closing → report). New "Comment tout
s'enchaîne" map (`components/admin/admin-map.tsx`): four circuits (sell, restock, money, day) as
clickable chains showing each page's menu location from `NAV`, plus a "don't mix up" list; top of
`/admin/guide`, linked from Today. No page, URL, permission or database object changed; fr/en/ar.

## 12. One way per job (2026-11-29, owner request: "no duplicates, nothing in the wrong place")

| Job | Before | Now |
|---|---|---|
| Sell | Vendre + full form with its own scanner + 2 menu entries | **Vendre** (Today, Nouveau, Sales header). Full form = "Formulaire détaillé" link, Production and website requests; no scanner |
| Receive a delivery | Recevoir + `/inventory/purchases/new` + scanner in the expense form + Ajouter "delivery bought" | **Recevoir**. Page removed (redirect), expense form without scanner, Ajouter = stock already owned only |
| Add items | "Ajouter" tab + "Nouvel article" button | Button **Ajouter des articles** on Stock › Articles (scan / Excel); detailed item form behind "Formulaire détaillé" |
| Labels | "Étiquettes" tab | Button on Stock › Articles (+ item page, + after a delivery) |
| Stock tabs | 6 | 4: Articles, Mouvements, Achats, Fournisseurs (`also` keeps the right tab lit on Ajouter, Étiquettes, Recevoir, Vendre) |
| Nouveau menu | 7 entries | 6: Vendre, Recevoir une livraison, Dépense, Client, Journal, Tâche |
| Page texts | 2–3 sentences | one short sentence; relations live in the guide's map |
| Guide | selling and stock explained twice | one short version each |

## 13. Shorter screens (2026-12-03, owner request: "clear, simple, adds value")

Audit of all record and list pages, from the counter (Gérant) and remote (Associé) point of view.
Rule applied: what is used every day stays open; what is occasional is folded (`Fold` in
`components/admin/ui.tsx`, `HashFold` for "+ New …" forms that open from `#new` links); exact
duplicates are removed. No page, URL, permission or database object removed.

| Where | Change |
|---|---|
| CSV exports | were in 7 page headers + 5 Analyses sections + an Analyses panel → **one place**: Analyses → "Exports CSV" (header link jumps there) |
| Synthèse | "Aller plus loin" links removed (they repeated the menu) |
| Clients | always-open "Ajout rapide" form removed → one "Nouveau client" button; customer form shows 4 fields, the rest under "Plus d'informations" |
| Customer record | contact details always visible (tap to call / mail), edit form folded |
| Dépenses, Tâches | "new" form folded under one line above the list; opens from "Nouveau" (`#new`) |
| Sale record | status + production = one "Suivi de la commande" section; production hidden for a delivered sale with nothing to follow; notes and "Annuler la vente" folded |
| Expense / task records | edit form folded; "Annuler la dépense" folded (danger) |
| Request / message | "Informations techniques" folded |
| Day report | corrections history shown only when it exists, folded; "Corriger le rapport" folded |
| Équipe | permissions grid folded (reference) |
| Item record | unchanged on purpose: the open form is where prices are read |
| **Journal du jour** (owner: "no need") | page, tab, "Nouveau → Activité du journal", Today button, closing list and the journal-only counters (productions terminées, incidents) removed; `/admin/operations` redirects to Clôture. Journée = Tâches, Clôture, Rapports. The `business_activities` tables and older reports' timelines are kept (read-only, shown only when they hold data) — no database change |
