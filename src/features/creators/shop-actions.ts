"use server";

import { after } from "next/server";
import { cookies } from "next/headers";
import { z } from "zod";
import { CREATORS_ENABLED } from "@/config/features";
import { clientIpHash, echo, field, looksLikeSpam, submissionId } from "@/features/inquiries/form-guards";
import { consent, email, optionalText, requiredPhone, text } from "@/features/inquiries/schema";
import { getServerEnv } from "@/lib/server-env";
import { createPublicClient } from "@/lib/supabase/public";
import { asCreatorsClient } from "./db-types";
import { notifyShopOrder } from "./notifications";
import { ATTRIBUTION_COOKIE, cartItemsSchema, cartQuoteSchema, type CartItem, type CartQuote } from "./shop-schema";

/**
 * MSLAB Creators shop — public actions (docs/CREATOR_SHOP_PROPOSAL.md §4).
 * The cart quote always comes from the database (shop_cart_quote): the browser only sends
 * variant ids and quantities. Checkout validates everything, re-quotes the cart, then creates the
 * order through submit_shop_order (cash on delivery; prices and delivery fee from the database;
 * idempotent on the form's submission id). The order lands in the sales back office.
 */

export type CartQuoteResult = { ok: true; quote: CartQuote } | { ok: false };

export async function quoteShopCart(items: CartItem[]): Promise<CartQuoteResult> {
  if (!CREATORS_ENABLED) return { ok: false };
  const parsed = cartItemsSchema.safeParse(items);
  if (!parsed.success) return { ok: false };
  if (parsed.data.length === 0) return { ok: true, quote: { lines: [], subtotal: 0, shipping: null, total: 0 } };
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

export type CheckoutFormError = "form" | "cart" | "server" | "rateLimited";
export type CheckoutState =
  | { status: "idle" }
  | { status: "sent"; number: string }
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
  if (looksLikeSpam(formData)) return { status: "error", fieldErrors: {}, formError: "server", values };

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

  const clickId = (await cookies()).get(ATTRIBUTION_COOKIE)?.value;
  const { data, error } = await asCreatorsClient(createPublicClient()).rpc("submit_shop_order", {
    payload: {
      clientKey: submissionId(formData),
      fullName: parsed.data.fullName,
      phone: parsed.data.phone,
      email: parsed.data.email ?? null,
      city: parsed.data.city,
      address: parsed.data.address,
      notes: parsed.data.notes ?? null,
      items,
      clickId: clickId && z.uuid().safeParse(clickId).success ? clickId : null,
      ipHash: await clientIpHash(),
    },
    submission_key: getServerEnv().FORM_SUBMISSION_KEY,
  });
  if (error) {
    if (error.message.includes("rate_limited")) return { status: "error", fieldErrors: {}, formError: "rateLimited", values };
    if (error.message.includes("cart_unavailable")) return { status: "error", fieldErrors: {}, formError: "cart", values };
    console.error("[creators-shop] submit_shop_order failed", error.code);
    return { status: "error", fieldErrors: {}, formError: "server", values };
  }
  const number = data && typeof data === "object" && !Array.isArray(data) ? (data as Record<string, unknown>).number : null;
  if (typeof number !== "string") {
    console.error("[creators-shop] unexpected submit_shop_order payload");
    return { status: "error", fieldErrors: {}, formError: "server", values };
  }
  const placed = result.quote;
  after(() => notifyShopOrder({ number, quote: placed, city: parsed.data.city }));
  return { status: "sent", number };
}
