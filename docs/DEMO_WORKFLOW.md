# MSLAB admin — DEMO workflow (mslab-dev only)

A complete, realistic story loaded in **mslab-dev** so the team can click through the back office and
see how one order travels through every module. Everything was created through the same business
functions the admin uses (stock ledger, payments, closing, notifications, public tracking), so what
you see is exactly what real use produces. Every demo record is marked **[DEMO]**.

| File | Purpose |
|---|---|
| `supabase/demo/demo_seed.sql` | Loads the story (refuses to run twice) |
| `supabase/demo/demo_verify.sql` | Read-only check of every figure below |
| `supabase/demo/demo_cleanup.sql` | Removes all [DEMO] rows, reopens the demo's closed day, rewinds the sale counter |

Loaded on **28 Nov 2026** as the company account (stemslabsarl), which therefore appears as the author
of the demo operations. "D-2" = 26 Nov, "D-1" = 27 Nov, "Today" = 28 Nov.

---

## 1. The story in one picture

```
Website request ──► Customer ──► Sale (+ deposit) ──► Production ──► Quality control ──► Ready ──► (Delivery)
      │                │              │   │                │                │
      │                │              │   └─ stock −200    │                └─ public tracking: "ready"
      │                │              └─ cash +5 000       └─ journal, comments, task
      └─ public tracking follows the sale: new → accepted → in production → ready
Stock purchase (+300 T-shirts) ──► Stock ──► Low-stock alert (notebooks)
Day D-2 closed ──► frozen report (revenue, cash, charges) ──► day locked
```

## 2. Walkthrough — what to open and what you should see

Sign in to the admin (localhost or the dev deployment) with an administrator account.

| # | When | What happened | Open | You should see |
|---|---|---|---|---|
| 1 | D-2 09:12 | Youssef Alami (Atlas Events) asks for 200 embroidered T-shirts on the website | **Clients › Demandes** → the [DEMO] request | Status **Prête** (it followed the order), panel **Client**: linked to *[DEMO] Atlas Events*, list "Ventes issues de cette demande" with VTE-2026-00001 |
| 2 | D-2 10:00 | The Gérant creates the customer from the request (pre-filled) and links it | **Clients › Clients** → *[DEMO] Atlas Events* | Profile with the sale, the 5 000 MAD payment, balance **8 600 MAD**, the linked request, the related task |
| 3 | D-2 10:30 | 300 blank T-shirts bought from *[DEMO] Textiles du Souss* (7 500 MAD, transfer) | **Stock › Achats** · **Stock › Fournisseurs** | The purchase; clicking the supplier filters its purchases |
| 4 | D-2 11:30 | Sale: 200 T-shirts × 60 + embroidery 200 × 8 = **13 600 MAD**, deposit **5 000** | **Ventes › Ventes** → VTE-2026-00001 | Lines, payment, balance 8 600, status history, **Production** panel (responsible, promised **01 Dec**, sizes / colours) |
| 5 | D-2 | Order confirmed (proof approved) → in production | same order, **Historique** | created → payment → confirmed (with note) → in production |
| 6 | D-2 | Journal entries + electricity bill (450 MAD, cash) | **Journal** (go to 26 Nov) · **Caisse › Dépenses** | 2 entries; the bill as an *operating* charge, the T-shirt purchase as a *stock purchase* |
| 7 | D-2 19:00 | **Day closed** | **Caisse › Rapports** → 26 Nov | Frozen report: revenue **13 600**, collected **5 000**, operating charges **450**, stock purchase **7 500** (not a charge), operating result **13 150**. The day is locked |
| 8 | D-1 16:00 | Embroidery finished (journal) → **quality control** → 2 comments (3 pieces redone) → **ready** | **Ventes › Suivi** (board) · the order's history | Card in the **Prête à livrer** column with contents, responsible and date; history shows QC and both comments |
| 9 | D-1 | Task "call Atlas Events to fix the delivery", due today, high priority | **Journal › Tâches** · the order page "Tâches liées" | The task, attached to the order and the customer |
| 10 | Today | Walk-in customer buys 15 notebooks, pays 120 MAD cash | **Ventes › Paiements** · **Stock › Articles** | Payment in cash; *[DEMO] Cahier 96 pages* at **15** (threshold 20) → **stock bas** |
| 11 | Today | *[DEMO] École Al Amal* orders 500 flyers (300 MAD), to confirm | **Ventes › Suivi** → column **Nouvelle** | The order, promised 03 Dec, unpaid |
| 12 | Today | Atlas Events sends a contact message (badges) | **Clients › Messages** → the [DEMO] message | Panel **Client** suggests *[DEMO] Atlas Events* (same e-mail) with a **Lier** button — try it |
| 13 | Today | — | **Aujourd'hui** (home) | Ventes du jour **2 · 420 MAD**, encaissé **120**, reste à encaisser **8 900**; À faire: commandes qui me sont confiées (for the stemslabsarl account), 1 prête à livrer, 1 à confirmer, nouveau message, stock bas, ma tâche, clôturer la journée |
| 14 | — | Public order tracking | Public site › order tracking with the request reference + `contact@atlas-events.example` | Status **ready** with its history |

### Try it yourself (optional, still demo)

- Move VTE-2026-00001 to **Livrée** → the website request becomes *delivered*; record the 8 600 MAD balance → "reste à encaisser" drops.
- Confirm the school order → it moves column on the board.
- Close today from **Journal › Clôture** → today's report freezes (remember to clean up afterwards: the clean-up reopens only the demo's D-2 day; delete today's report too or simply leave it on dev).

## 3. Expected figures (checked by `demo_verify.sql`)

| Check | Expected |
|---|---|
| Sales | VTE-2026-00001 ready 13 600 / paid 5 000 / balance 8 600 · VTE-2026-00002 delivered 120 paid · VTE-2026-00003 new 300 unpaid |
| Request tracking history | new → accepted → in_production → ready |
| Stock | DEMO-0001 T-shirt **100** (min 50) · DEMO-0002 notebook **15** (min 20) |
| Movements | purchase +300 → sale −200 · initial +30 → sale −15 |
| Closed report D-2 | revenue 13 600 · collected 5 000 · operating 450 · stock purchase 7 500 · result 13 150 |
| Today | 2 sales · 420 revenue · 120 collected · 8 900 owed · open orders: new 1, ready 1 · low stock 1 · open tasks 1 |

Verified on 28 Nov 2026: all values above matched.

## 4. Remove the demo

Run `supabase/demo/demo_cleanup.sql` on mslab-dev (SQL editor, or ask Claude). Tested in a rolled-back
transaction: it removes every [DEMO] row, the demo report (day 26 Nov reopens), the 19 notifications
the demo sent to the other administrators, and rewinds the sale counter so the first real sale is
again VTE-2026-00001. It leaves everything else untouched (e.g. the real item "sas" PRD-0001).

Side effects that stay: the audit log keeps the history of the demo (insert-only by design) and the
website-request reference sequence keeps its gap (MSQ-2026-000065 was used by the demo).

**Never run these scripts on production.**
