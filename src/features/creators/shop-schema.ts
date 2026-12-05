/**
 * MSLAB Creators shop — shapes of the public shop RPC payloads (migration
 * 20261206100000_creators_shop.sql), validated with Zod before any page uses them, and the
 * small pure helpers shared by server pages and client components (prices, localized text,
 * cart items). No secret, no request data.
 */
import { z } from "zod";
import type { Locale } from "@/i18n/config";

const localized = z.object({ fr: z.string().nullable(), ar: z.string().nullable().optional(), en: z.string().nullable().optional() });
export type LocalizedText = z.infer<typeof localized>;

/** French fallback, like every other localized field on the site (ADR-010). */
export function localizedValue(value: LocalizedText | null | undefined, locale: Locale): string {
  if (!value) return "";
  return value[locale] || value.fr || "";
}

const money = z.union([z.number(), z.string()]).transform((v) => Number(v)).pipe(z.number().finite().nonnegative());

const previewLayer = z.object({
  view: z.string().nullable(),
  text: z.string().nullable(),
  color: z.string().nullable(),
  x: z.number(),
  y: z.number(),
  w: z.number(),
});
export type PreviewLayer = z.infer<typeof previewLayer>;

const mockup = z.object({
  view: z.string().optional(),
  path: z.string().min(1).max(300),
  width: z.number().int().positive().optional(),
  height: z.number().int().positive().optional(),
});
export type ShopMockup = z.infer<typeof mockup>;

export const productCardSchema = z.object({
  id: z.uuid(),
  slug: z.string(),
  productKey: z.string(),
  title: localized,
  creator: z.object({ slug: z.string(), name: z.string() }),
  publishedAt: z.string().nullable(),
  mockups: z.array(mockup).catch([]),
  preview: z.array(previewLayer).catch([]),
  priceFrom: money.nullable(),
});
export type ShopProductCard = z.infer<typeof productCardSchema>;

const socialLink = z.object({ network: z.string(), url: z.string() });

export const creatorCardSchema = z.object({
  slug: z.string(),
  name: z.string(),
  bio: z.string().nullable(),
  avatarPath: z.string().nullable(),
  productCount: z.number().int(),
});
export type ShopCreatorCard = z.infer<typeof creatorCardSchema>;

export const creatorPageSchema = z.object({
  slug: z.string(),
  name: z.string(),
  bio: z.string().nullable(),
  avatarPath: z.string().nullable(),
  socialLinks: z.array(socialLink).catch([]),
  products: z.array(productCardSchema),
});
export type ShopCreatorPage = z.infer<typeof creatorPageSchema>;

const option = z.object({ id: z.uuid(), name: localized, hex: z.string().nullable().optional() });
export const variantSchema = z.object({
  id: z.uuid(),
  color: option.nullable(),
  size: option.nullable(),
  price: money.nullable(),
});
export type ShopVariant = z.infer<typeof variantSchema>;

export const productPageSchema = productCardSchema.extend({
  description: localized,
  creator: z.object({ slug: z.string(), name: z.string(), bio: z.string().nullable(), avatarPath: z.string().nullable() }),
  variants: z.array(variantSchema),
});
export type ShopProductPage = z.infer<typeof productPageSchema>;

export const slugsSchema = z.object({
  creators: z.array(z.string()),
  products: z.array(z.string()),
  designs: z.array(z.string()).catch([]),
});

/** Public design page: the design and every published product MSLAB made from it. */
export const designPageSchema = z.object({
  slug: z.string(),
  title: z.string(),
  description: z.string().nullable(),
  creator: z.object({ slug: z.string(), name: z.string(), bio: z.string().nullable(), avatarPath: z.string().nullable() }),
  products: z.array(productCardSchema),
});
export type ShopDesignPage = z.infer<typeof designPageSchema>;

const cartLineAvailable = productCardSchema.extend({
  variantId: z.uuid(),
  quantity: z.number().int(),
  available: z.literal(true),
  color: z.object({ name: localized, hex: z.string().nullable().optional() }).nullable(),
  size: z.object({ name: localized }).nullable(),
  unitPrice: money,
  lineTotal: money,
});
const cartLineUnavailable = z.object({ variantId: z.uuid(), quantity: z.number().int(), available: z.literal(false) });
export const cartQuoteSchema = z.object({
  lines: z.array(z.discriminatedUnion("available", [cartLineAvailable, cartLineUnavailable])),
  subtotal: money,
  /** Flat delivery fee (private.app_config shop_delivery_fee); null when not set or the cart is empty. */
  shipping: money.nullable().catch(null),
  total: money.nullable().catch(null),
});
export type CartQuote = z.infer<typeof cartQuoteSchema>;
export type CartLine = CartQuote["lines"][number];

export const overviewSchema = z.object({
  storeSlug: z.string().nullable(),
  products: z.array(
    z.object({
      id: z.uuid(),
      slug: z.string(),
      productKey: z.string(),
      status: z.string(),
      title: localized,
      statusReason: z.string().nullable(),
      publishedAt: z.string().nullable(),
    }),
  ),
  links: z.array(
    z.object({
      code: z.string(),
      isActive: z.boolean(),
      productSlug: z.string().nullable(),
      designSlug: z.string().nullable().catch(null),
      clicks30d: z.number().int(),
      clicksTotal: z.number().int(),
    }),
  ),
  designs: z
    .array(
      z.object({
        id: z.uuid(),
        slug: z.string(),
        title: z.string(),
        status: z.enum(["submitted", "under_review", "approved", "rejected"]),
        statusReason: z.string().nullable(),
        fileName: z.string(),
        filePath: z.string(),
        mimeType: z.string(),
        createdAt: z.string(),
        products: z.array(
          z.object({
            productKey: z.string(),
            colors: z.array(z.object({ id: z.uuid(), name: localized, hex: z.string().nullable() })),
            productSlug: z.string().nullable(),
            productStatus: z.string().nullable(),
          }),
        ),
      }),
    )
    .catch([]),
});
export type ShopOverview = z.infer<typeof overviewSchema>;

// ─── Cart (browser storage: variant ids and quantities only) ───────────────────
export const MAX_CART_LINES = 30;
export const MAX_LINE_QUANTITY = 20;
export const cartItemSchema = z.object({
  variantId: z.uuid(),
  quantity: z.number().int().min(1).max(MAX_LINE_QUANTITY),
});
export type CartItem = z.infer<typeof cartItemSchema>;
export const cartItemsSchema = z.array(cartItemSchema).max(MAX_CART_LINES);

// ─── Tracking link codes and the attribution cookie ───────────────────────────
export const LINK_CODE = /^[a-z0-9]{8}$/;
/** httpOnly cookie holding the random click id (names no creator; checked by the server). */
export const ATTRIBUTION_COOKIE = "mslab_ref";

// ─── Display helpers ──────────────────────────────────────────────────────────
const NUMBER_LOCALES: Record<Locale, string> = { fr: "fr-MA", ar: "ar-MA", en: "en-GB" };

/** 160 → "160", 99.5 → "99,50" (Latin digits everywhere, like the rest of the site). */
export function formatShopAmount(value: number, locale: Locale): string {
  const whole = Number.isInteger(value);
  return new Intl.NumberFormat(NUMBER_LOCALES[locale], {
    minimumFractionDigits: whole ? 0 : 2,
    maximumFractionDigits: 2,
    numberingSystem: "latn",
  }).format(value);
}
