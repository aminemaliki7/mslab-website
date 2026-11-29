"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { AdminForm } from "@/components/admin/admin-form";
import { CheckboxField } from "@/components/admin/fields";
import { Field, Input, Select } from "@/components/ui/form";
import { format } from "@/i18n/format";
import { recordExpense } from "@/features/business/expense-actions";
import { PAYMENT_METHODS } from "@/features/business/labels";
import { centsToDecimal, formatMoney, formatQty, inputAmount, inputQty, lineTotalCents, parseCents, parseMilli } from "@/features/business/money";
import { matchScannedItem } from "@/features/business/scan";
import type { ScanFeedback } from "./barcode-scanner";
import { Choice, FileInput, TextArea, TextInput } from "./fields";
import { ScanBar, unknownCodeFeedback } from "./scan-bar";
import { useBusinessT } from "./use-business-t";

type Option = { value: string; label: string };
export type StockOption = { id: string; name: string; unit: string; purchase_cost: number | null; sku: string | null; barcode: string | null };
type Line = { key: number; product_id: string; quantity: string; unit_cost: string };
type Treatment = "operating" | "stock_purchase" | "investment";

/**
 * Quick expense entry; a stock purchase adds the received items (stock + purchase cost). Received
 * items can be scanned (ADR-030): a scan adds the item at its last purchase cost, or +1 on its line.
 * Used on Finance › Expenses (stays on the page) and on Stock › Purchases › receive (opens the
 * recorded purchase).
 */
export function ExpenseForm({
  categories,
  suppliers,
  stockItems,
  today,
  initialTreatment = "operating",
  stay = true,
  defaultLabel,
  autoScan = false,
  canCreateItem = false,
}: {
  categories: Option[];
  suppliers: Option[];
  stockItems: StockOption[];
  today: string;
  initialTreatment?: Treatment;
  /** Stay on the page after saving (expenses list) instead of opening the recorded expense. */
  stay?: boolean;
  defaultLabel?: string;
  /** Open the camera as soon as the page loads (receive page with ?scan=1). */
  autoScan?: boolean;
  /** Offer "create an item with this code" when a scanned code is unknown. */
  canCreateItem?: boolean;
}) {
  const { b, lang } = useBusinessT();
  const e = b.expenses;
  const t = b.scan;
  const [treatment, setTreatment] = useState<Treatment>(initialTreatment);
  const [lines, setLines] = useState<Line[]>([]);
  const [amount, setAmount] = useState("");
  const keyRef = useRef(1);
  const linesRef = useRef<Line[]>([]);
  const byId = new Map(stockItems.map((p) => [p.id, p]));

  useEffect(() => {
    linesRef.current = lines;
  }, [lines]);

  const linesTotal = lines.reduce((sum, l) => {
    const qty = parseMilli(l.quantity);
    const cost = parseCents(l.unit_cost);
    return sum + (qty !== null && cost !== null ? lineTotalCents(qty, cost) : 0);
  }, 0);
  const update = (key: number, patch: Partial<Line>) => setLines((c) => c.map((l) => (l.key === key ? { ...l, ...patch } : l)));

  /** A scanned or typed code: add the received item, or +1 on its line. */
  const addByCode = useCallback(
    (value: string): ScanFeedback | undefined => {
      const item = matchScannedItem(stockItems, value);
      if (!item) return unknownCodeFeedback(value, canCreateItem, t);
      const current = linesRef.current;
      const existing = current.find((l) => l.product_id === item.id);
      let qtyMilli = 1000;
      let next: Line[];
      if (existing) {
        qtyMilli = (parseMilli(existing.quantity) ?? 0) + 1000;
        next = current.map((l) => (l.key === existing.key ? { ...l, quantity: inputQty(qtyMilli / 1000, lang) } : l));
      } else {
        const key = keyRef.current++;
        next = [...current, { key, product_id: item.id, quantity: "1", unit_cost: item.purchase_cost != null ? inputAmount(item.purchase_cost, lang) : "" }];
      }
      // Written to the ref at once: a second scan can arrive before React re-renders.
      linesRef.current = next;
      setLines(next);
      return { tone: "success", text: format(t.received, { name: item.name, qty: `${formatQty(qtyMilli, lang, { milli: true })} ${item.unit}` }) };
    },
    [stockItems, canCreateItem, lang, t],
  );

  return (
    <AdminForm action={recordExpense} submitLabel={e.record} encType="multipart/form-data" idempotent>
      {(state) => (
        <div className="space-y-5">
          {stay ? <input type="hidden" name="stay" value="1" /> : null}
          <input type="hidden" name="lines" value={JSON.stringify(treatment === "stock_purchase" ? lines.filter((l) => l.product_id).map(({ product_id, quantity, unit_cost }) => ({ product_id, quantity, unit_cost })) : [])} />

          <fieldset>
            <legend className="text-fg mb-2 text-sm font-medium">{e.treatment}</legend>
            <div className="grid gap-2 sm:grid-cols-3">
              {(["operating", "stock_purchase", "investment"] as const).map((v) => (
                <label key={v} className="border-line has-[:checked]:border-accent has-[:checked]:bg-accent-soft block cursor-pointer rounded-[var(--radius-control)] border p-3">
                  <input type="radio" name="treatment" value={v} checked={treatment === v} onChange={() => setTreatment(v)} className="sr-only" />
                  <span className="block text-sm font-semibold">{b.treatment[v]}</span>
                  <span className="text-fg-muted mt-0.5 block text-xs leading-snug">{b.treatmentHint[v]}</span>
                </label>
              ))}
            </div>
          </fieldset>

          <div className="grid gap-4 sm:grid-cols-2">
            <TextInput name="label" label={e.label} hint={e.labelHint} required defaultValue={defaultLabel} error={state.fieldErrors.label} />
            <Field id="amount" label={`${b.common.amount} (MAD)`} required error={state.fieldErrors.amount}>
              {(p) => <Input {...p} name="amount" value={amount} onChange={(ev) => setAmount(ev.target.value)} inputMode="decimal" autoComplete="off" dir="ltr" placeholder="0,00" />}
            </Field>
            <Choice name="category_id" label={b.common.category} options={categories} emptyLabel={b.common.noCategory} />
            <Choice name="payment_method" label={b.sales.method} options={PAYMENT_METHODS.map((m) => ({ value: m, label: b.paymentMethod[m] }))} defaultValue="cash" />
            <TextInput name="expense_date" type="date" label={e.date} required defaultValue={today} error={state.fieldErrors.expense_date} />
            <Choice name="supplier_id" label={b.common.supplier} options={suppliers} emptyLabel={b.common.none} />
          </div>

          {treatment === "stock_purchase" ? (
            <fieldset className="bg-surface space-y-3 rounded-[var(--radius-card)] p-4">
              <legend className="sr-only">{e.stockLines}</legend>
              <p className="text-sm font-semibold">{e.stockLines}</p>
              <p className="text-fg-muted -mt-2 text-xs">{e.stockLinesHint}</p>
              <ScanBar
                onCode={addByCode}
                hint={t.deliveryHint}
                autoScan={autoScan}
                footer={format(t.basket, { count: lines.length, total: formatMoney(linesTotal, lang, { cents: true }) })}
              />
              {lines.map((line) => {
                const product = byId.get(line.product_id);
                return (
                  <div key={line.key} className="grid items-end gap-3 sm:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,1fr)_auto]">
                    <Field id={`exp-line-${line.key}`} label={b.itemType.product}>
                      {(p) => (
                        <Select
                          {...p}
                          value={line.product_id}
                          onChange={(ev) => {
                            const picked = byId.get(ev.target.value);
                            update(line.key, { product_id: ev.target.value, unit_cost: picked?.purchase_cost != null ? inputAmount(picked.purchase_cost, lang) : line.unit_cost });
                          }}
                        >
                          <option value="">{b.sales.chooseProduct}</option>
                          {stockItems.map((o) => (
                            <option key={o.id} value={o.id}>
                              {o.name}
                            </option>
                          ))}
                        </Select>
                      )}
                    </Field>
                    <Field id={`exp-qty-${line.key}`} label={product ? `${b.common.quantity} (${product.unit})` : b.common.quantity}>
                      {(p) => <Input {...p} value={line.quantity} inputMode="decimal" dir="ltr" onChange={(ev) => update(line.key, { quantity: ev.target.value })} />}
                    </Field>
                    <Field id={`exp-cost-${line.key}`} label={e.unitCost}>
                      {(p) => <Input {...p} value={line.unit_cost} inputMode="decimal" dir="ltr" placeholder="0,00" onChange={(ev) => update(line.key, { unit_cost: ev.target.value })} />}
                    </Field>
                    <button type="button" onClick={() => setLines((c) => c.filter((l) => l.key !== line.key))} className="text-danger min-h-11 px-2 text-sm font-medium">
                      {b.common.remove}
                    </button>
                  </div>
                );
              })}
              <div className="flex flex-wrap items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={() => {
                    const key = keyRef.current++;
                    setLines((c) => [...c, { key, product_id: "", quantity: "1", unit_cost: "" }]);
                  }}
                  className="border-line-strong hover:border-accent inline-flex min-h-11 items-center rounded-[var(--radius-control)] border px-4 text-sm font-semibold"
                >
                  {e.addLine}
                </button>
                <p className="text-sm">
                  {e.linesTotal} : <strong className="tabular-nums" dir="ltr">{formatMoney(linesTotal, lang, { cents: true })}</strong>
                </p>
              </div>
              {linesTotal > 0 && parseCents(amount) !== linesTotal ? (
                <button
                  type="button"
                  onClick={() => setAmount(lang === "fr" ? centsToDecimal(linesTotal).replace(".", ",") : centsToDecimal(linesTotal))}
                  className="text-accent min-h-11 text-sm font-semibold underline-offset-4 hover:underline"
                >
                  {format(t.useItemsTotal, { total: formatMoney(linesTotal, lang, { cents: true }) })}
                </button>
              ) : null}
              <CheckboxField name="update_cost" label={e.updateCost} checked />
            </fieldset>
          ) : null}

          <details className="border-line rounded-[var(--radius-card)] border">
            <summary className="flex min-h-12 cursor-pointer items-center px-4 text-sm font-semibold">
              {e.reference} · {e.receipt} · {b.common.description}
            </summary>
            <div className="border-line space-y-4 border-t p-4">
              <TextInput name="reference" label={e.reference} maxLength={120} error={state.fieldErrors.reference} />
              <FileInput name="receipt" label={e.receipt} hint={b.common.fileHint} error={state.fieldErrors.receipt} />
              <TextArea name="description" label={b.common.description} maxLength={2000} />
            </div>
          </details>
        </div>
      )}
    </AdminForm>
  );
}
