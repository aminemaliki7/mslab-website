import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { STUDIO_TAG } from "@/features/print-on-demand/queries";
import type { Locale } from "@/i18n/config";
import { createPublicClient } from "@/lib/supabase/public";
import { creatorDb } from "./access";
import { DESIGN_PRODUCTS, type DesignProduct } from "./design-schema";

/** Private bucket of creators' original design files (migration 20261207100000). */
export const CREATOR_FILES_BUCKET = "creator-files";

export type DesignOption = { id: string; name: string; hex: string | null };
export type DesignProductOptions = Record<DesignProduct, { colors: DesignOption[]; sizes: DesignOption[] }>;

type OptionRow = { id: string; product_key: string; kind: string; name_fr: string; name_ar: string | null; name_en: string | null; hex: string | null };

/**
 * MSLAB's active colours and sizes for the design products (Studio configuration, edited in
 * /admin/catalog/studio — saving there calls updateTag(STUDIO_TAG)). A product without colours
 * lets MSLAB choose them.
 */
export async function getDesignProductOptions(locale: Locale): Promise<DesignProductOptions> {
  "use cache";
  cacheTag(STUDIO_TAG);
  cacheLife("hours");
  const empty = Object.fromEntries(DESIGN_PRODUCTS.map((key) => [key, { colors: [], sizes: [] }])) as unknown as DesignProductOptions;
  const { data, error } = await createPublicClient()
    .from("studio_options")
    .select("id, product_key, kind, name_fr, name_ar, name_en, hex")
    .in("product_key", [...DESIGN_PRODUCTS])
    .in("kind", ["color", "size"])
    .eq("is_active", true)
    .order("sort_order")
    .order("name_fr");
  if (error) {
    console.warn("[creators] design options unavailable", error.code);
    return empty;
  }
  for (const row of (data ?? []) as OptionRow[]) {
    const product = empty[row.product_key as DesignProduct];
    if (!product) continue;
    const option = { id: row.id, name: (locale === "fr" ? row.name_fr : row[`name_${locale}`]) || row.name_fr, hex: row.hex };
    (row.kind === "color" ? product.colors : product.sizes).push(option);
  }
  return empty;
}

const PREVIEWABLE = new Set(["image/png", "image/jpeg", "image/webp"]);

/** Short-lived links to the creator's own raster files (thumbnails in the workspace). */
export async function signedDesignThumbnails(files: Array<{ path: string; mimeType: string }>): Promise<Record<string, string>> {
  const paths = files.filter((f) => PREVIEWABLE.has(f.mimeType)).map((f) => f.path);
  if (paths.length === 0) return {};
  const db = await creatorDb();
  const { data, error } = await db.storage.from(CREATOR_FILES_BUCKET).createSignedUrls(paths, 60 * 60);
  if (error) {
    console.error("[creators] design thumbnails failed", error.message);
    return {};
  }
  return Object.fromEntries((data ?? []).flatMap((item) => (item.path && item.signedUrl ? [[item.path, item.signedUrl]] : [])));
}
