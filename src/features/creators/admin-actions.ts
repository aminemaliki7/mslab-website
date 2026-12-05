"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { CREATORS_ENABLED } from "@/config/features";
import { CREATOR_TERMS_VERSION } from "@/content/creator-terms";
import { failure, success, type AdminActionState } from "@/features/admin/action-state";
import { getAdminLang } from "@/features/admin/lang";
import { authorize } from "@/features/business/permissions";
import { createSessionClient } from "@/lib/supabase/server";
import { creatorsAdminDict, type CreatorsAdminDict } from "./admin-dictionary";
import { asCreatorsClient } from "./db-types";

/**
 * MSLAB Creators — staff actions. Each one checks the permission here (clear message) and the
 * SECURITY DEFINER RPC checks it again with private.can() (MFA + role): the RPC is the boundary.
 * Messages are returned in the admin's language (translateMessage passes them through).
 */

const uuid = z.string().regex(/^[0-9a-f-]{36}$/i);
const reason = z.string().trim().max(1000).optional().transform((v) => (v ? v : null));

async function texts(): Promise<CreatorsAdminDict["messages"]> {
  return creatorsAdminDict(await getAdminLang()).messages;
}

function fromRpc(error: { code?: string; message: string }, m: CreatorsAdminDict["messages"], context: string): AdminActionState {
  if (error.message.includes("reason_required")) return failure(m.reasonRequired, { reason: m.reasonRequired });
  if (error.message.includes("invalid_transition")) return failure(m.invalidTransition);
  if (error.message.includes("not_found")) return failure(m.notFound);
  if (error.code === "42501") return failure(m.notAllowed);
  console.error(`[creators-admin] ${context}`, error.code);
  return failure(m.failed);
}

const reviewSchema = z.object({ id: uuid, action: z.enum(["start_review", "approve", "reject"]), reason });

export async function reviewCreatorApplication(_prev: AdminActionState, formData: FormData): Promise<AdminActionState> {
  const m = await texts();
  if (!CREATORS_ENABLED) return failure(m.disabled);
  if (!(await authorize("creators.applications.review"))) return failure(m.notAllowed);
  const parsed = reviewSchema.safeParse({ id: formData.get("id"), action: formData.get("action"), reason: formData.get("reason") ?? undefined });
  if (!parsed.success) return failure(m.failed);
  const { id, action, reason: why } = parsed.data;
  if (action === "reject" && (!why || why.length < 5)) return failure(m.reasonRequired, { reason: m.reasonRequired });

  const db = asCreatorsClient(await createSessionClient());
  const { error } = await db.rpc("review_creator_application", { p_id: id, p_action: action, p_reason: why });
  if (error) return fromRpc(error, m, "review_creator_application");

  revalidatePath("/admin/creators/applications");
  revalidatePath(`/admin/creators/applications/${id}`);
  return success(action === "approve" ? m.approved : action === "reject" ? m.rejected : m.started);
}

const statusSchema = z.object({ id: uuid, status: z.enum(["active", "suspended", "blocked"]), reason });

export async function setCreatorAccountStatus(_prev: AdminActionState, formData: FormData): Promise<AdminActionState> {
  const m = await texts();
  if (!CREATORS_ENABLED) return failure(m.disabled);
  if (!(await authorize("creators.manage"))) return failure(m.notAllowed);
  const parsed = statusSchema.safeParse({ id: formData.get("id"), status: formData.get("status"), reason: formData.get("reason") ?? undefined });
  if (!parsed.success) return failure(m.failed);
  const { id, status, reason: why } = parsed.data;
  if (status !== "active" && (!why || why.length < 5)) return failure(m.reasonRequired, { reason: m.reasonRequired });

  const db = asCreatorsClient(await createSessionClient());
  const { error } = await db.rpc("set_creator_status", { p_creator: id, p_status: status, p_reason: why });
  if (error) return fromRpc(error, m, "set_creator_status");

  revalidatePath("/admin/creators/accounts");
  revalidatePath(`/admin/creators/accounts/${id}`);
  return success(m.statusSaved);
}

/** Publishes the version written in src/content/creator-terms (never a version typed by hand). */
export async function publishCreatorTerms(): Promise<AdminActionState> {
  const m = await texts();
  if (!CREATORS_ENABLED) return failure(m.disabled);
  if (!(await authorize("creators.manage"))) return failure(m.notAllowed);

  const db = asCreatorsClient(await createSessionClient());
  const { error } = await db.rpc("publish_creator_terms", { p_version: CREATOR_TERMS_VERSION });
  if (error) return fromRpc(error, m, "publish_creator_terms");

  revalidatePath("/admin/creators/accounts");
  return success(m.published);
}
