# MSLAB website: self-contained Node server for hosting independent of Vercel (docs/SELF_HOSTING.md).
#
#   docker build -t mslab-website \
#     --build-arg NEXT_PUBLIC_SITE_URL=https://www.mslab.ma \
#     --build-arg NEXT_PUBLIC_SUPABASE_URL=https://<prod-ref>.supabase.co \
#     --build-arg NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_... .
#   docker run --env-file prod.env -p 8080:8080 mslab-website
#
# NEXT_PUBLIC_* values are inlined into the bundle at build time, so they are build args (they are
# public by design). Server secrets (FORM_SUBMISSION_KEY, IP_HASH_SALT, SUPABASE secret key, email
# provider key…) are passed ONLY at run time (--env-file / the host's secret manager), never baked in.
#
# Run exactly ONE instance: updateTag() invalidates the cache of the instance that handled the admin
# action only (Next 16.4 self-hosting guide, "Multi-Instance Cache Coordination").

FROM node:24-bookworm-slim AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund

FROM node:24-bookworm-slim AS build
WORKDIR /app
ARG NEXT_PUBLIC_SITE_URL
ARG NEXT_PUBLIC_SUPABASE_URL
ARG NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY
# next.config.ts, robots.ts and the GTM tag treat VERCEL_ENV=production as "the real site"
# (HSTS, analytics, indexable). Without it the build would answer noindex everywhere.
ARG VERCEL_ENV=production
ENV NEXT_PUBLIC_SITE_URL=$NEXT_PUBLIC_SITE_URL \
    NEXT_PUBLIC_SUPABASE_URL=$NEXT_PUBLIC_SUPABASE_URL \
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=$NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY \
    VERCEL_ENV=$VERCEL_ENV \
    NEXT_OUTPUT=standalone \
    NEXT_TELEMETRY_DISABLED=1
COPY --from=deps /app/node_modules ./node_modules
COPY . .
RUN npm run build

FROM node:24-bookworm-slim AS run
WORKDIR /app
ENV NODE_ENV=production \
    VERCEL_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    HOSTNAME=0.0.0.0 \
    PORT=8080
RUN groupadd --system --gid 1001 nodejs && useradd --system --uid 1001 --gid nodejs nextjs
COPY --from=build --chown=nextjs:nodejs /app/.next/standalone ./
COPY --from=build --chown=nextjs:nodejs /app/.next/static ./.next/static
COPY --from=build --chown=nextjs:nodejs /app/public ./public
USER nextjs
EXPOSE 8080
# Node is PID 1 and receives SIGTERM directly: Next finishes in-flight requests and pending after()
# callbacks (notification e-mails) before exiting. Give the platform a 10–30 s drain period.
CMD ["node", "server.js"]
