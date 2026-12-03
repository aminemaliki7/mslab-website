"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import { failure, fromZod, type AdminActionState } from "@/features/admin/action-state";
import { createSessionClient } from "@/lib/supabase/server";
import { businessToday } from "./dates";
import { isStorableCode, normalizeScannedCode } from "./barcode";
import { fromRpc, notAllowed } from "./errors";
import { automaticSku, BARCODE_TAKEN, isBarcodeConflict, isSkuConflict } from "./item-refs";
import { PAYMENT_METHODS } from "./labels";
import { centsToDecimal, lineTotalCents, milliToDecimal, parseCents, parseMilli } from "./money";
import { authorize } from "./permissions";
import { formFields } from "./schemas";

/**
 * One-tap scanner flows (ADR-030): the member only scans; everything else is filled in here.
 *  - quickSale: counter sale — walk-in unless a customer is chosen, paid in full (default) and
 *    handed over (status "delivered", default). Same business_record_sale RPC as the full form:
 *    stock exit, sale number, payment — one transaction.
 *  - quickReceive: goods receipt — label, today's date, amount = items total, nature "stock
 *    purchase", purchase cost updated. Same business_record_expense RPC as the full form.
 *  - quickCreateItem: an unknown barcode becomes an item (reference assigned automatically).
 * Totals are always computed here from the lines; the browser never sends an amount.
 */

export type QuickState = AdminActionState & { id?: string; number?: string; item?: QuickItem };
export type QuickItem = {
  id: string;
  name: string;
  sku: string | null;
  barcode: string | null;
  unit: string;
  item_type: "product" | "material" | "service";
  track_stock: boolean;
  quantity_on_hand: number;
  selling_price: number | null;
  purchase_cost: number | null;
};

const lineSchema = z.object({ product_id: z.uuid(), quantity: z.string().max(20), price: z.string().max(20) });
const linesField = z.string().transform((value, ctx) => {
  try {
    const parsed = z.array(lineSchema).min(1).max(100).safeParse(JSON.parse(value));
    if (parsed.success) return parsed.data;
  } catch {
    // fall through
  }
  ctx.addIssue({ code: "custom", message: "Scannez au moins un article." });
  return z.NEVER;
});
const uuidOrNull = z
  .string()
  .trim()
  .optional()
  .transform((v) => (v ? v : null))
  .pipe(z.uuid().nullable());
const on = z
  .string()
  .optional()
  .transform((v) => v === "on" || v === "true");

/** Lines → RPC items (decimal strings) + total in cents, or the 1-based index of an invalid line. */
function priceLines(lines: z.infer<typeof lineSchema>[]): { items: Array<{ product_id: string; quantity: string; price: string }>; total: number } | { invalid: number } {
  const items: Array<{ product_id: string; quantity: string; price: string }> = [];
  let total = 0;
  for (const [index, line] of lines.entries()) {
    const qty = parseMilli(line.quantity);
    const price = parseCents(line.price);
    if (!qty || qty <= 0 || price === null || price < 0) return { invalid: index + 1 };
    total += lineTotalCents(qty, price);
    items.push({ product_id: line.product_id, quantity: milliToDecimal(qty), price: centsToDecimal(price) });
  }
  return { items, total };
}

const saleSchema = z.object({
  client_key: z.uuid(),
  lines: linesField,
  method: z.enum(PAYMENT_METHODS),
  paid: on,
  delivered: on,
  customer_id: uuidOrNull,
});

export async function quickSale(_prev: QuickState, formData: FormData): Promise<QuickState> {
  if (!(await authorize("business.sales.manage"))) return notAllowed();
  const parsed = saleSchema.safeParse(formFields(formData));
  if (!parsed.success) return fromZod(parsed.error);
  const v = parsed.data;
  const priced = priceLines(v.lines);
  if ("invalid" in priced) return failure(`Ligne ${priced.invalid} invalide.`);

  const db = await createSessionClient();
  const { data: saleId, error } = await db.rpc("business_record_sale", {
    p_payload: {
      client_key: v.client_key,
      customer_id: v.customer_id,
      order_status: v.delivered ? "delivered" : "new",
      allow_negative: false,
      items: priced.items.map((i) => ({ line_kind: "product", product_id: i.product_id, description: null, quantity: i.quantity, unit_price: i.price, discount_amount: "0.00" })),
      payment: v.paid && priced.total > 0 ? { amount: centsToDecimal(priced.total), method: v.method, reference: null } : null,
    },
  });
  if (error) return fromRpc(error, "quick sale");
  const { data: sale } = await db.from("business_sales").select("number").eq("id", saleId).maybeSingle();
  refresh();
  return { ok: true, message: "Vente enregistrée.", fieldErrors: {}, id: saleId, number: sale?.number ?? undefined };
}

const receiveSchema = z.object({
  client_key: z.uuid(),
  lines: linesField,
  method: z.enum(PAYMENT_METHODS),
  supplier_id: uuidOrNull,
});

export async function quickReceive(_prev: QuickState, formData: FormData): Promise<QuickState> {
  if (!(await authorize("business.expenses.manage"))) return notAllowed();
  const parsed = receiveSchema.safeParse(formFields(formData));
  if (!parsed.success) return fromZod(parsed.error);
  const v = parsed.data;
  const priced = priceLines(v.lines);
  if ("invalid" in priced) return failure(`Ligne ${priced.invalid} invalide.`);
  if (priced.total <= 0) return failure("Indiquez le coût d'achat des articles reçus.");

  const db = await createSessionClient();
  const { data: expenseId, error } = await db.rpc("business_record_expense", {
    p_payload: {
      client_key: v.client_key,
      label: "Réception de marchandises",
      amount: centsToDecimal(priced.total),
      treatment: "stock_purchase",
      category_id: null,
      supplier_id: v.supplier_id,
      payment_method: v.method,
      expense_date: businessToday(),
      reference: null,
      description: null,
      update_cost: true,
      items: priced.items.map((i) => ({ product_id: i.product_id, quantity: i.quantity, unit_cost: i.price })),
    },
  });
  if (error) return fromRpc(error, "quick receive");
  refresh();
  return { ok: true, message: "Réception enregistrée.", fieldErrors: {}, id: expenseId };
}

const itemSchema = z.object({
  name: z.string().trim().min(2, { error: "Valeur trop courte ou manquante." }).max(160),
  barcode: z
    .string()
    .transform((v) => normalizeScannedCode(v))
    .refine(isStorableCode, { error: "Code-barres invalide (3 à 64 caractères, sans espace)." }),
  purchase_cost: z.string().max(20).optional(),
  selling_price: z.string().max(20).optional(),
});

export async function quickCreateItem(_prev: QuickState, formData: FormData): Promise<QuickState> {
  if (!(await authorize("business.products.manage"))) return notAllowed();
  const parsed = itemSchema.safeParse(formFields(formData));
  if (!parsed.success) return fromZod(parsed.error);
  const v = parsed.data;
  const cost = v.purchase_cost?.trim() ? parseCents(v.purchase_cost) : null;
  const price = v.selling_price?.trim() ? parseCents(v.selling_price) : null;
  if (v.purchase_cost?.trim() && (cost === null || cost < 0)) return failure("Montant invalide.", { purchase_cost: "Montant invalide." });
  if (v.selling_price?.trim() && (price === null || price < 0)) return failure("Montant invalide.", { selling_price: "Montant invalide." });

  const db = await createSessionClient();
  for (let attempt = 0; ; attempt++) {
    const sku = await automaticSku(db, null, "product");
    const { data, error } = await db
      .from("business_products")
      .insert({
        name: v.name,
        barcode: v.barcode,
        sku,
        item_type: "product",
        unit: "unité",
        track_stock: true,
        quantity_on_hand: 0,
        purchase_cost: cost === null ? null : Number(centsToDecimal(cost)),
        selling_price: price === null ? null : Number(centsToDecimal(price)),
      })
      .select("id, name, sku, barcode, unit, item_type, track_stock, quantity_on_hand, selling_price, purchase_cost")
      .single();
    if (!error) return { ok: true, message: "Article créé.", fieldErrors: {}, item: data };
    if (isBarcodeConflict(error)) return failure(BARCODE_TAKEN, { barcode: BARCODE_TAKEN });
    if (!isSkuConflict(error) || attempt === 2) return fromRpc(error, "quick create item");
  }
}
