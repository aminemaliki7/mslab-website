"use server";

import { z } from "zod";
import { CREATORS_ENABLED } from "@/config/features";
import { echo, field, looksLikeSpam } from "@/features/inquiries/form-guards";
import { consent, email, optionalText, requiredPhone, text } from "@/features/inquiries/schema";
import { createPublicClient } from "@/lib/supabase/public";
import { asCreatorsClient } from "./db-types";
import { cartItemsSchema, cartQuoteSchema, type CartItem, type CartQuote } from "./shop-schema";

/**
 * MSLAB Creators shop — public actions (docs/CREATOR_SHOP_PROPOSAL.md §4).
 * The cart quote always comes from the database (shop_cart_quote): the browser only sends
 * variant ids and quantities. Checkout validates everything, re-quotes the cart, then stops:
 * order intake is Phase 4 and waits for decision D7 — nothing is written.
 */

export type CartQuoteResult = { ok: true; quote: CartQuote } | { ok: false };

export async function quoteShopCart(items: CartItem[]): Promise<CartQuoteResult> {
  if (!CREATORS_ENABLED) return { ok: false };
  const parsed = cartItemsSchema.safeParse(items);
  if (!parsed.success) return { ok: false };
  if (parsed.data.length === 0) return { ok: true, quote: { lines: [], subtotal: 0 } };
  return quote(parsed.data);
}

async function quote(items: CartItem[]): Promise<CartQuoteResult> {
  const { data, error } = await asCreatorsClient(createPublicClient()).rpc("shop_cart_quote", {
    p_items: items.map((item) => ({ variantId: item.variantId, quantity: item.quantity })),
  });
  if (error) {
    console.error("[creators-shop] shop_cart_quote failed", error.code);
    return { ok: false };
  }
  const result = cartQuoteSchema.safeParse(data);
  if (!result.success) {
    console.error("[creators-shop] unexpected shop_cart_quote payload");
    return { ok: false };
  }
  return { ok: true, quote: result.data };
}

export type CheckoutFormError = "form" | "cart" | "server";
export type CheckoutState =
  | { status: "idle" }
  | { status: "not_open" }
  | { status: "error"; fieldErrors: Record<string, string>; formError: CheckoutFormError; values: Record<string, string> };

const TEXT_FIELDS = ["fullName", "phone", "email", "city", "address", "notes"];

const checkoutSchema = z.object({
  fullName: text(2, 120),
  phone: requiredPhone,
  email: z
    .string()
    .trim()
    .optional()
    .transform((v) => v || undefined)
    .pipe(email.optional()),
  city: text(2, 80),
  address: text(5, 300),
  notes: optionalText(1000),
  consent,
});

/** Map Zod issue codes to the checkout's short error keys (dictionary creatorShop.checkout.errors). */
function fieldError(code: string): string {
  if (code === "invalid_phone") return "phone";
  if (code === "invalid_email") return "email";
  if (code === "consent_required") return "consent";
  return "required";
}

function readCart(formData: FormData): CartItem[] | null {
  try {
    const parsed = cartItemsSchema.min(1).safeParse(JSON.parse(field(formData, "cart") ?? "[]"));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

export async function submitShopCheckout(_prev: CheckoutState, formData: FormData): Promise<CheckoutState> {
  const values = echo(formData, TEXT_FIELDS);
  if (!CREATORS_ENABLED) return { status: "error", fieldErrors: {}, formError: "server", values };
  if (looksLikeSpam(formData)) return { status: "not_open" };

  const parsed = checkoutSchema.safeParse({
    fullName: field(formData, "fullName"),
    phone: field(formData, "phone"),
    email: field(formData, "email"),
    city: field(formData, "city"),
    address: field(formData, "address"),
    notes: field(formData, "notes"),
    consent: field(formData, "consent"),
  });
  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {};
    for (const issue of parsed.error.issues) {
      const key = String(issue.path[0] ?? "");
      if (key && !fieldErrors[key]) fieldErrors[key] = fieldError(issue.message);
    }
    return { status: "error", fieldErrors, formError: "form", values };
  }

  const items = readCart(formData);
  if (!items) return { status: "error", fieldErrors: {}, formError: "cart", values };
  const result = await quote(items);
  if (!result.ok) return { status: "error", fieldErrors: {}, formError: "server", values };
  if (result.quote.lines.some((line) => !line.available)) return { status: "error", fieldErrors: {}, formError: "cart", values };

  // TODO(D7): Phase 4 — create the order (submit_shop_order RPC) once order intake is decided.
  return { status: "not_open" };
}
