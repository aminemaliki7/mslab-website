import { createClient } from "@supabase/supabase-js";
import type { CreatorsDatabase } from "@/features/creators/db-types";

/**
 * Shop address index for proxy.ts (MSLAB Creators): real 404 for an unknown creator or product
 * before the page shell streams a 200 — same reasoning and refresh rules as
 * lib/entity-slug-index.ts. In memory per server instance; any failure returns null and the
 * page decides (it validates again).
 */
type Index = { creators: Set<string>; products: Set<string> };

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
  const { creators, products } = data as { creators?: unknown; products?: unknown };
  if (!Array.isArray(creators) || !Array.isArray(products)) return null;
  return {
    creators: new Set(creators.filter((s): s is string => typeof s === "string")),
    products: new Set(products.filter((s): s is string => typeof s === "string")),
  };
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

const known = (index: Index, creator: string, product: string | null) =>
  product === null ? index.creators.has(creator) : index.products.has(`${creator}/${product}`);

/** true = exists, false = unknown (404), null = index unavailable (let the page decide). */
export async function shopAddressExists(creator: string, product: string | null): Promise<boolean | null> {
  const c = creator.toLowerCase();
  const p = product?.toLowerCase() ?? null;
  const index = await getIndex(TTL_MS);
  if (!index) return null;
  if (known(index, c, p)) return true;
  // Unknown: refresh once (a product may have been published a moment ago) before answering 404.
  const fresh = await getIndex(MIN_REFRESH_MS);
  if (!fresh) return null;
  return known(fresh, c, p);
}
