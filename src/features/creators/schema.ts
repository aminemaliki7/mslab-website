import { z } from "zod";
// Relative import with extension: this pure module is also loaded by the Node unit tests.
import { common, consent, email, ERROR_CODES, optionalText, requiredPhone, text } from "../inquiries/schema.ts";

/**
 * Validation for MSLAB Creators forms (Phase 1). Pure module (zod only): shared by the server
 * actions and the unit tests. Errors are CODES mapped to localized text by the UI
 * (dict.forms.errors for the shared codes, dict.creators.errors for the creator ones).
 * Limits mirror the CHECK constraints of migration 20261205100000_creators_foundation.sql.
 */

export const SOCIAL_NETWORKS = ["instagram", "tiktok", "facebook", "youtube", "behance", "x", "website", "other"] as const;
export type SocialNetwork = (typeof SOCIAL_NETWORKS)[number];
export const MAX_SOCIAL_LINKS = 6;
export const MAX_PORTFOLIO_URLS = 5;

/** Public https address (no credentials, no local hosts), at most 300 characters. */
export const httpsUrl = z
  .string()
  .trim()
  .max(300, { error: "too_long" })
  .transform((value, ctx) => {
    const withScheme = /^[a-z][a-z0-9+.-]*:/i.test(value) ? value : `https://${value}`;
    let url: URL;
    try {
      url = new URL(withScheme);
    } catch {
      ctx.addIssue({ code: "custom", message: "invalid_url" });
      return z.NEVER;
    }
    if (url.protocol !== "https:" && url.protocol !== "http:") {
      ctx.addIssue({ code: "custom", message: "invalid_url" });
      return z.NEVER;
    }
    // Same rule as private.is_public_https_url (database CHECK): a host with a dot and a 2+ character last label.
    if (url.username || url.password || !/\.[a-z0-9-]{2,}$/i.test(url.hostname) || /^(localhost|127\.|10\.|192\.168\.)/.test(url.hostname)) {
      ctx.addIssue({ code: "custom", message: "invalid_url" });
      return z.NEVER;
    }
    url.protocol = "https:";
    return url.toString();
  });

export const socialLinkSchema = z.object({
  network: z.enum(SOCIAL_NETWORKS, { error: "invalid_option" }),
  url: httpsUrl,
});
export type SocialLink = z.output<typeof socialLinkSchema>;

const socialLinks = z.array(socialLinkSchema).max(MAX_SOCIAL_LINKS, { error: "too_many_links" });

export const applicationSchema = z
  .object({
    fullName: text(2, 120),
    email,
    phone: requiredPhone,
    city: optionalText(80),
    description: text(30, 2000),
    socialLinks,
    portfolioUrls: z.array(httpsUrl).max(MAX_PORTFOLIO_URLS, { error: "too_many_links" }),
    consent,
    ...common,
  })
  .superRefine((value, ctx) => {
    if (value.socialLinks.length + value.portfolioUrls.length === 0) {
      ctx.addIssue({ code: "custom", message: "no_work", path: ["portfolioUrls"] });
    }
  });
export type ApplicationInput = z.output<typeof applicationSchema>;

/** Store address segment: 3–40 lowercase letters, digits, single hyphens. */
export const RESERVED_SLUGS = [
  "admin", "mslab", "api", "studio", "shop", "boutique", "createurs", "creators", "support", "aide", "help",
  "contact", "devis", "quote", "login", "connexion", "espace", "workspace", "new", "edit", "settings",
] as const;

export const slugSchema = z
  .string()
  .trim()
  .toLowerCase()
  .transform((value, ctx) => {
    if (!/^[a-z0-9]([a-z0-9-]{1,38}[a-z0-9])?$/.test(value) || value.includes("--") || value.length < 3) {
      ctx.addIssue({ code: "custom", message: "invalid_slug" });
      return z.NEVER;
    }
    if ((RESERVED_SLUGS as readonly string[]).includes(value)) {
      ctx.addIssue({ code: "custom", message: "slug_reserved" });
      return z.NEVER;
    }
    return value;
  });

export const profileSchema = z.object({
  displayName: text(2, 80),
  /** Optional until the creator picks one (stores open in a later phase). */
  slug: z
    .preprocess((value) => (typeof value === "string" && value.trim() === "" ? undefined : value), slugSchema.optional())
    .transform((value) => value ?? null),
  bio: optionalText(1000),
  socialLinks,
});
export type ProfileInput = z.output<typeof profileSchema>;

export const signInEmailSchema = z.object({ email, locale: common.locale });
export const signInCodeSchema = z.object({
  email,
  code: z
    .string({ error: "required" })
    .trim()
    .regex(/^\d{6,10}$/, { error: "invalid_code" }),
  locale: common.locale,
});

export const trackApplicationSchema = z.object({
  reference: z
    .string({ error: "required" })
    .trim()
    .toUpperCase()
    .regex(/^CRE-\d{4}-\d{6}$/, { error: "invalid_reference" }),
  email,
});

/**
 * Read `socialLinks.<i>.network|url` and `portfolioUrls.<i>` from FormData (works without JS).
 * Rows left empty are dropped; at most `max` rows are read (bounded input).
 */
export function readSocialLinks(formData: FormData, max = MAX_SOCIAL_LINKS): Array<{ network: string; url: string }> {
  const rows = new Map<number, { network?: string; url?: string }>();
  for (const [key, value] of formData.entries()) {
    const match = /^socialLinks\.(\d)\.(network|url)$/.exec(key);
    if (!match || typeof value !== "string") continue;
    const index = Number(match[1]);
    if (index >= max) continue;
    const row = rows.get(index) ?? {};
    row[match[2] as "network" | "url"] = value;
    rows.set(index, row);
  }
  return [...rows.entries()]
    .sort(([a], [b]) => a - b)
    .map(([, row]) => ({ network: (row.network ?? "").trim(), url: (row.url ?? "").trim() }))
    .filter((row) => row.url !== "");
}

export function readPortfolioUrls(formData: FormData, max = MAX_PORTFOLIO_URLS): string[] {
  const urls: string[] = [];
  for (const [key, value] of formData.entries()) {
    const match = /^portfolioUrls\.(\d)$/.exec(key);
    if (!match || typeof value !== "string" || Number(match[1]) >= max) continue;
    if (value.trim()) urls.push(value.trim());
  }
  return urls;
}

export const CREATOR_ERROR_CODES = [
  "no_work",
  "too_many_links",
  "invalid_slug",
  "slug_reserved",
  "slug_taken",
  "invalid_code",
  "invalid_reference",
  "duplicate_application",
  "terms_outdated",
  "not_allowed",
] as const;
export type CreatorErrorCode = (typeof CREATOR_ERROR_CODES)[number];

/** Every code a creator form can show (shared form codes + creator codes). */
export const KNOWN_ERROR_CODES: readonly string[] = [...ERROR_CODES, ...CREATOR_ERROR_CODES];

/** Flatten Zod issues to { field: code }; unknown messages become "required". */
export function toCreatorFieldErrors(error: z.ZodError, known: readonly string[] = KNOWN_ERROR_CODES): Record<string, string> {
  const result: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = issue.path.join(".") || "_form";
    const code = known.includes(issue.message) ? issue.message : "required";
    if (!(key in result)) result[key] = code;
  }
  return result;
}
