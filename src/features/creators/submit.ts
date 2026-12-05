import "server-only";
import type { Locale } from "@/i18n/config";
import { getServerEnv } from "@/lib/server-env";
import { createPublicClient } from "@/lib/supabase/public";
import { asCreatorsClient, type CreatorApplicationStatus } from "./db-types";
import type { SocialLink } from "./schema";

/**
 * Public database entry points for MSLAB Creators (migration 20261205100000). Inputs are already
 * validated (Zod) by the server actions. Every call carries the server-held submission key.
 */

export type ApplicationFailure = "rate_limited" | "duplicate_application" | "invalid_payload" | "server_error";
export type ApplicationResult = { ok: true; reference: string } | { ok: false; reason: ApplicationFailure };

export type ApplicationPayload = {
  submissionId: string;
  locale: Locale;
  fullName: string;
  email: string;
  phone: string;
  city: string | null;
  description: string;
  socialLinks: SocialLink[];
  portfolioUrls: string[];
  ipHash: string | null;
};

const db = () => asCreatorsClient(createPublicClient());

function mapError(message: string | undefined): ApplicationFailure {
  if (!message) return "server_error";
  if (message.includes("rate_limited")) return "rate_limited";
  if (message.includes("duplicate_application")) return "duplicate_application";
  if (message.includes("invalid_payload") || message.includes("violates check constraint")) return "invalid_payload";
  return "server_error";
}

export async function insertCreatorApplication(input: ApplicationPayload): Promise<ApplicationResult> {
  const { data, error } = await db().rpc("submit_creator_application", {
    submission_key: getServerEnv().FORM_SUBMISSION_KEY,
    payload: {
      submission_id: input.submissionId,
      locale: input.locale,
      full_name: input.fullName,
      email: input.email,
      phone: input.phone,
      city: input.city,
      description: input.description,
      social_links: input.socialLinks,
      portfolio_urls: input.portfolioUrls,
      consent: true,
      ip_hash: input.ipHash,
    },
  });
  if (error || !data) {
    console.error("[creators] submit_creator_application failed", error?.code);
    return { ok: false, reason: mapError(error?.message) };
  }
  return { ok: true, reference: data };
}

export type TrackedApplication = {
  reference: string;
  status: CreatorApplicationStatus;
  createdAt: string;
  reviewedAt: string | null;
  rejectionReason: string | null;
};
export type TrackResult = { ok: true; application: TrackedApplication | null } | { ok: false; reason: "rate_limited" | "server_error" };

export async function lookupCreatorApplication(reference: string, email: string, ipHash: string | null): Promise<TrackResult> {
  const { data, error } = await db().rpc("track_creator_application", {
    p_reference: reference,
    p_email: email,
    submission_key: getServerEnv().FORM_SUBMISSION_KEY,
    ip_hash: ipHash,
  });
  if (error) {
    if (error.message.includes("rate_limited")) return { ok: false, reason: "rate_limited" };
    console.error("[creators] track_creator_application failed", error.code);
    return { ok: false, reason: "server_error" };
  }
  if (!data || typeof data !== "object" || Array.isArray(data)) return { ok: true, application: null };
  const row = data as Record<string, unknown>;
  return {
    ok: true,
    application: {
      reference: String(row.reference),
      status: row.status as CreatorApplicationStatus,
      createdAt: String(row.created_at),
      reviewedAt: typeof row.reviewed_at === "string" ? row.reviewed_at : null,
      rejectionReason: typeof row.rejection_reason === "string" ? row.rejection_reason : null,
    },
  };
}

/** Approved, not blocked. Errors count as "no" (the caller answers the same way either way). */
export async function isCreatorSignInAllowed(email: string): Promise<boolean> {
  const { data, error } = await db().rpc("creator_sign_in_allowed", {
    p_email: email,
    submission_key: getServerEnv().FORM_SUBMISSION_KEY,
  });
  if (error) {
    console.error("[creators] creator_sign_in_allowed failed", error.code);
    return false;
  }
  return data === true;
}
