import "server-only";
import type { createSessionClient } from "@/lib/supabase/server";
import { nextSku, skuPrefix } from "./sku";

/**
 * Server helpers for item references (ADR-028/030), shared by the item form and the scanner's
 * quick item creation. Not a "use server" module: these must never be callable from the browser.
 */
export type Db = Awaited<ReturnType<typeof createSessionClient>>;

export const isSkuConflict = (error: { code?: string; message?: string } | null) => error?.code === "23505" && /sku/i.test(error.message ?? "");
export const isBarcodeConflict = (error: { code?: string; message?: string } | null) => error?.code === "23505" && /barcode/i.test(error.message ?? "");
export const BARCODE_TAKEN = "Ce code-barres est déjà utilisé par un autre article.";

/**
 * Next automatic reference for an item (features/business/sku.ts): prefix from its category
 * (or its type), number = highest used for that prefix + 1. The unique index on lower(sku)
 * guards against two simultaneous saves; callers retry on a conflict.
 */
export async function automaticSku(db: Db, categoryId: string | null, itemType: "product" | "material" | "service"): Promise<string> {
  const { data: category } = categoryId ? await db.from("business_categories").select("name").eq("id", categoryId).maybeSingle() : { data: null };
  const prefix = skuPrefix(category?.name, itemType);
  const { data } = await db.from("business_products").select("sku").ilike("sku", `${prefix}-%`);
  return nextSku(prefix, (data ?? []).map((r) => r.sku));
}
