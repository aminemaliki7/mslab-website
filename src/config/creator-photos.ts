import type { StaticImageData } from "next/image";
import foldedApparel from "@/assets/creators/folded-printed-apparel-05.webp";
import mensGraphicTee01 from "@/assets/creators/mens-graphic-tee-01.webp";
import mensGraphicTee02 from "@/assets/creators/mens-graphic-tee-02.webp";
import mensGraphicTee04 from "@/assets/creators/mens-graphic-tee-04.webp";
import mensHoodie from "@/assets/creators/mens-hoodie-03.webp";
import printedCushion from "@/assets/creators/printed-cushion-03.webp";
import printedMug from "@/assets/creators/printed-mug-02.webp";
import printedTote from "@/assets/creators/printed-tote-bag-01.webp";
import womensGraphicTee01 from "@/assets/creators/womens-graphic-tee-01.webp";
import womensGraphicTee02 from "@/assets/creators/womens-graphic-tee-02.webp";
import womensGraphicTee04 from "@/assets/creators/womens-graphic-tee-04.webp";
import womensHoodie from "@/assets/creators/womens-hoodie-03.webp";
import womensSweatshirt from "@/assets/creators/womens-sweatshirt-05.webp";

/**
 * MSLAB Creators photos (owner-supplied 2026-12-05, AI-generated; the owner approved them for use
 * on the site — src/assets/creators/CREDITS.md). They replace every earlier picture in the
 * Creators section (heat-press photo, event totes, blank Studio products) and, by owner decision
 * the same day, the live previews on product tiles (see `productPhoto`).
 */
export const CREATOR_PHOTOS = {
  foldedApparel,
  mensGraphicTee01,
  mensHoodie,
  womensGraphicTee01,
  womensHoodie,
  womensSweatshirt,
  printedCushion,
  printedMug,
  printedTote,
} satisfies Record<string, StaticImageData>;

/** next/image quality for these photos: they are enlarged from small originals, so q75 re-encoding visibly softens them (next.config.ts `images.qualities`). */
export const CREATOR_PHOTO_QUALITY = 90;

/** One photo per product type for the empty shop ("MSLAB will print them on these products"). */
export const CREATOR_PRODUCT_PHOTOS = [
  { key: "tshirt", photo: mensGraphicTee01 },
  { key: "hoodie", photo: womensHoodie },
  { key: "mug", photo: printedMug },
  { key: "tote", photo: printedTote },
] as const;

/**
 * Photos shown for a creator product that has no approved mockup yet (owner decision 2026-12-05:
 * product tiles, creator rows, cart and the product page use these instead of the live preview).
 * Several per type so a grid of T-shirts does not repeat one picture; products without a photo
 * of their type keep the live preview.
 */
const PRODUCT_POOLS: Partial<Record<string, readonly StaticImageData[]>> = {
  tshirt: [mensGraphicTee01, womensGraphicTee01, mensGraphicTee02, womensGraphicTee02, mensGraphicTee04, womensGraphicTee04],
  hoodie: [mensHoodie, womensHoodie],
  mug: [printedMug],
  tote: [printedTote],
};

/** The photo for one product: stable for the same product (`seed`: its slug) on every page. */
export function productPhoto(productKey: string, seed: string): StaticImageData | null {
  const pool = PRODUCT_POOLS[productKey];
  if (!pool?.length) return null;
  let hash = 0;
  for (const char of seed) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  return pool[hash % pool.length] ?? null;
}
