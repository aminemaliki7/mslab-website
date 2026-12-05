"use server";

import { after } from "next/server";
import { CREATORS_ENABLED } from "@/config/features";
import { clientIpHash, echo, field, looksLikeSpam, submissionId } from "@/features/inquiries/form-guards";
import { notifyCreatorApplication } from "./notifications";
import { applicationSchema, readPortfolioUrls, readSocialLinks, toCreatorFieldErrors, trackApplicationSchema } from "./schema";
import { insertCreatorApplication, lookupCreatorApplication, type TrackedApplication } from "./submit";

/**
 * MSLAB Creators — public actions (no account needed).
 * Application: anti-spam → Zod → submit_creator_application RPC (rate limit, idempotency,
 * one open application per e-mail) → after(): staff e-mail.
 * Tracking: reference + e-mail → status (throttled RPC, same answer for "not found").
 */

export type ApplyFormError = "rate_limited" | "server_error" | "duplicate_application";

export type ApplyState =
  | { status: "idle" }
  | { status: "success"; reference: string | null }
  | { status: "error"; fieldErrors: Record<string, string>; formError?: ApplyFormError; values: Record<string, string> };

const TEXT_FIELDS = ["fullName", "email", "phone", "city", "description"];

function echoLinks(formData: FormData): Record<string, string> {
  const values: Record<string, string> = {};
  for (const [key, value] of formData.entries()) {
    if (typeof value === "string" && /^(socialLinks\.\d\.(network|url)|portfolioUrls\.\d)$/.test(key)) values[key] = value.slice(0, 300);
  }
  return values;
}

export async function submitCreatorApplication(_prev: ApplyState, formData: FormData): Promise<ApplyState> {
  if (!CREATORS_ENABLED) return { status: "error", fieldErrors: {}, formError: "server_error", values: {} };
  if (looksLikeSpam(formData)) return { status: "success", reference: null };

  const values = { ...echo(formData, TEXT_FIELDS), ...echoLinks(formData) };
  const parsed = applicationSchema.safeParse({
    fullName: field(formData, "fullName"),
    email: field(formData, "email"),
    phone: field(formData, "phone"),
    city: field(formData, "city"),
    description: field(formData, "description"),
    socialLinks: readSocialLinks(formData),
    portfolioUrls: readPortfolioUrls(formData),
    consent: field(formData, "consent"),
    locale: field(formData, "locale"),
    sourcePath: field(formData, "sourcePath"),
  });
  if (!parsed.success) return { status: "error", fieldErrors: toCreatorFieldErrors(parsed.error), values };

  const input = parsed.data;
  const result = await insertCreatorApplication({
    submissionId: submissionId(formData),
    locale: input.locale,
    fullName: input.fullName,
    email: input.email,
    phone: input.phone,
    city: input.city,
    description: input.description,
    socialLinks: input.socialLinks,
    portfolioUrls: input.portfolioUrls,
    ipHash: await clientIpHash(),
  });

  if (!result.ok) {
    const formError: ApplyFormError =
      result.reason === "rate_limited" ? "rate_limited" : result.reason === "duplicate_application" ? "duplicate_application" : "server_error";
    return { status: "error", fieldErrors: {}, formError, values };
  }

  const reference = result.reference;
  after(() => notifyCreatorApplication(input, reference));
  return { status: "success", reference };
}

export type ApplicationTrackingState =
  | { status: "idle" }
  | { status: "found"; application: TrackedApplication }
  | { status: "not_found"; values: Record<string, string> }
  | { status: "error"; fieldErrors: Record<string, string>; formError?: "rate_limited" | "server_error"; values: Record<string, string> };

export async function trackCreatorApplication(_prev: ApplicationTrackingState, formData: FormData): Promise<ApplicationTrackingState> {
  const values = echo(formData, ["reference", "email"]);
  if (!CREATORS_ENABLED) return { status: "error", fieldErrors: {}, formError: "server_error", values };
  const parsed = trackApplicationSchema.safeParse({ reference: field(formData, "reference"), email: field(formData, "email") });
  if (!parsed.success) return { status: "error", fieldErrors: toCreatorFieldErrors(parsed.error), values };

  const result = await lookupCreatorApplication(parsed.data.reference, parsed.data.email, await clientIpHash());
  if (!result.ok) return { status: "error", fieldErrors: {}, formError: result.reason, values };
  if (!result.application) return { status: "not_found", values };
  return { status: "found", application: result.application };
}
