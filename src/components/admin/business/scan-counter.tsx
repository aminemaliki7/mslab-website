"use client";

import Link from "next/link";
import { startTransition, useActionState, useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { idle } from "@/features/admin/action-state";
import { translateErrors, translateMessage } from "@/features/admin/dictionary";
import { format } from "@/i18n/format";
import { PAYMENT_METHODS } from "@/features/business/labels";
import { dbMilli, formatMoney, formatQty, inputAmount, inputQty, lineTotalCents, parseCents, parseMilli } from "@/features/business/money";
import { quickCreateItem, quickReceive, quickSale, type QuickItem, type QuickState } from "@/features/business/quick-actions";
import { matchScannedItem } from "@/features/business/scan";
import type { ScanFeedback } from "./barcode-scanner";
import { ScanBar } from "./scan-bar";
import { useBusinessT } from "./use-business-t";

type Mode = "sell" | "receive";
type Line = { key: number; product_id: string; qty: string; price: string };
type Option = { value: string; label: string };
type Done = { text: string; href: string; labelsHref?: string };

/**
 * One-screen scanner flows (ADR-030): the member scans, checks the basket, taps one button.
 * Everything else is filled in by the server (quick-actions.ts): sale → walk-in, paid in full,
 * handed over; delivery → label, date, amount, purchase cost. The defaults stay visible and can be
 * changed with one tap (paid / handed over for bulk orders delivered later).
 */
export function ScanCounter({
  mode,
  items: serverItems,
  parties,
  autoScan,
  canCreateItem,
  canReceive,
}: {
  mode: Mode;
  items: QuickItem[];
  /** Customers (sell) or suppliers (receive), all optional. */
  parties: Option[];
  autoScan: boolean;
  canCreateItem: boolean;
  canReceive: boolean;
}) {
  const { b, lang } = useBusinessT();
  const q = b.quick;
  const [created, setCreated] = useState<QuickItem[]>([]);
  const items = useMemo(() => [...serverItems, ...created.filter((c) => !serverItems.some((s) => s.id === c.id))], [serverItems, created]);
  const byId = useMemo(() => new Map(items.map((i) => [i.id, i])), [items]);

  const [lines, setLines] = useState<Line[]>([]);
  const linesRef = useRef<Line[]>([]);
  const keyRef = useRef(1);
  const clientKey = useRef<string | null>(null);
  const [scanOpen, setScanOpen] = useState(autoScan);
  const [method, setMethod] = useState<(typeof PAYMENT_METHODS)[number]>("cash");
  const [paid, setPaid] = useState(true);
  const [delivered, setDelivered] = useState(true);
  const [party, setParty] = useState("");
  const [newCode, setNewCode] = useState<string | null>(null);
  const [done, setDone] = useState<Done | null>(null);

  useEffect(() => {
    linesRef.current = lines;
  }, [lines]);

  const priceOf = useCallback((item: QuickItem) => {
    const value = mode === "sell" ? item.selling_price : item.purchase_cost;
    return value != null ? inputAmount(value, lang) : "";
  }, [mode, lang]);

  /** Adds the item, or +1 on its line. Returns the scanner feedback text. */
  const addItem = useCallback(
    (item: QuickItem): ScanFeedback => {
      const current = linesRef.current;
      const existing = current.find((l) => l.product_id === item.id);
      let qtyMilli = 1000;
      let next: Line[];
      if (existing) {
        qtyMilli = (parseMilli(existing.qty) ?? 0) + 1000;
        next = current.map((l) => (l.key === existing.key ? { ...l, qty: inputQty(qtyMilli / 1000, lang) } : l));
      } else {
        next = [...current, { key: keyRef.current++, product_id: item.id, qty: "1", price: priceOf(item) }];
      }
      linesRef.current = next;
      setLines(next);
      setDone(null);
      const template = mode === "sell" ? b.scan.added : b.scan.received;
      return { tone: "success", text: format(template, { name: item.name, qty: `${formatQty(qtyMilli, lang, { milli: true })} ${item.unit}` }) };
    },
    [b.scan, lang, mode, priceOf],
  );

  const onCode = useCallback(
    (code: string): ScanFeedback => {
      const item = matchScannedItem(items, code);
      if (item) return addItem(item);
      if (mode === "receive" && canCreateItem) {
        return {
          tone: "danger",
          text: format(b.scan.unknown, { code }),
          action: (
            <button
              type="button"
              onClick={() => {
                setNewCode(code);
                setScanOpen(false);
              }}
              className="rounded-md bg-white px-3 py-1.5 text-sm font-semibold text-black"
            >
              {q.createItem}
            </button>
          ),
        };
      }
      return {
        tone: "danger",
        text: mode === "sell" ? format(q.unknownSell, { code }) : format(b.scan.unknown, { code }),
        action:
          mode === "sell" && canReceive ? (
            <Link href="/admin/inventory/receive?scan=1" target="_blank" rel="noopener" className="underline underline-offset-4">
              {q.receiveLink}
            </Link>
          ) : undefined,
      };
    },
    [items, addItem, mode, canCreateItem, canReceive, b.scan, q],
  );

  const totals = lines.map((l) => {
    const qty = parseMilli(l.qty);
    const price = parseCents(l.price);
    return qty !== null && price !== null ? lineTotalCents(qty, price) : null;
  });
  const total = totals.reduce<number>((s, v) => s + (v ?? 0), 0);
  const money = (cents: number) => formatMoney(cents, lang, { cents: true });
  const shortStock = mode === "sell" && lines.some((l) => {
    const item = byId.get(l.product_id);
    return item?.track_stock && (parseMilli(l.qty) ?? 0) > dbMilli(item.quantity_on_hand);
  });
  const incomplete = totals.some((v) => v === null);

  const update = (key: number, patch: Partial<Line>) => setLines((c) => c.map((l) => (l.key === key ? { ...l, ...patch } : l)));
  const step = (line: Line, delta: number) => {
    const qty = Math.max(1000, (parseMilli(line.qty) ?? 1000) + delta * 1000);
    update(line.key, { qty: inputQty(qty / 1000, lang) });
  };

  const [state, submitAction, pending] = useActionState(async (prev: QuickState, data: FormData): Promise<QuickState> => {
    const sent = linesRef.current;
    const result = mode === "sell" ? await quickSale(prev, data) : await quickReceive(prev, data);
    clientKey.current = null;
    if (result.ok && result.id) {
      // Labels for the received items that carry no manufacturer barcode (MSLAB reference labels).
      const labelItems = sent
        .map((l) => ({ item: byId.get(l.product_id), qty: Math.ceil((parseMilli(l.qty) ?? 0) / 1000) }))
        .filter((x) => x.item && !x.item.barcode && x.item.sku && x.qty > 0)
        .map((x) => `${x.item!.id}:${Math.min(x.qty, 200)}`);
      setDone(
        mode === "sell"
          ? { text: format(q.saleDone, { number: result.number ?? "" }), href: `/admin/sales/orders/${result.id}` }
          : { text: q.receiveDone, href: `/admin/finance/expenses/${result.id}`, labelsHref: labelItems.length ? `/admin/inventory/labels?items=${labelItems.join(",")}` : undefined },
      );
      linesRef.current = [];
      setLines([]);
      setParty("");
      setPaid(true);
      setDelivered(true);
    }
    return result;
  }, idle);

  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (pending || lines.length === 0) return;
    const data = new FormData(e.currentTarget);
    clientKey.current ??= crypto.randomUUID();
    data.set("client_key", clientKey.current);
    startTransition(() => submitAction(data));
  }

  const payload = JSON.stringify(lines.map((l) => ({ product_id: l.product_id, quantity: l.qty, price: l.price })));
  const error = state.ok === false ? translateMessage(state.message ?? "", lang) : null;
  const buttonLabel = format(mode === "receive" ? q.receive : paid ? q.sell : q.sellUnpaid, { total: money(total) });

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <ScanBar
        onCode={onCode}
        hint={mode === "sell" ? b.scan.hint : b.scan.deliveryHint}
        open={scanOpen}
        onOpenChange={setScanOpen}
        footer={format(b.scan.basket, { count: lines.length, total: money(total) })}
      />

      {done ? (
        <div role="status" className="bg-success-soft text-success flex flex-wrap items-center gap-x-4 gap-y-1 rounded-[var(--radius-card)] px-4 py-3 text-sm font-semibold">
          <span>{done.text}</span>
          <Link href={done.href} className="underline underline-offset-4">
            {q.view}
          </Link>
          {done.labelsHref ? (
            <Link href={done.labelsHref} className="underline underline-offset-4">
              {q.printLabels}
            </Link>
          ) : null}
        </div>
      ) : null}

      {newCode ? (
        <NewItemForm
          code={newCode}
          onCancel={() => setNewCode(null)}
          onCreated={(item) => {
            setCreated((c) => [...c, item]);
            addItem(item);
            setNewCode(null);
            setScanOpen(true);
          }}
        />
      ) : null}

      <form onSubmit={submit} className="space-y-4" noValidate>
        <input type="hidden" name="lines" value={payload} />

        {lines.length === 0 ? (
          <p className="border-line text-fg-muted rounded-[var(--radius-card)] border border-dashed px-4 py-8 text-center text-sm">{q.empty}</p>
        ) : (
          <ul className="border-line bg-bg divide-line divide-y rounded-[var(--radius-card)] border">
            {lines.map((line, index) => {
              const item = byId.get(line.product_id);
              if (!item) return null;
              const lineTotal = totals[index];
              const short = mode === "sell" && item.track_stock && (parseMilli(line.qty) ?? 0) > dbMilli(item.quantity_on_hand);
              return (
                <li key={line.key} className="flex flex-wrap items-center gap-x-3 gap-y-2 px-3 py-3 sm:px-4">
                  <div className="min-w-0 flex-1 basis-40">
                    <p dir="auto" className="truncate text-sm font-semibold">{item.name}</p>
                    <p className="text-fg-muted text-xs">
                      <span className="font-mono" dir="ltr">{item.sku}</span>
                      {mode === "sell" && item.track_stock ? (
                        <span className={short ? "text-danger ms-2 font-semibold" : "ms-2"}>
                          {short ? q.notEnough : format(q.inStock, { qty: `${formatQty(item.quantity_on_hand, lang)} ${item.unit}` })}
                        </span>
                      ) : null}
                    </p>
                  </div>
                  <div className="flex items-center" dir="ltr">
                    <button type="button" aria-label={q.less} onClick={() => step(line, -1)} className="border-line-strong hover:bg-surface size-11 rounded-s-[var(--radius-control)] border text-lg font-semibold">
                      −
                    </button>
                    <input
                      aria-label={`${b.common.quantity} — ${item.name}`}
                      value={line.qty}
                      inputMode="decimal"
                      onChange={(e) => update(line.key, { qty: e.target.value })}
                      className="border-line-strong h-11 w-16 border-y text-center tabular-nums"
                    />
                    <button type="button" aria-label={q.more} onClick={() => step(line, 1)} className="border-line-strong hover:bg-surface size-11 rounded-e-[var(--radius-control)] border text-lg font-semibold">
                      +
                    </button>
                  </div>
                  <label className="flex items-center gap-1.5 text-xs">
                    <span className="text-fg-muted">{mode === "sell" ? q.price : q.cost}</span>
                    <input
                      value={line.price}
                      inputMode="decimal"
                      dir="ltr"
                      placeholder={q.priceMissing}
                      onChange={(e) => update(line.key, { price: e.target.value })}
                      className={`h-11 w-24 rounded-[var(--radius-control)] border px-2 text-end text-sm tabular-nums ${line.price.trim() ? "border-line-strong" : "border-danger"}`}
                    />
                  </label>
                  <p className="w-24 text-end text-sm font-semibold tabular-nums" dir="ltr">
                    {lineTotal === null ? "—" : money(lineTotal)}
                  </p>
                  <button type="button" aria-label={q.remove} onClick={() => setLines((c) => c.filter((l) => l.key !== line.key))} className="text-danger hover:bg-danger-soft size-11 rounded-[var(--radius-control)] text-xl leading-none">
                    ×
                  </button>
                </li>
              );
            })}
          </ul>
        )}

        {/* Defaults, visible and one tap to change. */}
        <div className="border-line bg-bg space-y-3 rounded-[var(--radius-card)] border p-4">
          <fieldset>
            <legend className="text-fg-muted mb-1.5 text-xs font-medium">{q.method}</legend>
            <div className="flex flex-wrap gap-2">
              {PAYMENT_METHODS.map((m) => (
                <label key={m} className="border-line has-[:checked]:border-primary has-[:checked]:bg-primary has-[:checked]:text-on-primary inline-flex min-h-11 cursor-pointer items-center rounded-full border px-4 text-sm font-medium">
                  <input type="radio" name="method" value={m} checked={method === m} onChange={() => setMethod(m)} className="sr-only" />
                  {b.paymentMethod[m]}
                </label>
              ))}
            </div>
          </fieldset>
          {mode === "sell" ? (
            <div className="flex flex-wrap gap-x-6 gap-y-2">
              <label className="flex min-h-11 items-center gap-2 text-sm font-medium">
                <input type="checkbox" name="paid" checked={paid} onChange={(e) => setPaid(e.target.checked)} className="accent-accent size-5" />
                {q.paidNow}
              </label>
              <label className="flex min-h-11 items-center gap-2 text-sm font-medium">
                <input type="checkbox" name="delivered" checked={delivered} onChange={(e) => setDelivered(e.target.checked)} className="accent-accent size-5" />
                {q.handedOver}
              </label>
              {!delivered ? <p className="text-fg-muted w-full text-xs">{q.handedOverHint}</p> : null}
            </div>
          ) : null}
          {parties.length > 0 ? (
            <label className="grid gap-1 text-sm">
              <span className="text-fg-muted text-xs font-medium">{mode === "sell" ? q.customer : q.supplier}</span>
              <select
                name={mode === "sell" ? "customer_id" : "supplier_id"}
                value={party}
                onChange={(e) => setParty(e.target.value)}
                className="border-line-strong bg-bg select-control h-11 rounded-[var(--radius-control)] border px-3 pe-10"
              >
                <option value="">{mode === "sell" ? b.common.walkIn : b.common.none}</option>
                {parties.map((p) => (
                  <option key={p.value} value={p.value}>
                    {p.label}
                  </option>
                ))}
              </select>
            </label>
          ) : null}
        </div>

        <div className="border-line bg-bg/95 sticky bottom-[calc(4.25rem+env(safe-area-inset-bottom))] z-20 space-y-2 rounded-[var(--radius-card)] border p-3 backdrop-blur lg:bottom-4">
          {error ? (
            <p role="alert" className="text-danger text-sm font-medium">
              {error}
              {Object.values(translateErrors(state.fieldErrors, lang)).filter((m) => m !== error).map((m) => ` ${m}`)}
            </p>
          ) : null}
          <button
            type="submit"
            disabled={pending || lines.length === 0 || incomplete || shortStock}
            className="bg-primary text-on-primary hover:bg-primary-hover flex min-h-14 w-full items-center justify-center rounded-[var(--radius-control)] px-5 text-base font-semibold disabled:opacity-50"
          >
            {pending ? q.saving : buttonLabel}
          </button>
        </div>
      </form>
    </div>
  );
}

/** Unknown barcode while receiving: name (+ optional prices) → item created with this barcode. */
function NewItemForm({ code, onCancel, onCreated }: { code: string; onCancel: () => void; onCreated: (item: QuickItem) => void }) {
  const { b, lang } = useBusinessT();
  const q = b.quick;
  const [state, action, pending] = useActionState(async (prev: QuickState, data: FormData): Promise<QuickState> => {
    const result = await quickCreateItem(prev, data);
    if (result.ok && result.item) onCreated(result.item);
    return result;
  }, idle);
  const errors = translateErrors(state.fieldErrors, lang);
  const field = "border-line-strong bg-bg h-11 w-full rounded-[var(--radius-control)] border px-3";
  return (
    <form action={action} className="border-primary bg-bg space-y-3 rounded-[var(--radius-card)] border-2 p-4">
      <div>
        <h2 className="text-base font-semibold">{q.newItemTitle}</h2>
        <p className="text-fg-muted text-xs">{q.newItemHint}</p>
        <p className="mt-1 font-mono text-sm" dir="ltr">{code}</p>
      </div>
      <input type="hidden" name="barcode" value={code} />
      <label className="grid gap-1 text-sm font-medium">
        {q.name}
        <input name="name" required autoFocus dir="auto" maxLength={160} className={field} />
        {errors.name ? <span className="text-danger text-xs">{errors.name}</span> : null}
      </label>
      <div className="grid grid-cols-2 gap-3">
        <label className="grid gap-1 text-sm font-medium">
          {b.products.purchaseCost}
          <input name="purchase_cost" inputMode="decimal" dir="ltr" placeholder="0,00" className={field} />
          {errors.purchase_cost ? <span className="text-danger text-xs">{errors.purchase_cost}</span> : null}
        </label>
        <label className="grid gap-1 text-sm font-medium">
          {b.products.sellingPrice}
          <input name="selling_price" inputMode="decimal" dir="ltr" placeholder="0,00" className={field} />
          {errors.selling_price ? <span className="text-danger text-xs">{errors.selling_price}</span> : null}
        </label>
      </div>
      {state.ok === false && state.message ? <p role="alert" className="text-danger text-sm">{translateMessage(state.message, lang)}</p> : null}
      <div className="flex flex-wrap gap-2">
        <button type="submit" disabled={pending} className="bg-primary text-on-primary hover:bg-primary-hover inline-flex min-h-12 items-center rounded-[var(--radius-control)] px-5 text-sm font-semibold disabled:opacity-50">
          {pending ? q.saving : q.create}
        </button>
        <button type="button" onClick={onCancel} className="border-line-strong hover:bg-surface inline-flex min-h-12 items-center rounded-[var(--radius-control)] border px-4 text-sm font-medium">
          {q.cancel}
        </button>
      </div>
    </form>
  );
}
