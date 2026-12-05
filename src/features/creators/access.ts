import "server-only";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { cache } from "react";
import type { Locale } from "@/i18n/config";
import { localizedPath } from "@/i18n/routes";
import { createSessionClient } from "@/lib/supabase/server";
import { asCreatorsClient, type CreatorRow, type CreatorsClient } from "./db-types";
import { overviewSchema, type ShopOverview } from "./shop-schema";

/**
 * Data access for the creator workspace. The state comes from public.my_creator_access()
 * (verified JWT, creators row, current terms) — never from user metadata or the client.
 * RLS and the SECURITY DEFINER RPCs check the same rules again: this layer only picks the screen.
 */
export type CreatorAccessState = "signed_out" | "not_creator" | "blocked" | "suspended" | "terms_unavailable" | "needs_terms" | "active";

export type CreatorAccess = {
  state: CreatorAccessState;
  currentTerms: string | null;
  statusReason: string | null;
  email: string | null;
};

const STATES: readonly CreatorAccessState[] = ["signed_out", "not_creator", "blocked", "suspended", "terms_unavailable", "needs_terms", "active"];

export async function creatorDb(): Promise<CreatorsClient> {
  return asCreatorsClient(await createSessionClient());
}

export const getCreatorAccess = cache(async (): Promise<CreatorAccess> => {
  await connection();
  const db = await creatorDb();
  const {
    data: { user },
  } = await db.auth.getUser();
  if (!user) return { state: "signed_out", currentTerms: null, statusReason: null, email: null };

  const { data, error } = await db.rpc("my_creator_access");
  if (error || !data || typeof data !== "object" || Array.isArray(data)) {
    if (error) console.error("[creators] my_creator_access failed", error.code);
    return { state: "not_creator", currentTerms: null, statusReason: null, email: user.email ?? null };
  }
  const row = data as Record<string, unknown>;
  const state = STATES.includes(row.state as CreatorAccessState) ? (row.state as CreatorAccessState) : "not_creator";
  return {
    state,
    currentTerms: typeof row.current_terms === "string" ? row.current_terms : null,
    statusReason: typeof row.status_reason === "string" ? row.status_reason : null,
    email: user.email ?? null,
  };
});

/** Own creator row (RLS: a creator reads only their own). */
export const getMyCreator = cache(async (): Promise<CreatorRow | null> => {
  const db = await creatorDb();
  const { data, error } = await db.from("creators").select("*").maybeSingle();
  if (error) console.error("[creators] own profile read failed", error.code);
  return data ?? null;
});

/**
 * Workspace pages: active creators only. Anyone else goes to the screen that explains why
 * (sign-in, terms, or the status message shown on the workspace home).
 */
/**
 * The active creator's shop: store slug, products with their review status, tracking links and
 * click counts (creator_shop_overview RPC — creates the main link on first call). Null on error.
 */
export const getMyShopOverview = cache(async (): Promise<ShopOverview | null> => {
  const db = await creatorDb();
  const { data, error } = await db.rpc("creator_shop_overview");
  if (error) {
    console.error("[creators] shop overview failed", error.code);
    return null;
  }
  const parsed = overviewSchema.safeParse(data);
  if (!parsed.success) {
    console.error("[creators] unexpected shop overview payload");
    return null;
  }
  return parsed.data;
});

export async function requireActiveCreator(locale: Locale): Promise<CreatorAccess> {
  const access = await getCreatorAccess();
  if (access.state === "signed_out") redirect(localizedPath(locale, { route: "creator-sign-in" }));
  if (access.state === "needs_terms") redirect(localizedPath(locale, { route: "creator-terms" }));
  if (access.state !== "active") redirect(localizedPath(locale, { route: "creator-workspace" }));
  return access;
}
