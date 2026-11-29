"use client";

import Link from "next/link";
import { startTransition, useActionState, useCallback, useMemo, useState, type ChangeEvent, type FormEvent } from "react";
import { idle } from "@/features/admin/action-state";
import { translateMessage } from "@/features/admin/dictionary";
import { format } from "@/i18n/format";
import { importItems, type ImportState } from "@/features/business/import-actions";
import { importAmount, importQuantity, matchImportRow, parseImport, type ImportRow } from "@/features/business/item-import";
import { formatMoney, formatQty, inputAmount } from "@/features/business/money";
import { matchScannedItem } from "@/features/business/scan";
import { readSpreadsheet, SpreadsheetError } from "@/features/business/spreadsheet";
import type { ScanFeedback } from "./barcode-scanner";
import { ScanBar } from "./scan-bar";
import { useBusinessT } from "./use-business-t";

export type AddableItem = {
  id: string;
  name: string;
  sku: string | null;
  barcode: string | null;
  unit: string;
  track_stock: boolean;
  quantity_on_hand: number;
  purchase_cost: number | null;
  selling_price: number | null;
};
type Mode = "stock" | "purchase";
type Option = { value: string; label: string };
type Row = { line: number; name: string; barcode: string | null; cost: number | null; price: number | null; qty: number | null };

const field = "border-line-strong bg-bg h-11 w-full rounded-[var(--radius-control)] border px-3";
const primary = "bg-primary text-on-primary hover:bg-primary-hover inline-flex min-h-12 items-center justify-center rounded-[var(--radius-control)] px-5 text-sm font-semibold disabled:opacity-50";

/**
 * "Ajouter des articles" (ADR-030): one product by scanning it, or many from an Excel / CSV file.
 * Both send rows to importItems(); the file is read in the browser (features/business/spreadsheet.ts)
 * so every row is shown, matched and checked before anything is saved.
 */
export function AddItems({ items, suppliers, canStock, canPurchase, autoScan }: { items: AddableItem[]; suppliers: Option[]; canStock: boolean; canPurchase: boolean; autoScan: boolean }) {
  const { b } = useBusinessT();
  const t = b.addItems;
  const [mode, setMode] = useState<Mode>(canStock ? "stock" : "purchase");
  const [supplier, setSupplier] = useState("");
  const withQuantities = canStock || canPurchase;

  const send = useCallback(
    async (prev: ImportState, rows: Row[]): Promise<ImportState> => {
      const data = new FormData();
      data.set("client_key", crypto.randomUUID());
      data.set("mode", mode);
      data.set("supplier_id", mode === "purchase" ? supplier : "");
      data.set("rows", JSON.stringify(withQuantities ? rows : rows.map((r) => ({ ...r, qty: null }))));
      return importItems(prev, data);
    },
    [mode, supplier, withQuantities],
  );

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      {withQuantities ? (
        <fieldset className="border-line bg-bg rounded-[var(--radius-card)] border p-4">
          <legend className="px-1 text-sm font-semibold">{t.modeTitle}</legend>
          <div className="mt-1 grid gap-2 sm:grid-cols-2">
            {(
              [
                ["stock", t.modeStock, t.modeStockHint, canStock],
                ["purchase", t.modePurchase, t.modePurchaseHint, canPurchase],
              ] as const
            )
              .filter(([, , , allowed]) => allowed)
              .map(([value, label, hint]) => (
                <label key={value} className="border-line has-[:checked]:border-primary has-[:checked]:bg-accent-soft block cursor-pointer rounded-[var(--radius-control)] border p-3">
                  <input type="radio" name="mode" value={value} checked={mode === value} onChange={() => setMode(value)} className="sr-only" />
                  <span className="block text-sm font-semibold">{label}</span>
                  <span className="text-fg-muted mt-0.5 block text-xs leading-snug">{hint}</span>
                </label>
              ))}
          </div>
          {mode === "purchase" && suppliers.length > 0 ? (
            <label className="mt-3 grid max-w-sm gap-1 text-sm">
              <span className="text-fg-muted text-xs font-medium">{t.supplier}</span>
              <select value={supplier} onChange={(e) => setSupplier(e.target.value)} className={`${field} select-control pe-10`}>
                <option value="">{b.common.none}</option>
                {suppliers.map((s) => (
                  <option key={s.value} value={s.value}>
                    {s.label}
                  </option>
                ))}
              </select>
            </label>
          ) : null}
        </fieldset>
      ) : null}

      <ScanOne items={items} send={send} mode={mode} withQuantities={withQuantities} autoScan={autoScan} />
      <ImportFile items={items} send={send} mode={mode} withQuantities={withQuantities} />
    </div>
  );
}

// ─── One product by scan ─────────────────────────────────────────────────────

function ScanOne({ items, send, mode, withQuantities, autoScan }: { items: AddableItem[]; send: (p: ImportState, r: Row[]) => Promise<ImportState>; mode: Mode; withQuantities: boolean; autoScan: boolean }) {
  const { b, lang } = useBusinessT();
  const t = b.addItems;
  const [open, setOpen] = useState(autoScan);
  const [code, setCode] = useState<string | null>(null);
  const [form, setForm] = useState({ name: "", cost: "", price: "", qty: "1" });
  const known = code ? matchScannedItem(items, code) : undefined;

  const onCode = useCallback(
    (value: string): ScanFeedback => {
      const item = matchScannedItem(items, value);
      setCode(value);
      setForm({
        name: item?.name ?? "",
        cost: item?.purchase_cost != null ? inputAmount(item.purchase_cost, lang) : "",
        price: item?.selling_price != null ? inputAmount(item.selling_price, lang) : "",
        qty: "1",
      });
      setOpen(false);
      return { tone: "success", text: item ? format(t.known, { name: item.name, qty: formatQty(item.quantity_on_hand, lang) }) : format(t.newItem, { code: value }) };
    },
    [items, lang, t],
  );

  const [state, action, pending] = useActionState(async (prev: ImportState, rows: Row[]) => {
    const result = await send(prev, rows);
    if (result.ok && !(result.rowErrors?.length)) {
      setCode(null);
      setOpen(true);
    }
    return result;
  }, idle);

  const cost = importAmount(form.cost);
  const price = importAmount(form.price);
  const qty = importQuantity(form.qty);
  const invalid = cost === "invalid" || price === "invalid" || qty === "invalid" || (!known && form.name.trim().length < 2) || (mode === "purchase" && withQuantities && (qty ?? 0) > 0 && cost === null);

  function submit(e: FormEvent) {
    e.preventDefault();
    if (!code || invalid) return;
    const row: Row = {
      line: 1,
      name: known ? known.name : form.name.trim(),
      barcode: /^[!-~]{3,64}$/.test(code) ? code : null,
      // `invalid` above already ruled out unreadable values.
      cost,
      price,
      qty,
    };
    startTransition(() => action([row]));
  }

  return (
    <section className="border-line bg-bg space-y-3 rounded-[var(--radius-card)] border p-4">
      <div>
        <h2 className="text-base font-semibold">{t.scanTitle}</h2>
        <p className="text-fg-muted text-xs">{t.scanHint}</p>
      </div>
      <ScanBar onCode={onCode} hint={b.scan.hint} open={open} onOpenChange={setOpen} />
      {code ? (
        <form onSubmit={submit} className="border-primary space-y-3 rounded-[var(--radius-card)] border-2 p-4">
          <p className="text-sm font-semibold" dir="auto">
            {known ? format(t.known, { name: known.name, qty: `${formatQty(known.quantity_on_hand, lang)} ${known.unit}` }) : format(t.newItem, { code })}
          </p>
          {!known ? (
            <label className="grid gap-1 text-sm font-medium">
              {t.name}
              <input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required autoFocus dir="auto" maxLength={160} className={field} />
            </label>
          ) : null}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            <label className="grid gap-1 text-sm font-medium">
              {t.cost}
              <input value={form.cost} onChange={(e) => setForm({ ...form, cost: e.target.value })} inputMode="decimal" dir="ltr" placeholder="0,00" className={`${field} ${cost === "invalid" ? "border-danger" : ""}`} />
            </label>
            <label className="grid gap-1 text-sm font-medium">
              {t.price}
              <input value={form.price} onChange={(e) => setForm({ ...form, price: e.target.value })} inputMode="decimal" dir="ltr" placeholder="0,00" className={`${field} ${price === "invalid" ? "border-danger" : ""}`} />
            </label>
            {withQuantities ? (
              <label className="grid gap-1 text-sm font-medium">
                {t.qty}
                <input value={form.qty} onChange={(e) => setForm({ ...form, qty: e.target.value })} inputMode="decimal" dir="ltr" autoFocus={!!known} className={`${field} ${qty === "invalid" ? "border-danger" : ""}`} />
              </label>
            ) : null}
          </div>
          <button type="submit" disabled={pending || invalid} className={primary}>
            {pending ? t.importing : t.saveOne}
          </button>
        </form>
      ) : null}
      <Result state={state} />
    </section>
  );
}

// ─── Many products from a file ───────────────────────────────────────────────

function ImportFile({ items, send, mode, withQuantities }: { items: AddableItem[]; send: (p: ImportState, r: Row[]) => Promise<ImportState>; mode: Mode; withQuantities: boolean }) {
  const { b, lang } = useBusinessT();
  const t = b.addItems;
  const [parsed, setParsed] = useState<{ rows: ImportRow[]; hasHeader: boolean; tooMany: boolean } | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);
  const [reading, setReading] = useState(false);
  const [inputKey, setInputKey] = useState(0);

  async function onFile(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    setParsed(null);
    setFileError(null);
    if (!file) return;
    setReading(true);
    try {
      setParsed(parseImport(await readSpreadsheet(await file.arrayBuffer())));
    } catch (error) {
      const code = error instanceof SpreadsheetError ? error.code : "corrupt";
      setFileError(code === "unsupported" ? t.unsupported : code === "empty" ? t.emptyFile : t.corrupt);
    } finally {
      setReading(false);
    }
  }

  function downloadTemplate() {
    const csv = "﻿Nom;Prix d'achat;Prix de vente;Code-barres;Quantité\r\n";
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = "modele-articles.csv";
    a.click();
    URL.revokeObjectURL(url);
  }

  const checked = useMemo(
    () =>
      (parsed?.rows ?? []).map((row) => {
        const match = row.issues.length ? undefined : matchImportRow(row, items);
        const issues: string[] = row.issues.map((i) => t.issues[i]);
        const needsCost = mode === "purchase" && withQuantities && (row.qty ?? 0) > 0 && row.cost === null && match?.purchase_cost == null;
        if (needsCost) issues.push(t.issues.costNeeded);
        return { row, match, issues };
      }),
    [parsed, items, mode, withQuantities, t],
  );
  const ok = checked.filter((c) => c.issues.length === 0);

  const [state, action, pending] = useActionState(async (prev: ImportState, rows: Row[]) => {
    const result = await send(prev, rows);
    if (result.ok) {
      setParsed(null);
      setInputKey((k) => k + 1);
    }
    return result;
  }, idle);

  const money = (cents: number | null) => (cents === null ? "—" : formatMoney(cents, lang, { cents: true }));

  return (
    <section className="border-line bg-bg space-y-3 rounded-[var(--radius-card)] border p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-base font-semibold">{t.fileTitle}</h2>
          <p className="text-fg-muted max-w-2xl text-xs">{t.fileHint}</p>
        </div>
        <button type="button" onClick={downloadTemplate} className="border-line-strong hover:bg-surface inline-flex min-h-11 items-center rounded-[var(--radius-control)] border px-4 text-sm font-medium">
          {t.template}
        </button>
      </div>

      <label className="border-line-strong hover:border-primary flex min-h-20 cursor-pointer flex-col items-center justify-center gap-1 rounded-[var(--radius-card)] border-2 border-dashed p-4 text-center text-sm">
        <span className="font-semibold">{reading ? t.reading : t.choose}</span>
        <span className="text-fg-muted text-xs">.xlsx · .csv</span>
        <input key={inputKey} type="file" accept=".xlsx,.csv,.txt,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv" onChange={onFile} className="sr-only" />
      </label>
      {fileError ? <p role="alert" className="text-danger text-sm font-medium">{fileError}</p> : null}

      {parsed ? (
        <div className="space-y-3">
          {!parsed.hasHeader ? <p className="text-warning text-xs">{t.noHeader}</p> : null}
          {parsed.tooMany ? <p className="text-warning text-xs">{t.tooMany}</p> : null}
          <div className="border-line max-h-[28rem] overflow-auto rounded-[var(--radius-card)] border">
            <table className="w-full min-w-[44rem] text-sm">
              <thead className="bg-surface text-fg-muted sticky top-0 text-xs">
                <tr>
                  {[t.colLine, t.name, t.cost, t.price, b.scan.barcode, t.qty, t.colStatus].map((h) => (
                    <th key={h} scope="col" className="px-3 py-2 text-start font-medium">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-line divide-y">
                {checked.map(({ row, match, issues }) => (
                  <tr key={row.line} className={issues.length ? "bg-danger-soft/40" : undefined}>
                    <td className="text-fg-muted px-3 py-2 tabular-nums">{row.line}</td>
                    <td className="px-3 py-2" dir="auto">{row.name || "—"}</td>
                    <td className="px-3 py-2 tabular-nums" dir="ltr">{money(row.cost)}</td>
                    <td className="px-3 py-2 tabular-nums" dir="ltr">{money(row.price)}</td>
                    <td className="px-3 py-2 font-mono text-xs" dir="ltr">{row.barcode ?? "—"}</td>
                    <td className="px-3 py-2 tabular-nums" dir="ltr">{row.qty === null ? "—" : formatQty(row.qty, lang, { milli: true })}</td>
                    <td className="px-3 py-2 text-xs">
                      {issues.length ? (
                        <span className="text-danger font-medium">{issues.join(", ")}</span>
                      ) : match ? (
                        <span dir="auto">{format(t.statusUpdate, { name: match.name })}</span>
                      ) : (
                        <span className="text-success font-semibold">{t.statusNew}</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="text-sm">
            {format(t.summary, {
              ok: ok.length,
              new: ok.filter((c) => !c.match).length,
              update: ok.filter((c) => c.match).length,
              errors: checked.length - ok.length,
            })}
          </p>
          <button
            type="button"
            disabled={pending || ok.length === 0}
            onClick={() => startTransition(() => action(ok.map(({ row }) => ({ line: row.line, name: row.name, barcode: row.barcode, cost: row.cost, price: row.price, qty: row.qty }))))}
            className={primary}
          >
            {pending ? t.importing : format(t.importButton, { count: ok.length })}
          </button>
        </div>
      ) : null}
      <Result state={state} />
    </section>
  );
}

function Result({ state }: { state: ImportState }) {
  const { b, lang } = useBusinessT();
  const t = b.addItems;
  if (state.ok === null) return null;
  if (!state.ok) return <p role="alert" className="text-danger text-sm font-medium">{translateMessage(state.message ?? "", lang)}</p>;
  return (
    <div role="status" className="space-y-2">
      <div className="bg-success-soft text-success flex flex-wrap items-center gap-x-4 gap-y-1 rounded-[var(--radius-card)] px-4 py-3 text-sm font-semibold">
        <span>{format(t.done, { created: state.created ?? 0, updated: state.updated ?? 0, stocked: state.stocked ?? 0 })}</span>
        {state.expenseId ? (
          <Link href={`/admin/finance/expenses/${state.expenseId}`} className="underline underline-offset-4">
            {t.viewPurchase}
          </Link>
        ) : null}
        <Link href="/admin/inventory" className="underline underline-offset-4">
          {t.viewItems}
        </Link>
        <Link href="/admin/inventory/labels" className="underline underline-offset-4">
          {t.printLabels}
        </Link>
      </div>
      {state.rowErrors?.length ? (
        <div className="text-danger text-sm">
          <p className="font-semibold">{t.rowErrors}</p>
          <ul className="list-disc ps-5">
            {state.rowErrors.map((e) => (
              <li key={e.line}>{format(t.lineLabel, { line: e.line, message: translateMessage(e.message, lang) })}</li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  );
}
