"use server";

import { redirect } from "next/navigation";
import { CREATORS_ENABLED } from "@/config/features";
import { CREATOR_TERMS_VERSION, creatorTermsHash } from "@/content/creator-terms";
import { isAuthRateLimited, recordAuthFailure } from "@/features/admin/auth-guard";
import { clientIpHash, field } from "@/features/inquiries/form-guards";
import type { Locale } from "@/i18n/config";
import { localizedPath } from "@/i18n/routes";
import { siteUrl } from "@/lib/env";
import { creatorDb, getCreatorAccess } from "./access";
import { isCreatorSignInAllowed } from "./submit";
import { profileSchema, readSocialLinks, signInCodeSchema, signInEmailSchema, toCreatorFieldErrors } from "./schema";

/**
 * MSLAB Creators — account actions (session client: RLS and the RPCs evaluate as the creator).
 * Sign-in is a one-time e-mail code (no password). The code is sent only to approved creators,
 * but the page answers the same way for any address (no account enumeration). After the code
 * is verified, creator_claim_account() links the Auth user to the approved application; staff
 * accounts and anyone without an approved application are signed out again.
 */

type Values = Record<string, string>;

export type SignInState =
  | { step: "email"; error?: "rate_limited" | "server_error"; fieldErrors?: Record<string, string>; values?: Values }
  | { step: "code"; email: string; error?: "invalid_code" | "rate_limited" | "not_allowed" | "server_error"; fieldErrors?: Record<string, string> };

const localeOf = (formData: FormData): Locale => signInEmailSchema.shape.locale.parse(field(formData, "locale"));

export async function sendCreatorSignInCode(_prev: SignInState, formData: FormData): Promise<SignInState> {
  const values = { email: String(formData.get("email") ?? "").slice(0, 254) };
  if (!CREATORS_ENABLED) return { step: "email", error: "server_error", values };
  const parsed = signInEmailSchema.safeParse({ email: field(formData, "email"), locale: field(formData, "locale") });
  if (!parsed.success) return { step: "email", fieldErrors: toCreatorFieldErrors(parsed.error), values };
  if (await isAuthRateLimited()) return { step: "email", error: "rate_limited", values };

  const email = parsed.data.email;
  if (await isCreatorSignInAllowed(email)) {
    const db = await creatorDb();
    // shouldCreateUser: the first sign-in of an approved creator creates their Auth user.
    // emailRedirectTo: any link in the e-mail opens the site's own sign-in page (NEXT_PUBLIC_SITE_URL,
    // https://mslab.ma in production) instead of Supabase's "Site URL" fallback. The e-mail is meant
    // to carry the 6-digit code ({{ .Token }} in the Auth template); Supabase only honours this URL
    // if it is in Auth → URL Configuration → Redirect URLs (docs/DEPLOYMENT_RUNBOOK.md).
    const emailRedirectTo = `${siteUrl}${localizedPath(parsed.data.locale, { route: "creator-sign-in" })}`;
    const { error } = await db.auth.signInWithOtp({ email, options: { shouldCreateUser: true, emailRedirectTo } });
    if (error) {
      console.error("[creators] signInWithOtp failed", error.code ?? error.status);
      if (error.status === 429) return { step: "email", error: "rate_limited", values };
    }
  } else {
    // Same answer as a real send; count it so the address list cannot be probed quickly.
    await recordAuthFailure();
  }
  return { step: "code", email };
}

export async function verifyCreatorSignInCode(_prev: SignInState, formData: FormData): Promise<SignInState> {
  const locale = localeOf(formData);
  const rawEmail = String(formData.get("email") ?? "").slice(0, 254);
  if (!CREATORS_ENABLED) return { step: "code", email: rawEmail, error: "server_error" };
  const parsed = signInCodeSchema.safeParse({ email: field(formData, "email"), code: field(formData, "code"), locale });
  if (!parsed.success) return { step: "code", email: rawEmail, fieldErrors: toCreatorFieldErrors(parsed.error) };
  if (await isAuthRateLimited()) return { step: "code", email: rawEmail, error: "rate_limited" };

  const db = await creatorDb();
  const { error } = await db.auth.verifyOtp({ email: parsed.data.email, token: parsed.data.code, type: "email" });
  if (error) {
    await recordAuthFailure();
    return { step: "code", email: parsed.data.email, error: "invalid_code" };
  }

  const { error: claimError } = await db.rpc("creator_claim_account");
  if (claimError) {
    console.error("[creators] creator_claim_account refused", claimError.code);
    await db.auth.signOut();
    return { step: "code", email: parsed.data.email, error: "not_allowed" };
  }
  redirect(localizedPath(locale, { route: "creator-workspace" }));
}

export async function signOutCreator(formData: FormData): Promise<void> {
  const locale = localeOf(formData);
  const db = await creatorDb();
  await db.auth.signOut();
  redirect(localizedPath(locale, { route: "creator-sign-in" }));
}

export type TermsState = { error: "terms_outdated" | "consent_required" | "not_allowed" | "server_error" | null };

export async function acceptCreatorTerms(_prev: TermsState, formData: FormData): Promise<TermsState> {
  const locale = localeOf(formData);
  if (formData.get("accept") !== "on") return { error: "consent_required" };

  const access = await getCreatorAccess();
  if (access.state === "signed_out") redirect(localizedPath(locale, { route: "creator-sign-in" }));
  // The text in the repository must be the version staff published (and the one the page showed).
  if (access.currentTerms !== CREATOR_TERMS_VERSION || field(formData, "version") !== CREATOR_TERMS_VERSION) return { error: "terms_outdated" };

  const db = await creatorDb();
  const { error } = await db.rpc("creator_accept_terms", {
    p_version: CREATOR_TERMS_VERSION,
    p_locale: locale,
    p_text_sha256: creatorTermsHash(locale),
    p_ip_hash: await clientIpHash(),
  });
  if (error) {
    console.error("[creators] creator_accept_terms failed", error.code);
    if (error.message.includes("terms_outdated")) return { error: "terms_outdated" };
    return { error: error.code === "42501" ? "not_allowed" : "server_error" };
  }
  redirect(localizedPath(locale, { route: "creator-workspace" }));
}

export type ProfileState =
  | { status: "idle" }
  | { status: "saved" }
  | { status: "error"; fieldErrors: Record<string, string>; formError?: "not_allowed" | "server_error"; values: Values };

export async function updateCreatorProfile(_prev: ProfileState, formData: FormData): Promise<ProfileState> {
  const values: Values = {};
  for (const [key, value] of formData.entries()) {
    if (typeof value === "string" && /^(displayName|slug|bio|socialLinks\.\d\.(network|url))$/.test(key)) values[key] = value.slice(0, 1000);
  }
  const parsed = profileSchema.safeParse({
    displayName: field(formData, "displayName"),
    slug: field(formData, "slug"),
    bio: field(formData, "bio"),
    socialLinks: readSocialLinks(formData),
  });
  if (!parsed.success) return { status: "error", fieldErrors: toCreatorFieldErrors(parsed.error), values };

  const access = await getCreatorAccess();
  if (access.state !== "active") return { status: "error", fieldErrors: {}, formError: "not_allowed", values };

  const db = await creatorDb();
  const { error } = await db.rpc("creator_update_profile", {
    p_display_name: parsed.data.displayName,
    p_slug: parsed.data.slug,
    p_bio: parsed.data.bio,
    p_social_links: parsed.data.socialLinks,
  });
  if (error) {
    if (error.code === "23505") return { status: "error", fieldErrors: { slug: "slug_taken" }, values };
    console.error("[creators] creator_update_profile failed", error.code);
    return { status: "error", fieldErrors: {}, formError: error.code === "42501" ? "not_allowed" : "server_error", values };
  }
  return { status: "saved" };
}
