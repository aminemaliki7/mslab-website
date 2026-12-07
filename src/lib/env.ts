import { z } from "zod";

/**
 * Public environment (safe for the browser). Server-only secrets live in
 * `server-env.ts`, which imports "server-only".
 * Values are read with static `process.env.NEXT_PUBLIC_*` references so Next can inline them.
 */
const publicSchema = z.object({
  NEXT_PUBLIC_SITE_URL: z.url().optional(),
  NEXT_PUBLIC_SUPABASE_URL: z.url(),
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: z.string().min(20),
});

const parsed = publicSchema.safeParse({
  NEXT_PUBLIC_SITE_URL: process.env.NEXT_PUBLIC_SITE_URL,
  NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL,
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
});

if (!parsed.success) {
  throw new Error(
    `Invalid public environment — copy .env.example to .env.local.\n${z.prettifyError(parsed.error)}`,
  );
}

export const publicEnv = parsed.data;

/** The public address (docs/DEPLOYMENT_RUNBOOK.md §3). */
const PRODUCTION_SITE_URL = "https://mslab.ma";
const isLocalUrl = (url: string) => /^https?:\/\/(localhost|127\.0\.0\.1|\[::1\])(:|\/|$)/i.test(url);

/**
 * Absolute site address for canonical URLs, sitemap, Open Graph and the links in e-mails.
 * A production deployment never answers with localhost: a missing or local NEXT_PUBLIC_SITE_URL
 * there falls back to https://mslab.ma, so no e-mail can carry a localhost link. Local
 * `next build && next start` keeps the address set in .env.local.
 */
function resolveSiteUrl(): string {
  const explicit = publicEnv.NEXT_PUBLIC_SITE_URL?.replace(/\/$/, "");
  if (process.env.VERCEL_ENV === "production") return explicit && !isLocalUrl(explicit) ? explicit : PRODUCTION_SITE_URL;
  if (explicit) return explicit;
  const vercelUrl = process.env.VERCEL_PROJECT_PRODUCTION_URL;
  if (vercelUrl) return `https://${vercelUrl}`;
  return process.env.NODE_ENV === "production" ? PRODUCTION_SITE_URL : "http://localhost:3000";
}

export const siteUrl = resolveSiteUrl();
