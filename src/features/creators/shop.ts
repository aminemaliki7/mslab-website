import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { createPublicClient } from "@/lib/supabase/public";
import { asCreatorsClient } from "./db-types";
import {
  creatorCardSchema,
  creatorPageSchema,
  designPageSchema,
  productCardSchema,
  productPageSchema,
  slugsSchema,
  type ShopCreatorCard,
  type ShopCreatorPage,
  type ShopDesignPage,
  type ShopProductCard,
  type ShopProductPage,
} from "./shop-schema";

/**
 * MSLAB Creators shop — public reads (docs/CREATOR_SHOP_PROPOSAL.md §3). Cookie-less client
 * inside 'use cache': only published products of active creators come back (the RPCs filter).
 * Publishing, pausing or suspending (Phase 2 staff actions) call updateTag(SHOP_TAG).
 */
export const SHOP_TAG = "creators-shop";

function shopDb() {
  return asCreatorsClient(createPublicClient());
}

function parsed<T>(label: string, schema: { safeParse: (v: unknown) => { success: true; data: T } | { success: false } }, value: unknown): T | null {
  const result = schema.safeParse(value);
  if (!result.success) {
    console.error(`[creators-shop] unexpected ${label} payload`);
    return null;
  }
  return result.data;
}

export async function listShopCreators(): Promise<ShopCreatorCard[]> {
  "use cache";
  cacheLife("minutes");
  cacheTag(SHOP_TAG);
  const { data, error } = await shopDb().rpc("shop_creators");
  if (error) {
    console.error("[creators-shop] shop_creators failed", error.code);
    return [];
  }
  return parsed("shop_creators", creatorCardSchema.array(), data) ?? [];
}

export async function listShopProducts(limit = 24): Promise<ShopProductCard[]> {
  "use cache";
  cacheLife("minutes");
  cacheTag(SHOP_TAG);
  const { data, error } = await shopDb().rpc("shop_products", { p_limit: limit });
  if (error) {
    console.error("[creators-shop] shop_products failed", error.code);
    return [];
  }
  return parsed("shop_products", productCardSchema.array(), data) ?? [];
}

export async function getShopCreator(slug: string): Promise<ShopCreatorPage | null> {
  "use cache";
  cacheLife("minutes");
  cacheTag(SHOP_TAG);
  const { data, error } = await shopDb().rpc("shop_creator", { p_slug: slug });
  if (error) {
    console.error("[creators-shop] shop_creator failed", error.code);
    return null;
  }
  return data ? parsed("shop_creator", creatorPageSchema, data) : null;
}

export async function getShopProduct(creator: string, product: string): Promise<ShopProductPage | null> {
  "use cache";
  cacheLife("minutes");
  cacheTag(SHOP_TAG);
  const { data, error } = await shopDb().rpc("shop_product", { p_creator_slug: creator, p_product_slug: product });
  if (error) {
    console.error("[creators-shop] shop_product failed", error.code);
    return null;
  }
  return data ? parsed("shop_product", productPageSchema, data) : null;
}

export async function getShopDesign(creator: string, design: string): Promise<ShopDesignPage | null> {
  "use cache";
  cacheLife("minutes");
  cacheTag(SHOP_TAG);
  const { data, error } = await shopDb().rpc("shop_design", { p_creator_slug: creator, p_design_slug: design });
  if (error) {
    console.error("[creators-shop] shop_design failed", error.code);
    return null;
  }
  return data ? parsed("shop_design", designPageSchema, data) : null;
}

type Pair<K extends string> = Array<{ creator: string } & Record<K, string>>;

function pairs<K extends string>(values: string[], key: K): Pair<K> {
  return values.flatMap((pair) => {
    const [creator, second] = pair.split("/");
    return creator && second ? [{ creator, [key]: second } as { creator: string } & Record<K, string>] : [];
  });
}

/** Every public creator, product and design address (sitemap, static params). */
export async function listShopSlugs(): Promise<{ creators: string[]; products: Pair<"product">; designs: Pair<"design"> }> {
  "use cache";
  cacheLife("minutes");
  cacheTag(SHOP_TAG);
  const { data, error } = await shopDb().rpc("shop_slugs");
  const value = error ? null : parsed("shop_slugs", slugsSchema, data);
  if (!value) return { creators: [], products: [], designs: [] };
  return { creators: value.creators, products: pairs(value.products, "product"), designs: pairs(value.designs, "design") };
}
