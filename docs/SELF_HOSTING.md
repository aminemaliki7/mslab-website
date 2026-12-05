# Self-hosting MSLAB (independent of Vercel)

**Why this exists.** On 2026-11-28 the Vercel Hobby team that hosted MSLAB *and* Hirely was suspended for Fluid Active CPU. Hirely used ~93% of the function usage, and MSLAB went offline with it because the quota was shared. Owner decision: MSLAB must never again share hosting infrastructure or quotas with another business. Note also that Vercel's Hobby plan is for personal, non-commercial use, and MSLAB is a commercial site.

**Every step marked 🔒 is an owner action**: creating an account, paying, setting secrets, changing DNS. The repository never does these by itself.

## 1. What the app needs from its host

| Requirement | Why |
|---|---|
| Node 24 server (`next start` / standalone `server.js`), Docker image provided | Cache Components, Partial Prerendering, `proxy.ts`, image optimization and `after()` are all supported on a Node server (bundled Next 16.4 guide `02-guides/self-hosting.md`). |
| **Exactly one instance** | `updateTag()` from admin actions invalidates the cache **of the instance that ran the action only**. With two instances, the other one keeps serving the old catalog for up to a day (`cacheLife("days")`). Scaling out needs a shared `cacheHandlers` backend first. |
| CPU available after the response | Notification e-mails are sent in `after()` once the visitor already has the response. Platforms that freeze the CPU between requests (Cloud Run request-based billing) can drop them. |
| Graceful stop (SIGTERM, 10–30 s drain) | Next finishes in-flight requests and pending `after()` callbacks before exiting. |
| Bind `HOSTNAME=0.0.0.0` | Binding a specific IP (e.g. `127.0.0.1`) made `proxy.ts` rewrites resolve as *external* URLs in testing: `/fr/catalogue` 308-looped onto itself. The Dockerfile sets `0.0.0.0`. |
| TLS + HTTP→HTTPS at the edge | HSTS is sent by the app, so the certificate must be valid before DNS points at the host. |

## 2. Build and run

```bash
docker build -t mslab-website \
  --build-arg NEXT_PUBLIC_SITE_URL=https://www.mslab.ma \
  --build-arg NEXT_PUBLIC_SUPABASE_URL=https://<prod-ref>.supabase.co \
  --build-arg NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_... .
docker run -d --name mslab --restart unless-stopped --env-file prod.env -p 8080:8080 mslab-website
```

- `NEXT_PUBLIC_*` values are **build args**, because they are inlined into the bundle. `VERCEL_ENV=production` is set by the Dockerfile. Without it the site answers `noindex` and disables HSTS and analytics.
- `prod.env` 🔒 holds the **server-only** values, passed at run time, never baked into the image and never committed. Copy them from Vercel with `vercel env pull prod.env --environment=production`:
  - `FORM_SUBMISSION_KEY`, `IP_HASH_SALT`
  - `EMAIL_PROVIDER`, `EMAIL_PROVIDER_API_KEY`, `EMAIL_FROM`, `INQUIRY_NOTIFICATION_TO`
  - `TRUSTED_PROXY_HOPS` (see §3) and `NOTIFY_INLINE` (see `lib/after-response.ts`: `1` on hosts that throttle CPU after the response, such as Cloud Run)
- `.dockerignore` keeps every `.env*` file out of the build context.

## 3. Client IP and the form rate limit (`TRUSTED_PROXY_HOPS`)

The quote, contact and digital forms rate-limit by a hash of the visitor IP (`features/inquiries/client-ip.ts`).

- **On Vercel:** leave `TRUSTED_PROXY_HOPS` unset. The platform overwrites `x-forwarded-for`, so its first entry is the visitor.
- **Behind your own proxy:** set it to the number of proxies **you control** that *append* to `x-forwarded-for`. For example, `1` for Caddy or nginx using `$proxy_add_x_forwarded_for`. Otherwise a spammer can prepend fake addresses and dodge the limit.
- **Verify on the host:** send a request with `-H "X-Forwarded-For: 1.2.3.4"` and confirm that the address used is the real one, not `1.2.3.4`.

## 4. Host options (owner choice 🔒)

| Option | Fit | Watch out for |
|---|---|---|
| **Small EU VPS + Docker + Caddy** (auto-TLS) | Closest to `next start`: one persistent instance, `after()` and the file cache just work, no cold starts. Typically a few €/month. | You patch the OS and Docker; set up backups and monitoring. |
| **Google Cloud Run** | Free tier, managed TLS. | Set **max instances = 1** and **instance-based billing (CPU always allocated)**, or e-mails in `after()` can be lost. Scale-to-zero means cold starts and an empty cache after idle. Custom-domain mapping is not available in every region: check before choosing one. Needs a billing account. |
| Render / Railway / Fly.io / Koyeb (Docker PaaS) | Easy deploy from this Dockerfile. | Free tiers sleep or are capped; single instance only. |
| Cloudflare Workers (OpenNext) | ❌ Not recommended. | Per-request CPU limits and adapter support for Next 16.4 Cache Components are unproven for this app. |

## 5. DNS cutover (Nindohost) 🔒, only with explicit approval

Current records (2026-11-28): `mslab.ma` A → `216.198.79.1` (Vercel); `www.mslab.ma` → Vercel (resolves to `66.33.60.193`, `76.76.21.241`). Nameservers: `ns1–4.nindohost.net`.

1. Export or screenshot the current Nindohost zone. This is the rollback.
2. Lower the TTL of the `@` and `www` records to 300 s, then wait for the old TTL to expire.
3. Deploy to the new host and test it on its temporary URL:
   - pages in fr/ar/en, the catalogue and a product
   - `/fr/devis`, `/fr/contact`, `/fr/suivi-commande`
   - `/admin/login`, `/sitemap.xml`
   - `robots.txt` must **allow** indexing
   - response headers include `Strict-Transport-Security`
4. Point `www` (and the apex, or an apex→www redirect) at the new host. Wait for the certificate, then re-run step 3 on `https://www.mslab.ma`.
5. In Supabase → Authentication → URL configuration, check that the Site URL and redirect URLs list `https://www.mslab.ma`, then sign in to `/admin` once.
6. Rollback: restore the records saved in step 1.

## 6. Smoke test used to validate the image (2026-11-28, dev database)

With `Host: www.mslab.ma`, each route returned the expected status:

| Route | Result |
|---|---|
| `/` | 307 → `/fr` (relative `Location`) |
| `/fr`, `/ar`, `/en`, `/fr/catalogue`, `?page=2`, `/fr/devis`, `/fr/contact`, `/fr/suivi-commande`, `/fr/produits/cartes-de-visite`, `/sitemap.xml`, `/robots.txt`, `/admin/login`, `/admin` | 200 |
| Unknown product, `/fr/studio` (Studio switched off) | 404 |
| `/ar/catalog` | 308 → `/ar/catalogue` |
| `/_next/image` | 200 `image/webp` |

## 7. Chosen host: Google Cloud Run, free tier (owner decision 2026-11-28)

**Configuration and why.** `scripts/deploy-cloud-run.sh` applies all of it.

| Setting | Value | Reason |
|---|---|---|
| Region | `europe-west1` (Belgium) | Closest region with Cloud Run custom-domain mapping. Paris `europe-west9` has none. |
| Billing | request-based (`--cpu-throttling`) | Free tier: 180,000 vCPU-s, 360,000 GiB-s and 2M requests per month per billing account. Instance-based billing (240,000 vCPU-s free) would be used up by a single warm instance (~2.6M s/month). |
| Instances | `--min-instances 0 --max-instances 1` | One instance for consistent `updateTag()`. Scale to zero keeps it free; the first visit after idle waits for a cold start (`--cpu-boost` shortens it) and refills the cache. |
| Size | 1 vCPU, 1 GiB, concurrency 80, timeout 120 s | Node + sharp image optimization. |
| `NOTIFY_INLINE=1` | e-mails sent before the response | Request-based billing throttles the CPU after the response, so `after()` work could stall. See `lib/after-response.ts`. Production has no e-mail provider configured yet (2026-11-28), so this only matters once one is added. |
| `TRUSTED_PROXY_HOPS=1` | rate-limit IP = last `x-forwarded-for` entry | Community tests show Cloud Run keeps caller-supplied entries and appends the real caller IP. This is **not in Google's official docs**: if legitimate visitors ever see "too many requests", remove it with `gcloud run services update mslab-website --region europe-west1 --remove-env-vars TRUSTED_PROXY_HOPS`. |
| Secrets | Secret Manager: `mslab-form-submission-key`, `mslab-ip-hash-salt` (+ `mslab-email-provider-api-key` later) | Never in the image, never in shell history. |
| Runtime identity | service account `mslab-run@…` with only `secretmanager.secretAccessor` | The default compute account has Editor rights. |

Not free (budget alert covers them): outbound traffic beyond the free allowance, and Artifact Registry storage beyond 0.5 GB (`scripts/cloud-run-cleanup-policy.json` keeps the 3 latest images). **A budget is an alert, not a cap.**

### 7.1 One-time setup 🔒 (owner, Google Cloud console + Cloud SDK)

1. Install the Google Cloud CLI and run `gcloud auth login`.
2. Create a project (for example `mslab-prod`). Create or link a billing account. Then, in Billing → Budgets & alerts, create a budget of **1 €** with alerts at 50/90/100%.
3. Enable the APIs:
   ```bash
   gcloud config set project <PROJECT_ID>
   gcloud services enable run.googleapis.com artifactregistry.googleapis.com secretmanager.googleapis.com
   gcloud artifacts repositories create mslab --repository-format=docker --location=europe-west1
   gcloud artifacts repositories set-cleanup-policies mslab --location=europe-west1 --policy=scripts/cloud-run-cleanup-policy.json
   gcloud iam service-accounts create mslab-run --display-name="MSLAB website runtime"
   ```
4. Copy the two production secrets from Vercel **without printing them**, then delete the local file:
   ```bash
   vercel env pull prod.env --environment=production --yes
   for pair in FORM_SUBMISSION_KEY:mslab-form-submission-key IP_HASH_SALT:mslab-ip-hash-salt; do
     var=${pair%%:*}; secret=${pair#*:}
     grep "^${var}=" prod.env | cut -d= -f2- | tr -d '"\r\n' | gcloud secrets create "$secret" --data-file=-
     gcloud secrets add-iam-policy-binding "$secret" \
       --member="serviceAccount:mslab-run@<PROJECT_ID>.iam.gserviceaccount.com" --role=roles/secretmanager.secretAccessor
   done
   grep "^NEXT_PUBLIC_" prod.env   # public values needed by the deploy script
   rm prod.env
   ```

### 7.2 Deploy (each release)

```bash
export GCP_PROJECT_ID=<PROJECT_ID>
export NEXT_PUBLIC_SUPABASE_URL=<same as Vercel production>
export NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=<same as Vercel production>
bash scripts/deploy-cloud-run.sh
```

### 7.3 Test on the `*.run.app` URL, before any DNS change

Run §5 step 3 against the `run.app` URL. `robots.txt` lists the sitemap with `https://www.mslab.ma`, which is expected. Add one test quote request, check that it appears in `/admin`, then delete it.

### 7.4 Custom domain 🔒, only with explicit approval (DNS at Nindohost)

1. Prove you own `mslab.ma` to Google: `gcloud domains verify mslab.ma` opens Search Console, which asks for a **TXT record** at Nindohost. That is a DNS change: get approval first.
2. Map both names:
   ```bash
   gcloud beta run domain-mappings create --service mslab-website --domain www.mslab.ma --region europe-west1
   gcloud beta run domain-mappings create --service mslab-website --domain mslab.ma --region europe-west1
   gcloud beta run domain-mappings describe --domain www.mslab.ma --region europe-west1
   ```
   `describe` lists the records to set: a CNAME `ghs.googlehosted.com.` for `www`, and A/AAAA records for the apex.
3. Follow §5: save the zone, lower the TTL, then switch the records. The certificate takes ~15 min and up to 24 h; Vercel keeps answering until DNS moves.
4. Domain mapping is a **Preview** feature, which Google does not recommend for production. If it ever misbehaves, the GA alternatives are an external Application Load Balancer (paid, about 18 €/month) or Firebase Hosting in front of the service.

### 7.5 Rollback

- To go back to Vercel (after reactivation), restore the Nindohost records saved in §5 step 1.
- To roll back a bad release on Cloud Run:
  ```bash
  gcloud run services update-traffic mslab-website --region europe-west1 --to-revisions <previous-revision>=100
  ```
