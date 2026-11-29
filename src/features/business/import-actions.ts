"use server";

import { createHash } from "node:crypto";
import { refresh } from "next/cache";
import { z } from "zod";
import { failure, fromZod, type AdminActionState } from "@/features/admin/action-state";
import { createSessionClient } from "@/lib/supabase/server";
import { businessToday } from "./dates";
import { fromRpc, notAllowed } from "./errors";
import { matchImportRow, MAX_IMPORT_ROWS } from "./item-import";
import { isBarcodeConflict, isSkuConflict } from "./item-refs";
import { PAYMENT_METHODS } from "./labels";
import { centsToDecimal, lineTotalCents, milliToDecimal } from "./money";
import { authorize } from "./permissions";
import { formFields } from "./schemas";
import { nextSku, skuPrefix } from "./sku";

/**
 * Add items — one scanned product or a whole spreadsheet (ADR-030). The browser sends rows
 * already parsed (features/business/item-import.ts); everything is validated again here.
 *  - Existing item (same barcode / reference, or same name without a code): prices updated when
 *    given, quantity added.
 *  - New item: created with an automatic reference (PRD-0001…) and its barcode.
 *  - Quantities: "stock" = stock already owned (new items: opening stock; existing: stock entry,
 *    no expense) — or "purchase" = a delivery bought (one stock-purchase expense for all lines,
 *    which raises stock and updates costs, like Recevoir).
 * Rows that fail are reported with their line number; the others are saved.
 */

export type ImportState = AdminActionState & {
  created?: number;
  updated?: number;
  stocked?: number;
  expenseId?: string;
  rowErrors?: Array<{ line: number; message: string }>;
};

const MAX_AMOUNT = 99_999_999_999_99;
const cents = z.number().int().min(0).max(MAX_AMOUNT).nullable();
const rowSchema = z.object({
  line: z.number().int().min(1),
  name: z.string().trim().max(160),
  barcode: z.string().regex(/^[!-~]{3,64}$/).nullable(),
  cost: cents,
  price: cents,
  qty: z.number().int().min(0).max(1_000_000_000).nullable(),
});
const importSchema = z.object({
  client_key: z.uuid(),
  mode: z.enum(["stock", "purchase"]),
  method: z.enum(PAYMENT_METHODS).optional().default("cash"),
  supplier_id: z
    .string()
    .trim()
    .optional()
    .transform((v) => (v ? v : null))
    .pipe(z.uuid().nullable()),
  rows: z.string().transform((value, ctx) => {
    try {
      const parsed = z.array(rowSchema).min(1).max(MAX_IMPORT_ROWS).safeParse(JSON.parse(value));
      if (parsed.success) return parsed.data;
    } catch {
      // fall through
    }
    ctx.addIssue({ code: "custom", message: "Aucune ligne valide à importer." });
    return z.NEVER;
  }),
});

/** Same import retried after a network error → same keys → the database does not add stock twice. */
function rowKey(clientKey: string, line: number): string {
  const h = createHash("sha256").update(`${clientKey}:${line}`).digest("hex");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-8${h.slice(17, 20)}-${h.slice(20, 32)}`;
}

export async function importItems(_prev: ImportState, formData: FormData): Promise<ImportState> {
  if (!(await authorize("business.products.manage"))) return notAllowed();
  const parsed = importSchema.safeParse(formFields(formData));
  if (!parsed.success) return fromZod(parsed.error);
  const v = parsed.data;
  const withQty = v.rows.some((r) => (r.qty ?? 0) > 0);
  if (withQty && !(await authorize(v.mode === "stock" ? "business.stock.manage" : "business.expenses.manage"))) return notAllowed();

  const db = await createSessionClient();
  const { data: existing, error: loadError } = await db.from("business_products").select("id, name, sku, barcode, purchase_cost, selling_price, is_archived, track_stock");
  if (loadError) return fromRpc(loadError, "import load");
  const active = existing.filter((i) => !i.is_archived);
  const archivedCodes = new Set(existing.filter((i) => i.is_archived && i.barcode).map((i) => i.barcode as string));

  const rowErrors: Array<{ line: number; message: string }> = [];
  type Planned = { line: number; qty: number; cost: number | null; itemId?: string; isNew: boolean; name: string };
  const planned: Planned[] = [];
  const toCreate: Array<{ line: number; row: (typeof v.rows)[number] }> = [];
  let updated = 0;

  for (const row of v.rows) {
    const match = matchImportRow(row, active);
    if (!match && row.barcode && archivedCodes.has(row.barcode)) {
      rowErrors.push({ line: row.line, message: "Ce code-barres appartient à un article archivé : réactivez-le." });
      continue;
    }
    if (!match && row.name.length < 2) {
      rowErrors.push({ line: row.line, message: "Nom manquant pour un nouvel article." });
      continue;
    }
    const qty = row.qty ?? 0;
    const cost = row.cost ?? (match?.purchase_cost != null ? Math.round(Number(match.purchase_cost) * 100) : null);
    if (v.mode === "purchase" && qty > 0 && cost === null) {
      rowErrors.push({ line: row.line, message: "Coût d'achat manquant." });
      continue;
    }
    if (match && qty > 0 && !match.track_stock) {
      rowErrors.push({ line: row.line, message: "Cet article ne suit pas de stock." });
      continue;
    }
    if (match) {
      const patch: { purchase_cost?: number; selling_price?: number; barcode?: string } = {};
      const asCents = (value: number | null) => (value === null ? null : Math.round(Number(value) * 100));
      if (row.cost !== null && asCents(match.purchase_cost) !== row.cost) patch.purchase_cost = Number(centsToDecimal(row.cost));
      if (row.price !== null && asCents(match.selling_price) !== row.price) patch.selling_price = Number(centsToDecimal(row.price));
      if (row.barcode && !match.barcode && match.sku?.toLowerCase() !== row.barcode.toLowerCase()) patch.barcode = row.barcode;
      // In purchase mode the cost is updated by the purchase itself (weighted by the database).
      if (v.mode === "purchase") delete patch.purchase_cost;
      if (Object.keys(patch).length > 0) {
        const { error } = await db.from("business_products").update(patch).eq("id", match.id);
        if (error) {
          rowErrors.push({ line: row.line, message: isBarcodeConflict(error) ? "Ce code-barres est déjà utilisé par un autre article." : "Mise à jour impossible." });
          continue;
        }
        updated++;
      }
      if (qty > 0) planned.push({ line: row.line, qty, cost, itemId: match.id, isNew: false, name: match.name });
    } else {
      toCreate.push({ line: row.line, row });
      if (qty > 0 && v.mode === "purchase") planned.push({ line: row.line, qty, cost, isNew: true, name: row.name });
    }
  }

  // New items in one insert, references assigned in sequence (retry once if someone took one).
  let created = 0;
  if (toCreate.length > 0) {
    const prefix = skuPrefix(null, "product");
    for (let attempt = 0; ; attempt++) {
      const { data: used } = await db.from("business_products").select("sku").ilike("sku", `${prefix}-%`);
      const taken = (used ?? []).map((r) => r.sku);
      const records = toCreate.map(({ row }) => {
        const sku = nextSku(prefix, taken);
        taken.push(sku);
        const opening = v.mode === "stock" ? (row.qty ?? 0) : 0;
        return {
          name: row.name,
          barcode: row.barcode,
          sku,
          item_type: "product" as const,
          unit: "unité",
          track_stock: true,
          purchase_cost: row.cost === null ? null : Number(centsToDecimal(row.cost)),
          selling_price: row.price === null ? null : Number(centsToDecimal(row.price)),
          // Opening stock is posted as an 'initial' movement by the database (same transaction).
          quantity_on_hand: Number(milliToDecimal(opening)),
        };
      });
      const { data: inserted, error } = await db.from("business_products").insert(records).select("id, barcode, sku");
      if (!error) {
        created = inserted.length;
        // Link planned purchase lines to the new ids (insert keeps the order of the records).
        inserted.forEach((item, i) => {
          const line = toCreate[i].line;
          const plan = planned.find((p) => p.isNew && p.line === line);
          if (plan) plan.itemId = item.id;
        });
        break;
      }
      if (isBarcodeConflict(error)) return failure("Un des codes-barres est déjà utilisé par un autre article. Réimportez le fichier pour voir la ligne concernée.");
      if (!isSkuConflict(error) || attempt === 1) return fromRpc(error, "import create");
    }
  }

  // Quantities.
  let stocked = 0;
  let expenseId: string | undefined;
  const lines = planned.filter((p) => p.itemId);
  if (v.mode === "stock") {
    for (const p of lines) {
      const { error } = await db.rpc("business_record_stock_movement", {
        p_product_id: p.itemId as string,
        p_type: "entry",
        p_quantity: Number(milliToDecimal(p.qty)),
        p_reason: "Import / ajout d'articles",
        p_unit_cost: p.cost === null ? undefined : Number(centsToDecimal(p.cost)),
        p_allow_negative: false,
        p_client_key: rowKey(v.client_key, p.line),
      });
      if (error) rowErrors.push({ line: p.line, message: "Quantité non ajoutée au stock." });
      else stocked++;
    }
    stocked += toCreate.filter(({ row }) => (row.qty ?? 0) > 0).length;
  } else if (lines.length > 0) {
    const total = lines.reduce((sum, p) => sum + lineTotalCents(p.qty, p.cost ?? 0), 0);
    const { data, error } = await db.rpc("business_record_expense", {
      p_payload: {
        client_key: v.client_key,
        label: "Réception de marchandises (import)",
        amount: centsToDecimal(total),
        treatment: "stock_purchase",
        category_id: null,
        supplier_id: v.supplier_id,
        payment_method: v.method,
        expense_date: businessToday(),
        reference: null,
        description: null,
        update_cost: true,
        items: lines.map((p) => ({ product_id: p.itemId, quantity: milliToDecimal(p.qty), unit_cost: centsToDecimal(p.cost ?? 0) })),
      },
    });
    if (error) {
      const failed = fromRpc(error, "import purchase");
      return { ...failed, created, updated, rowErrors, message: `${failed.message} Les articles ont été créés ou mis à jour, mais la livraison n'a pas été enregistrée.` };
    }
    expenseId = data;
    stocked = lines.length;
  }

  refresh();
  return { ok: true, message: "Articles enregistrés.", fieldErrors: {}, created, updated, stocked, expenseId, rowErrors };
}
