import { createClient } from "@supabase/supabase-js";
import type { CreatorsDatabase } from "@/features/creators/db-types";
import type { ShopEntity } from "@/i18n/routes";

/**
 * Shop address index for proxy.ts (MSLAB Creators): real 404 for an unknown creator, product or design
 * before the page shell streams a 200 — same reasoning and refresh rules as
 * lib/entity-slug-index.ts. In memory per server instance; any failure returns null and the
 * page decides (it validates again).
 */
type Index = { creators: Set<string>; products: Set<string>; designs: Set<string> };

const TTL_MS = 5 * 60_000;
const MIN_REFRESH_MS = 5_000;

let cache: { at: number; index: Index } | null = null;
let inflight: Promise<Index | null> | null = null;

async function load(): Promise<Index | null> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) return null;
  const db = createClient<CreatorsDatabase>(url, key, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
  const { data, error } = await db.rpc("shop_slugs");
  if (error || !data || typeof data !== "object" || Array.isArray(data)) return null;
  const { creators, products, designs } = data as { creators?: unknown; products?: unknown; designs?: unknown };
  if (!Array.isArray(creators) || !Array.isArray(products)) return null;
  const strings = (values: unknown[]) => new Set(values.filter((s): s is string => typeof s === "string"));
  return { creators: strings(creators), products: strings(products), designs: strings(Array.isArray(designs) ? designs : []) };
}

async function getIndex(forceIfOlderThan: number): Promise<Index | null> {
  const age = cache ? Date.now() - cache.at : Infinity;
  if (cache && age < forceIfOlderThan) return cache.index;
  inflight ??= load()
    .then((index) => {
      if (index) cache = { at: Date.now(), index };
      return index ?? cache?.index ?? null;
    })
    .catch(() => cache?.index ?? null)
    .finally(() => {
      inflight = null;
    });
  return inflight;
}

function known(index: Index, entity: ShopEntity): boolean {
  const c = entity.creator.toLowerCase();
  if (entity.product !== null) return index.products.has(`${c}/${entity.product.toLowerCase()}`);
  if (entity.design !== null) return index.designs.has(`${c}/${entity.design.toLowerCase()}`);
  return index.creators.has(c);
}

/** true = exists, false = unknown (404), null = index unavailable (let the page decide). */
export async function shopAddressExists(entity: ShopEntity): Promise<boolean | null> {
  const index = await getIndex(TTL_MS);
  if (!index) return null;
  if (known(index, entity)) return true;
  // Unknown: refresh once (a product may have been published a moment ago) before answering 404.
  const fresh = await getIndex(MIN_REFRESH_MS);
  if (!fresh) return null;
  return known(fresh, entity);
}
