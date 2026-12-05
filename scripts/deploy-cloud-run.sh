#!/usr/bin/env bash
# Deploy MSLAB to Google Cloud Run (free tier, request-based billing). docs/SELF_HOSTING.md §7.
#
# Owner-run only. Prerequisites (one-time, §7.1): gcloud CLI signed in, a project with billing and
# a budget alert, Artifact Registry repo "mslab", and the three secrets in Secret Manager.
#
# Required environment (public values, safe to type in the shell):
#   GCP_PROJECT_ID                         e.g. mslab-prod-123456
#   NEXT_PUBLIC_SUPABASE_URL               https://<prod-ref>.supabase.co
#   NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY   sb_publishable_...
# Optional (non-secret e-mail settings; leave EMAIL_PROVIDER unset to keep e-mails off):
#   EMAIL_PROVIDER  EMAIL_FROM  INQUIRY_NOTIFICATION_TO
#   SITE_URL (default https://www.mslab.ma)   REGION (default europe-west1)
#
# Secrets are NEVER passed through this script: Cloud Run reads them from Secret Manager.
set -euo pipefail

: "${GCP_PROJECT_ID:?set GCP_PROJECT_ID}"
: "${NEXT_PUBLIC_SUPABASE_URL:?set NEXT_PUBLIC_SUPABASE_URL (production project)}"
: "${NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY:?set NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY (production project)}"

# europe-west1 (Belgium): the closest region where Cloud Run custom-domain mapping is available
# (Paris europe-west9 is not), a few ms from Supabase eu-west-3.
REGION="${REGION:-europe-west1}"
SERVICE="mslab-website"
REPO="mslab"
SITE_URL="${SITE_URL:-https://www.mslab.ma}"
TAG="$(git rev-parse --short HEAD)$(git diff --quiet && git diff --cached --quiet || echo -dirty)"
IMAGE="${REGION}-docker.pkg.dev/${GCP_PROJECT_ID}/${REPO}/${SERVICE}:${TAG}"

# Use the SAME Supabase project as the current Vercel production (`vercel env ls production`):
# today that is most likely `mslab-dev` (docs/PRODUCTION_READINESS.md B4 is still open).
echo "Supabase project: ${NEXT_PUBLIC_SUPABASE_URL#https://}"
echo "Building ${IMAGE}"
docker build --platform linux/amd64 -t "$IMAGE" \
  --build-arg NEXT_PUBLIC_SITE_URL="$SITE_URL" \
  --build-arg NEXT_PUBLIC_SUPABASE_URL="$NEXT_PUBLIC_SUPABASE_URL" \
  --build-arg NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY="$NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY" \
  .

gcloud auth configure-docker "${REGION}-docker.pkg.dev" --quiet
docker push "$IMAGE"

ENV_VARS="NOTIFY_INLINE=1,TRUSTED_PROXY_HOPS=1"
[ -n "${EMAIL_PROVIDER:-}" ] && ENV_VARS+=",EMAIL_PROVIDER=${EMAIL_PROVIDER}"
[ -n "${EMAIL_FROM:-}" ] && ENV_VARS+=",EMAIL_FROM=${EMAIL_FROM}"
[ -n "${INQUIRY_NOTIFICATION_TO:-}" ] && ENV_VARS+=",INQUIRY_NOTIFICATION_TO=${INQUIRY_NOTIFICATION_TO}"

SECRETS="FORM_SUBMISSION_KEY=mslab-form-submission-key:latest,IP_HASH_SALT=mslab-ip-hash-salt:latest"
[ -n "${EMAIL_PROVIDER:-}" ] && SECRETS+=",EMAIL_PROVIDER_API_KEY=mslab-email-provider-api-key:latest"

# Why each flag (docs/SELF_HOSTING.md §1 and §7):
#   --max-instances 1   updateTag() only invalidates the instance that ran the admin action.
#   --min-instances 0   scale to zero: stays inside the free tier (cold start after idle).
#   --cpu-throttling    request-based billing (free tier); hence NOTIFY_INLINE=1 for e-mails.
#   --cpu-boost         faster cold starts.
#   TRUSTED_PROXY_HOPS=1  Cloud Run appends the caller's IP to X-Forwarded-For: verify (§7.4).
gcloud run deploy "$SERVICE" \
  --project "$GCP_PROJECT_ID" \
  --region "$REGION" \
  --image "$IMAGE" \
  --allow-unauthenticated \
  --service-account "mslab-run@${GCP_PROJECT_ID}.iam.gserviceaccount.com" \
  --port 8080 \
  --cpu 1 --memory 1Gi \
  --concurrency 80 \
  --min-instances 0 --max-instances 1 \
  --cpu-throttling --cpu-boost \
  --timeout 120 \
  --set-env-vars "$ENV_VARS" \
  --set-secrets "$SECRETS"

echo
echo "Deployed. Test the run.app URL above (docs/SELF_HOSTING.md §5 step 3) BEFORE touching DNS."
