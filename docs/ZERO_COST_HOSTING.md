# Zero-cost hosting guide (MSLAB, and the CRM as a future SaaS)

> Written 2026-12-05. Goal: run MSLAB, and later a few pilot companies on the back office, for
> **0 per month**. When paying customers arrive, their subscriptions pay for the upgrades in §9.
>
> This guide builds on what already exists. It does not replace it:
> - `docs/SELF_HOSTING.md` and `scripts/deploy-cloud-run.sh` cover the Docker image and Cloud Run
>   deploy. **They are on branch `fix/cpu-usage`** (worktree `_hotfix/mslab`) until merged.
> - `docs/DEPLOYMENT_RUNBOOK.md` covers migrations, rollback and the manual backups (§7).
> - `.github/workflows/supabase-keepalive.yml` keeps the free database awake.
>
> 🔒 = owner action: an account, a card, a secret, a DNS change. Nothing here does it automatically.
> Free-tier limits change. Check each provider's pricing page on the day you sign up.

---

## 0. The rules of "0 from your pocket"

1. **A card on file is not a payment.** Google Cloud and Cloudflare R2 ask for a card even for their
   free tier. You pay nothing as long as you stay inside the limits in §8.
2. **A budget is an alert, not a cap.** Google will not stop the service when the free tier runs out.
   It bills, and the budget only e-mails you. So set alerts at **1 €** and react the same day.
3. **Never share a quota with another project.** The 2026-11-28 Vercel suspension came from Hirely.
   Every account below is for MSLAB only.
4. **No backups = not sellable.** Free Supabase has no backups. §4 is the one section you may not skip
   before a company other than MSLAB trusts you with its data.
5. **Vercel Hobby is excluded.** Its terms are non-commercial, and a paid subscription product is commercial.

---

## 1. The architecture

```
                    visitors / staff (browser, phone scanner)
                                   │  HTTPS
                                   ▼
                     www.mslab.ma  (DNS at Nindohost)
                                   │
                                   ▼
          Google Cloud Run · europe-west1 · Docker image · 1 instance max
          (Next.js 16 standalone server — public site + /admin CRM)
                                   │  HTTPS (supabase-js)
                                   ▼
          Supabase Free · eu-west-3 (Paris)
          Postgres + Auth + Storage (catalog, custom-uploads, business-files, creator-files)
                                   │
                                   │  every night (GitHub Actions)
                                   ▼
          Cloudflare R2 · EU jurisdiction bucket
          encrypted database dumps + copy of the Storage files, kept 30 days

   Side services: Better Stack (uptime alerts) · Resend (e-mails) · GitHub (code, CI, cron)
```

| Piece | Provider | Free allowance (Dec 2026, verify) | Card needed |
|---|---|---|---|
| App server | Google Cloud Run, request-based billing | 2M requests, 180,000 vCPU-seconds, 360,000 GiB-seconds per month | Yes 🔒 |
| Image registry | Google Artifact Registry | 0.5 GB (cleanup policy keeps 3 images) | same account |
| Database, login, files | Supabase Free | 500 MB database, 1 GB storage, 5 GB egress, 50,000 monthly active users, **2 active projects per organization** | No |
| Backups | Cloudflare R2 | 10 GB stored, no egress fees | Yes 🔒 |
| Backup runner | GitHub Actions | 2,000 min/month on a private repo (a backup takes ~2 min) | No |
| Uptime alerts | Better Stack | 10 monitors, 3-minute checks, e-mail alerts | No |
| E-mails | Resend (the only provider `src/lib/email.ts` supports) | 3,000/month, 100/day | No |

---

## 2. Database: a real production project on Supabase Free 🔒

Today production probably runs on `mslab-dev` (PRODUCTION_READINESS **B4** is still open). The free
organization allows **2 active projects**, and both slots are used (`hirely`, `mslab-dev`).

1. **Free a slot.** Hirely is being stopped (decision 2026-11-28). Pause the `hirely` project in the
   Supabase dashboard (Project settings → General → Pause). It can be restored later. Or move Hirely to
   its own Supabase organization: separate quotas, same rule as §0.3.
2. **Create `mslab-prod`** in region **eu-west-3 (Paris)**, the same region as `mslab-dev`. Store the
   database password in your password manager.
3. **Apply the schema** from the repo, not by hand:
   ```bash
   npx supabase link --project-ref <prod-ref>
   npx supabase db push
   ```
4. **Configure Auth.** Under Authentication → URL configuration, set the Site URL `https://www.mslab.ma`
   and the redirect URLs. Enable MFA (TOTP), because the admin requires `aal2`.
5. **Set the app secrets** for this project, as described in `docs/DATABASE_SCHEMA.md`: the
   `FORM_SUBMISSION_KEY` hash in `private.app_config`.
6. **Keep it awake.** In GitHub → Settings → Secrets and variables → Actions → **Variables**, set
   `KEEPALIVE_SUPABASE_URL` and `KEEPALIVE_SUPABASE_PUBLISHABLE_KEY` for `mslab-prod`. The existing
   workflow then pings it daily. Free projects pause after about a week without traffic.
7. **Move the data**, if `mslab-dev` holds real customers, sales or stock:
   ```bash
   npx supabase db dump --db-url "<mslab-dev session pooler URL>" --data-only -f data.sql
   psql "<mslab-prod session pooler URL>" -f data.sql
   ```
   Then copy the Storage files (§4.6 shows how to sync buckets with rclone). Delete `data.sql`
   afterwards: it contains personal data (Loi 09-08).

> Keep files **out of the database**. Upload them to Storage and store only the path. The 500 MB limit
> then lasts years, because text rows are tiny.

---

## 3. App server: Google Cloud Run (free tier) 🔒

Everything is already written: follow **`docs/SELF_HOSTING.md` §7 on branch `fix/cpu-usage`**.
In short:

1. Install the Google Cloud CLI and run `gcloud auth login`.
2. Create the project `mslab-prod`. Link a billing account. Then **Billing → Budgets & alerts →
   budget 1 € with alerts at 50 / 90 / 100 %**.
3. Enable Run, Artifact Registry and Secret Manager. Create the `mslab` repository with the cleanup
   policy, and the `mslab-run` service account (SELF_HOSTING §7.1 step 3).
4. Put `FORM_SUBMISSION_KEY` and `IP_HASH_SALT` in Secret Manager (§7.1 step 4).
5. Deploy:
   ```bash
   export GCP_PROJECT_ID=<project-id>
   export NEXT_PUBLIC_SUPABASE_URL=https://<prod-ref>.supabase.co
   export NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_...
   bash scripts/deploy-cloud-run.sh
   ```
6. Test the `*.run.app` URL (SELF_HOSTING §5 step 3). **Only then** map the domain (§7.4). The TXT
   record and the A/CNAME records at Nindohost need your explicit approval.

**Why these settings keep it free:**
- `--min-instances 0`: nothing is billed when nobody is browsing. The first visit after a quiet period
  waits a few seconds for a cold start.
- `--max-instances 1`: required anyway, because `updateTag()` only refreshes the cache of the instance
  that ran the admin action. It also stops a traffic spike or a bot from turning into a bill.
- `--cpu-throttling` (request-based billing): CPU is billed only while a request is being answered.
  180,000 vCPU-seconds is 50 hours of pure CPU per month. At ~100–300 ms per page, that's roughly
  0.6–1.8 million page views.

**Before merging:** `fix/cpu-usage` must be merged into the branch you deploy. The deploy must happen
**after** the pending migrations are on the production database (DEPLOYMENT_RUNBOOK §8).

---

## 4. Backups: encrypted, every night, to Cloudflare R2

### 4.0 Owner decision first 🔒

`DEPLOYMENT_RUNBOOK.md` §7 currently says the data dump must stay **outside CI**, because it contains
customer personal data. Two compliant options:

| Option | How | Trade-off |
|---|---|---|
| **A. GitHub Actions + encryption** (recommended) | The runner dumps, encrypts the dump with your **public** `age` key, and uploads only ciphertext. The decryption key never leaves you. | Plaintext exists for ~1 min on a disposable GitHub runner. The runbook rule must be updated to "outside CI **unless encrypted before upload**". |
| **B. Your own PC** (Windows Task Scheduler) | The same script runs nightly on your machine. | Runs only when the PC is on. If the PC is lost, so are the unsynced copies. |

The steps below are option A. For option B, run the same commands from a scheduled PowerShell task.

### 4.1 Create the R2 bucket 🔒

1. In the Cloudflare dashboard, go to R2 and add a payment method (0 charged under 10 GB).
2. **Create bucket** `mslab-backups`, **Jurisdiction: European Union**.
3. Under Bucket → Settings → **Object lifecycle rules**, delete objects older than **30 days**. That
   gives about 30 nightly copies and stays far under 10 GB.
4. Under R2 → **Manage API tokens** → Create token, choose *Object Read & Write*, restricted to
   `mslab-backups`. Note the Access Key ID, Secret Access Key and the account endpoint
   `https://<account-id>.eu.r2.cloudflarestorage.com`.

### 4.2 Create your encryption key (once, on your PC) 🔒

Install [age](https://github.com/FiloSottile/age), using `winget install FiloSottile.age` on Windows. Then:

```powershell
age-keygen -o mslab-backup-key.txt
```

- The file holds the **private key**. Store it in your password manager **and** on a USB drive.
  Without it no backup can be restored, and nobody (not even you) can recover it.
- The line starting with `# public key: age1…` is the **public key**. Only that goes to GitHub.

### 4.3 Get the database connection string

Supabase → Project → **Connect** → **Session pooler** (port 5432, IPv4). Use the pooler, not the
"Direct connection": GitHub runners have no IPv6, and the direct host is IPv6-only on the free plan.

For Storage, open Project settings → **Storage → S3 connection**. Note the endpoint and region, and
create an S3 access key.

### 4.4 GitHub secrets 🔒

Repository → Settings → Secrets and variables → Actions → **Secrets**:

| Secret | Value |
|---|---|
| `BACKUP_DB_URL` | the session pooler URL with the password |
| `BACKUP_AGE_RECIPIENT` | your `age1…` public key |
| `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_ENDPOINT` | from §4.1 |
| `SUPABASE_S3_ENDPOINT`, `SUPABASE_S3_REGION`, `SUPABASE_S3_KEY_ID`, `SUPABASE_S3_SECRET` | from §4.3 |

### 4.5 The workflow: `.github/workflows/backup.yml`

```yaml
# Nightly encrypted backup of the production database + Storage to Cloudflare R2.
# docs/ZERO_COST_HOSTING.md §4. Only ciphertext leaves the runner; the age private key is offline.
name: Nightly backup

on:
  schedule:
    - cron: "40 2 * * *"   # 02:40 UTC every day
  workflow_dispatch:

permissions:
  contents: read

concurrency:
  group: backup
  cancel-in-progress: false

jobs:
  backup:
    runs-on: ubuntu-latest
    timeout-minutes: 20
    env:
      DB_URL: ${{ secrets.BACKUP_DB_URL }}
      AGE_RECIPIENT: ${{ secrets.BACKUP_AGE_RECIPIENT }}
      RCLONE_CONFIG_R2_TYPE: s3
      RCLONE_CONFIG_R2_PROVIDER: Cloudflare
      RCLONE_CONFIG_R2_ACCESS_KEY_ID: ${{ secrets.R2_ACCESS_KEY_ID }}
      RCLONE_CONFIG_R2_SECRET_ACCESS_KEY: ${{ secrets.R2_SECRET_ACCESS_KEY }}
      RCLONE_CONFIG_R2_ENDPOINT: ${{ secrets.R2_ENDPOINT }}
      RCLONE_CONFIG_SB_TYPE: s3
      RCLONE_CONFIG_SB_PROVIDER: Other
      RCLONE_CONFIG_SB_ACCESS_KEY_ID: ${{ secrets.SUPABASE_S3_KEY_ID }}
      RCLONE_CONFIG_SB_SECRET_ACCESS_KEY: ${{ secrets.SUPABASE_S3_SECRET }}
      RCLONE_CONFIG_SB_ENDPOINT: ${{ secrets.SUPABASE_S3_ENDPOINT }}
      RCLONE_CONFIG_SB_REGION: ${{ secrets.SUPABASE_S3_REGION }}
    steps:
      - uses: actions/checkout@v4

      - name: Install tools
        run: |
          sudo apt-get update -qq
          sudo apt-get install -y -qq age
          curl -fsSL https://rclone.org/install.sh | sudo bash

      - name: Dump database (schema + data), encrypt
        run: |
          set -euo pipefail
          stamp=$(date -u +%Y-%m-%d)
          mkdir -p out
          # supabase db dump runs a pg_dump that matches the server version (via Docker).
          npx --yes supabase db dump --db-url "$DB_URL" -f out/schema.sql
          npx --yes supabase db dump --db-url "$DB_URL" --data-only --use-copy -f out/data.sql
          tar -czf - -C out schema.sql data.sql | age -r "$AGE_RECIPIENT" > "db-$stamp.tar.gz.age"
          rm -rf out
          echo "STAMP=$stamp" >> "$GITHUB_ENV"

      - name: Upload database dump
        run: rclone copy "db-$STAMP.tar.gz.age" "r2:mslab-backups/db/" --s3-no-check-bucket

      - name: Copy Storage files (encrypted)
        run: |
          set -euo pipefail
          mkdir -p files
          for bucket in $(rclone lsf sb: --dirs-only | tr -d '/'); do
            rclone copy "sb:$bucket" "files/$bucket"
          done
          tar -czf - files | age -r "$AGE_RECIPIENT" > "files-$STAMP.tar.gz.age"
          rm -rf files
          rclone copy "files-$STAMP.tar.gz.age" "r2:mslab-backups/files/" --s3-no-check-bucket

      - name: Fail loudly if nothing was written
        run: |
          rclone lsl "r2:mslab-backups/db/" | grep -q "db-$STAMP" || { echo "::error::Backup missing"; exit 1; }
```

Notes:
- **A failed run e-mails you.** GitHub notifies the person who last edited the workflow's schedule,
  so commit this file from your own account. Don't mute Actions notifications.
- **Storage is copied whole every night.** That's fine while all buckets together stay under a few
  hundred MB. If they grow, run the files step weekly, or switch to an rclone `crypt` remote, which
  syncs only changed files and keeps them encrypted.
- GitHub **disables scheduled workflows after 60 days without repository activity**. If you stop
  committing for two months, re-enable it in the Actions tab. Better Stack (§5) can watch for that.

### 4.6 Restore drill: do it once now, then every 3 months

A backup you have never restored is a hope, not a backup.

```powershell
rclone copy r2:mslab-backups/db/db-YYYY-MM-DD.tar.gz.age .
age -d -i mslab-backup-key.txt -o db.tar.gz db-YYYY-MM-DD.tar.gz.age
tar -xzf db.tar.gz
```

Use `-o` rather than a pipe: Windows PowerShell 5.1 treats piped output as text and corrupts binary data.

Then create a scratch Supabase project (pause `mslab-dev` for the hour if both slots are used) and run:

```powershell
psql "<scratch session pooler URL>" -f schema.sql
psql "<scratch session pooler URL>" -f data.sql
```

Open a few tables, check the row counts against production, delete the scratch project, and **delete
the decrypted files**.

---

## 5. Monitoring and alerts (free)

| What | Where | Setting |
|---|---|---|
| Site down | Better Stack → Monitors | `https://www.mslab.ma/fr` every 3 min, plus `/admin/login`. E-mail + mobile app push. |
| Database paused | existing `supabase-keepalive.yml` | Fails, and so e-mails you, if Supabase answers anything other than 200. |
| Backup missing | GitHub e-mail on failed run | Keep notifications on for Actions. |
| Spending | Google Cloud budget 1 € (§3) | 50 / 90 / 100 % alerts. |
| Free limits | Supabase → Organization → **Usage**, Cloudflare R2 → Metrics | Check monthly (§10). |

Optional: Sentry's free *Developer* plan (5,000 errors/month) for server errors. This is a code change
(`@sentry/nextjs`), so plan it as a separate task.

---

## 6. E-mails (free)

`src/lib/email.ts` supports **Resend** only.

1. 🔒 Create a Resend account and add the domain `mslab.ma`. Resend gives SPF/DKIM records to add at
   Nindohost: a DNS change, so it needs your approval.
2. Store the API key in Secret Manager as `mslab-email-provider-api-key` (SELF_HOSTING §7).
3. Redeploy with:
   ```bash
   EMAIL_PROVIDER=resend EMAIL_FROM="MSLAB <no-reply@mslab.ma>" INQUIRY_NOTIFICATION_TO=<you> bash scripts/deploy-cloud-run.sh
   ```

The free tier is 100 e-mails/day and 3,000/month. That's enough for notifications and invitations,
not for newsletters.

---

## 7. Optional: Cloudflare in front

Cloudflare's free plan adds a CDN, DDoS protection and analytics. **It requires moving the nameservers
from Nindohost to Cloudflare**: a DNS change that needs your approval, and the whole zone must be
copied first (mail records included).

- Records that point at Cloud Run (`ghs.googlehosted.com`, the apex A/AAAA) must stay
  **DNS only (grey cloud)**. Google issues and renews the certificate itself and needs to see the
  traffic directly.
- Worth it later, when bots or traffic spikes start eating the Cloud Run free tier. Not needed on day one.

---

## 8. Limits: what holds at 0, and the warning signs

| Resource | Free limit | Warning level | What fills it |
|---|---|---|---|
| Supabase database | 500 MB | **400 MB** | audit log, activity journal, sale items. Text only, slow growth. |
| Supabase Storage | 1 GB | **800 MB** | print files, creator designs, photos |
| Supabase egress | 5 GB/month | **4 GB** | images served from Storage (the Next image optimizer caches them) |
| Cloud Run CPU | 180,000 vCPU-s/month | **150,000** | page renders, image optimization, bots |
| Cloud Run requests | 2M/month | **1.6M** | visitors + crawlers |
| R2 | 10 GB | **8 GB** | 30 nightly copies; shorten retention if needed |
| Resend | 100/day | frequent hits | each form + each notification |

**Realistic capacity at 0:** MSLAB plus roughly **5–20 small pilot companies** on the back office,
assuming files go to Storage and the public site stays cached. One Cloud Run instance (1 vCPU,
80 concurrent requests) is never the bottleneck at this size. The free quotas are.

**What 0 cannot give you:**
- **No uptime guarantee (SLA).** One region, one instance, cold starts after idle.
- **No point-in-time restore.** At worst you lose up to 24 h of data: everything since last night's backup.
- **No horizontal scaling** until the cache is shared between instances (§9).

Tell pilot companies this plainly. It is fair for a pilot, not for a contract.

---

## 9. When to pay: from revenue only

| Trigger | Upgrade | Approx. cost | Who pays |
|---|---|---|---|
| **First paying company** | Supabase **Pro**: daily backups, no pause, 8 GB database, more egress | ~25 $/month (~250 MAD) | subscription #1 |
| Any warning level in §8 reached | the matching Pro allowance | included in Pro | — |
| A customer needs "lose less than 24 h" | Supabase PITR add-on | from ~100 $/month | only with enough subscriptions |
| Cold starts annoy staff | Cloud Run `--min-instances 1` | ~10–15 €/month | subscriptions |
| More than 1 instance needed | shared cache handler (Redis) for `updateTag()`, then `--max-instances` > 1 | Upstash free tier first | code change first |
| A contract demands an SLA | Supabase Team / Enterprise | expensive | the contract |

Rule: **infrastructure never exceeds ~10 % of monthly revenue**, and nothing is bought before the
money for it has come in.

---

## 10. Monthly 10-minute checklist

- [ ] Supabase → Usage: database, storage and egress under the warning levels in §8
- [ ] Google Cloud → Billing: 0.00 € this month, no budget alert
- [ ] R2 → `mslab-backups/db/`: one file per night, the latest is from last night
- [ ] Better Stack: uptime for the month, and any incidents explained
- [ ] GitHub Actions: both scheduled workflows are still enabled and green
- [ ] Every 3 months: restore drill (§4.6)

---

## 11. Order of execution

1. §2 Supabase production project (free the slot, create, push schema, keep-alive)
2. §4 Backups (owner decision §4.0 first) and **one restore drill**
3. §3 Cloud Run deploy and test on `run.app`, then the DNS cutover with approval
4. §5 Monitoring
5. §6 E-mails
6. §7 Cloudflare, only when needed
