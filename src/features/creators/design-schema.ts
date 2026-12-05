/**
 * MSLAB Creators — design submissions (migration 20261207100000_creators_designs.sql).
 * The creator uploads a design only and picks the products it should go on; MSLAB makes the
 * products. Pure module (zod only): server actions, pages and client forms. Limits mirror the
 * CHECK constraints of the migration.
 */
import { z } from "zod";

/** Products a creator may choose for a design (owner decision 2026-12-05). */
export const DESIGN_PRODUCTS = ["tshirt", "hoodie", "mug", "tote"] as const;
export type DesignProduct = (typeof DESIGN_PRODUCTS)[number];
export const isDesignProduct = (value: string): value is DesignProduct => (DESIGN_PRODUCTS as readonly string[]).includes(value);

/** 15 MB: the creator-files bucket limit. */
export const MAX_DESIGN_BYTES = 15 * 1024 * 1024;
export const DESIGN_FILE_ACCEPT = ".png,.jpg,.jpeg,.webp,.svg,.pdf,image/png,image/jpeg,image/webp,image/svg+xml,application/pdf";
export type DesignMime = "image/png" | "image/jpeg" | "image/webp" | "image/svg+xml" | "application/pdf";

export type DesignStatus = "submitted" | "under_review" | "approved" | "rejected";

const uuid = z.string().regex(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i);

/** One chosen product with the colours the creator wants (empty = MSLAB chooses). */
export const designChoiceSchema = z.object({
  productKey: z.enum(DESIGN_PRODUCTS),
  colorIds: z.array(uuid).max(20),
});
export type DesignChoice = z.infer<typeof designChoiceSchema>;

export const designFormSchema = z.object({
  title: z.string().trim().min(2, { error: "too_short" }).max(120, { error: "too_long" }),
  description: z
    .string()
    .trim()
    .max(2000, { error: "too_long" })
    .optional()
    .transform((v) => v || null),
  products: z.array(designChoiceSchema).min(1, { error: "products_required" }).max(DESIGN_PRODUCTS.length),
  rights: z.literal("on", { error: "rights_required" }),
});
export type DesignFormInput = z.output<typeof designFormSchema>;

/**
 * Address of the design page from its title: "Soleil d'Agadir" → "soleil-d-agadir".
 * Accents are dropped; a title without Latin letters (Arabic) gives "" and the database uses "design".
 */
export function designSlug(title: string): string {
  return title
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 50)
    .replace(/-+$/g, "");
}
