# MSLAB — Production database, backup and recovery plan (Phase 0)

_2026-12-06 · status: **proposal for owner review. Nothing in this plan has been executed.**
Every step that touches the live project, the Supabase organization, billing or GitHub secrets
needs the owner's explicit approval, step by step. Parent document:
`docs/MSLAB_STRATEGIC_ARCHITECTURE.md` (ADR-031)._

**Principle (owner, 2026-12-06):** orders, customers, creator earnings and financial records are
business-critical: reliability, backups and **tested** recovery are mandatory. **The production
database stays on the Supabase Free plan** (owner: "no pro plan", 2026-12-06), so MSLAB's own
backups are the only safety net and must be built and tested as such.

**S5 answered (2026-12-06):** only financial **document files** must stay local (on an office
computer, by preference); the figures may stay in the cloud database. The off-site database backup
can therefore go to an encrypted EU cloud bucket (§5.3), and financial document files get their
own local safety net (§5.5).

---

## 1. Current state (read-only check, 2026-12-06)

| Fact | Value |
|---|---|
| Project | `mslab-dev`, ref `xccgcoznshndfquwsuwq`, region eu-west-3 (Paris), Postgres 17 |
| Plan | Supabase **Free**: no automatic backup, no point-in-time recovery, pauses after inactivity (kept awake by `supabase-keepalive.yml`) |
| Organization | Shared with the `hirely` project (active) and an old inactive project |
| Role in practice | **It is production.** www.mslab.ma, the admin, the shop and the creator area all use it |
| Database size | 19 MB |
| Schemas holding MSLAB data | `public`, `private`, `audit`, plus Supabase-managed `auth` and `storage` |
| Auth | 4 users (staff), 3 MFA factors. No creator accounts yet |
| Storage | `custom-uploads` 33 files (6.5 MB), `business-files` 1 file. `catalog` and `creator-files` empty |
| Business data | 1 order (shop), 1 customer, 2 stock items, 10 shop products, 4 prices |
| Migration history | 38 rows recorded remotely vs 37 files in `supabase/migrations`; several names and versions differ (known drift) |
| Extensions | `supabase_vault` installed, 0 secrets; no `pg_cron`, no `pg_net` |
| Settings outside the database | Auth configuration (sign-ups, OTP template, redirect URLs, MFA), Storage bucket settings, API keys, app environment variables |

---

## 2. The key decision: which project becomes production?

| | **A. Keep the current project as production (recommended)** | B. Create a new production project and move the data |
|---|---|---|
| What happens | Rename `mslab-dev` → `mslab-prod` (display name only). Development moves to a local Supabase stack | New project, schema from the repo, copy data, auth users, MFA factors and files, switch the app's URL and keys |
| Project URL and keys | **Unchanged**: no app change, no redeploy needed | All change: every environment and deployment updated |
| Staff accounts and MFA | Untouched | Must be moved inside `auth` tables (password hashes, TOTP secrets): possible, but the riskiest part of the move |
| Downtime | None | Writes frozen during the copy (shop closed) |
| Risk of losing or splitting data | Very low | Real: anything written to the old project after the copy is lost unless writes are frozen |
| Leftover development traces | Already cleaned on 2026-12-05 (demo and test rows removed); a check query confirms it (§4 step 1) | None |
| Migration drift | Reconciled in place (§4 step 5) | Disappears with the new history, but the copy must be checked table by table |

**Recommendation: A.** The data is already there and clean; only the name and the safety net are
wrong. B moves the most sensitive data (logins and MFA secrets) for no business gain.

**Development after the switch:** a **local Supabase stack in Docker** (already used for the
creator phases, with all migrations applied to an empty database), with synthetic data only. A
cloud staging project can be added later if needed; it is not needed for Phase 0.

---

## 3. Target setup

| Layer | Setup | Monthly cost (check the provider's pricing page on the day) |
|---|---|---|
| Production database | `mslab-prod` (current project, renamed), **Supabase Free**, in the existing organization | Free |
| Layer 1 backup | **Encrypted database dump twice a day** (night and midday, Morocco time) + **nightly copy of every Storage file**, to Cloudflare R2 (EU) | R2 free allowance (10 GB); GitHub Actions free minutes |
| Layer 2 backup | **Weekly copy of the latest encrypted dump pulled to the office computer** (and onto its external drive, §5.5): a copy outside every cloud provider | Free |
| Layer 3 backup | Manual snapshot **before every migration** and before any risky operation | Free |
| Keep-awake | `supabase-keepalive.yml` stays: Free projects pause after a period of inactivity | Free |
| Development | Local Supabase in Docker, migrations from the repo, synthetic data | Free |
| Monitoring | Uptime monitor on www.mslab.ma and `/admin/login`; Supabase usage e-mails; **backup-job failure e-mails** | Free tiers |

**What the Free plan does not give, and how it is covered:**

| Missing on Free | Consequence | Cover |
|---|---|---|
| No provider backup, no point-in-time recovery | If the project is damaged or deleted, only our copies exist | Layers 1–3, restore tested (§8) before anything else in Phase 0 is called done |
| Project pauses when inactive | Site and admin fail until it is resumed | Keep-awake workflow + uptime monitor |
| 1 GB Storage, 500 MB database | Design and print files (up to 15 MB each) fill Storage within months | Watch usage monthly; when Storage passes ~60 %, move creator files to Cloudflare R2 (ADR-031 G10) |
| Egress quota shared by the whole organization | Hirely's traffic counts against MSLAB's quota (same lesson as the Vercel block) | **Pause the `hirely` project** (decision 2026-11-28 already stops Hirely; paused projects use nothing) |
| No support, fair-use restrictions possible | A restriction could stop the API | Usage alerts; the off-site copy allows a restore into a new project if needed |

If the business later decides to pay, the first upgrade that buys the most safety is the Pro plan
(daily provider backups, no pausing, 100 GB storage). It is **not** part of this plan.

---

## 4. Steps (each one is approved separately)

| # | Step | Who | Touches production? | Rollback |
|---|---|---|---|---|
| 1 | **Pre-flight snapshot.** Full logical dump (`public`, `private`, `audit`, `auth`, `storage` metadata; roles; schema and data separately) + download of every Storage file + export of Auth/Storage settings into a checklist. Restore it into the local stack and compare row counts. Also run a query listing any `[DEMO]`/`[TEST]` rows still present | Claude runs, owner approves | **Read only** | Nothing to roll back |
| 2 | Rename the project to `mslab-prod` (Project settings → General) | Owner 🔒 | No (display name; ref, URL and keys unchanged) | Rename back |
| 3 | Pause the `hirely` project so it no longer shares the organization's quotas | Owner 🔒 | Not MSLAB's project | Restore it from the dashboard |
| 4 | Uptime monitor and Supabase usage e-mails switched on | Owner 🔒 | No | Turn off |
| 5 | **Reconcile the migration history.** (a) Build a database from the repo's migrations on the local stack; (b) diff its schema with production; (c) show the diff to the owner; (d) any real difference becomes a new migration file in the repo; (e) `supabase migration repair` aligns the history table so that `supabase db push` works from now on | Claude prepares, owner approves (d) and (e) separately | (e) writes **only** to `supabase_migrations.schema_migrations` | Step 1 snapshot; history rows can be re-marked |
| 6 | **Nightly off-site backup job** (GitHub Actions, §5.2). Secrets added by the owner | Claude writes the workflow, owner adds secrets 🔒 | Read only (dumps) | Disable the workflow |
| 7 | **First restore test** from the off-site copy into a fresh local stack, following §7. Result written into this document | Claude runs, owner checks staff login | No | — |
| 8 | Development rule from now on: every migration is tested on the local stack, shown to the owner with its rollback, snapshot taken (layer 3), then applied **from the repo with the CLI**, never typed in the SQL editor | Both | — | — |

Order: 1 → 2 → 3 → 4 can happen the same day; 5 and 6 after; 7 closes Phase 0's data part.
Nothing in steps 1–8 changes a single business row.

---

## 5. Backup design

### 5.1 What must be backed up, and how

| Item | In a database dump? | How it is covered |
|---|---|---|
| Business, creator, shop data (`public`, `private`, `audit`) | Yes | Layers 1, 2, 3 |
| Staff and creator logins, MFA factors (`auth`) | Yes, if the `auth` schema data is included | Layers 1, 2, 3. **Restoring logins and MFA is verified in the restore test, not assumed** |
| Storage file *list* (`storage.objects`) | Yes | Layers 1, 2 |
| Storage file *contents* (design files, uploads, receipts) | **No** | Nightly copy of every bucket through Supabase's S3-compatible endpoint (rclone), layer 1 |
| Auth settings, e-mail templates, redirect URLs, bucket limits, API settings | **No** | Written checklist `docs/SUPABASE_SETTINGS.md` (to create in step 1), updated whenever a setting changes |
| App environment variables and keys | No | Owner's password manager; list of names (never values) in `docs/DEPLOYMENT_RUNBOOK.md` |
| Code and migrations | — | GitHub (plus local clones) |

### 5.2 Backup job (layer 1, twice a day)

1. GitHub Actions, scheduled twice a day (night and midday, Morocco time), on a **separate, private repository** or this
   one with an environment that only the owner can edit.
2. `pg_dump` over the session pooler (IPv4) with a **dedicated read-only database role** created
   for backups (not the `postgres` password), custom format, schemas listed in §5.1.
3. Storage buckets copied with rclone (read-only S3 key).
4. Everything **encrypted before upload** with `age` using a public key. The **private key stays
   offline with the owner, in two places** (password manager + printed or USB copy in the office).
   Without it, the backups cannot be read: by an attacker, and also by us. That is the trade-off.
5. Upload to the off-site destination (§5.3). Retention: 30 daily + 12 monthly copies.
6. The job checks its own output (dump not empty, file count > 0, sizes in a plausible range) and
   **e-mails the owner on failure**. A silent backup failure is the most common way backups fail.

### 5.3 Where the off-site copy lives (S5 answered: files only)

**Cloudflare R2, EU jurisdiction bucket, encrypted before upload.** The figures may be held in the
cloud, and once the local document register replaces receipt uploads (ADR-031 §4.4), the Storage
copy no longer contains financial documents. The office computer also pulls the latest
encrypted dump once a week (layer 2, §3), so a copy exists outside every provider.

If the accountant later states a legal retention duty for some documents, a retention rule is
added to §5.4 and §5.5.

### 5.4 Personal data in backups

Backups contain customers' names, phones and addresses and, later, creators' payout details. They
are encrypted, kept in the EU or on site, retained 12 months at most (unless a legal duty requires
longer), and mentioned in the privacy policy and the CNDP declaration (ADR-031 §10).

### 5.5 Financial documents on the office computer (S5)

Sales invoices, supplier invoices and receipts, bank statements and annual statements live on the
office computer, not in the cloud. The database keeps each document's record and SHA-256
fingerprint (ADR-031 §4.4). The computer becomes the only home of these files, so:

| Measure | Detail |
|---|---|
| One folder structure | `MSLAB-Finance/<year>/<type>/` with file names that start with the back-office reference (e.g. `VTE-2027-00012`, expense number) |
| Second copy | External drive, refreshed **weekly** (built-in Windows File History or a scheduled copy), stored away from the computer |
| Check | Monthly: open a few files from the drive; the back office can compare fingerprints to detect a missing or altered file |
| Computer protection | Windows account with password, disk encryption (BitLocker if available), updates on |
| Optional | An encrypted copy in a cloud bucket with a key only the owner holds (unreadable by the provider) — the owner's choice, since the reason is preference |
| Not covered | Fire or theft taking computer and drive together, unless the drive is kept elsewhere or the optional encrypted copy exists |

---

## 6. Recovery objectives

| Objective | Target | Meaning |
|---|---|---|
| **RPO** (data we can lose) | **12 hours** (two dumps a day) | Orders or edits made since the last dump could be lost in the worst case. Mitigation: each new order triggers a staff e-mail (when e-mail is configured), which gives a paper trail to re-enter it. If order volume grows, add more dump runs per day before considering any paid option |
| **RTO** (time to be back) | **4 hours** | From the decision to restore until the site and the admin work again |

---

## 7. Recovery procedures

| Scenario | Procedure |
|---|---|
| A migration or a manual action damaged data | Stop writes if needed (shop: feature flag off). Restore the layer-3 snapshot or the latest dump **into the local stack** (or a temporary new project), extract the damaged rows, write them back through a reviewed script. Never restore a whole dump over production blindly: it loses everything written since that dump |
| Production project lost, deleted or account locked | Create a new project; restore the latest R2 dump (layer 1; the office copy if R2 is unavailable) (schema, then data, including `auth`); copy the Storage files back; re-apply the settings checklist; change the app's Supabase URL and keys; redeploy; check §8 list |
| A Storage file lost or overwritten | Copy it back from the R2 Storage copy (layer 1) |
| Leaked key or password | Rotate the key in Supabase; update the app and the backup job; check `audit.log` for what happened; restore only if data was altered |
| Supabase itself down | Nothing to restore; status page and wait. The site's public pages still render from cache; orders cannot be taken |

Each procedure gets a short runbook section in `docs/DEPLOYMENT_RUNBOOK.md` once tested.

---

## 8. Restore test protocol

Monthly for the first three months, then every quarter, and after any change to the backup job:

1. Take the latest **off-site** copy (not the provider's backup), decrypt it with the offline key.
2. Restore into a fresh local stack.
3. Compare row counts of every table with production (counts only; no data leaves the machine).
4. Sign in as a staff member **with MFA**; open an order with print files; download a file.
5. Record date, duration, result and problems in this document (§10).

A backup that has never been restored is not counted as a backup.

---

## 9. Approvals needed from the owner

| # | Approval |
|---|---|
| P1 | ✅ Approved 2026-12-06 — Option A (current project becomes production; development on the local stack) |
| P2 | ❌ Withdrawn by the owner 2026-12-06 ("no pro plan"): production stays on Supabase Free, no new organization |
| P3 | Backup destinations: encrypted Cloudflare R2 (EU) twice a day + weekly copy on the office computer |
| P3a | Pause the `hirely` project (shared organization quotas) |
| P3b | Office-computer measures for financial documents (§5.5): external drive, encryption, monthly check |
| P4 | Step 1 (read-only snapshot) |
| P5 | Step 5(d) and 5(e) after seeing the schema diff |
| P6 | Step 6 (backup job), with the owner adding the secrets and keeping the decryption key |

---

## 10. Log

| Date | Event | Result |
|---|---|---|
| 2026-12-06 | Plan written | Not executed |
| 2026-12-06 | S5 answered by the owner: financial document files only, office computer, preference | §5.3 and §5.5 updated |
| 2026-12-06 | **P1 and P2 approved by the owner** ("Yes, approve"): current project becomes production; dedicated "MSLAB" organization on Pro | Not executed |
| 2026-12-06 | **P2 withdrawn by the owner** ("no pro plan"), before any action | Plan rewritten for Supabase Free: own backups twice a day + weekly office copy, no organization change, keep-awake kept, pause `hirely`. P1 stands |
| 2026-12-06 | Checked in Supabase docs | Pro: daily backups, 7 days, Storage files **not** included; deleting a project deletes its backups; PITR ≈ 100 USD/month and needs a Small compute add-on; Pro ≈ 25 USD/month with 10 USD compute credits covering one Micro project; card payment in USD only |
