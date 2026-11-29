"use client";

import { useMemo, useState } from "react";
import { Field, Input } from "@/components/ui/form";
import { format } from "@/i18n/format";
import { code128Bars } from "@/features/business/code128";
import { formatMoney } from "@/features/business/money";
import { useBusinessT } from "./use-business-t";

export type LabelItem = { id: string; name: string; sku: string | null; selling_price: number | null; unit: string };

const QUIET = 10; // modules of white on each side, required by scanners
const MAX_COPIES = 200;

/**
 * Barcode label sheet (ADR-030): choose how many labels per item, then print. Each label carries
 * the item reference as Code 128, which the sale scanner matches. 50 × 30 mm labels fit label
 * printers and wrap four per row on A4 adhesive sheets.
 */
export function LabelSheet({ items, initial = {} }: { items: LabelItem[]; initial?: Record<string, number> }) {
  const { b, lang } = useBusinessT();
  const t = b.labels;
  const [copies, setCopies] = useState<Record<string, number>>(initial);
  const [query, setQuery] = useState("");
  const [showPrice, setShowPrice] = useState(false);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = q ? items.filter((i) => i.name.toLowerCase().includes(q) || i.sku?.toLowerCase().includes(q)) : items;
    // Selected items first, so the chosen ones stay in sight while searching.
    return [...list].sort((a, b) => Number((copies[b.id] ?? 0) > 0) - Number((copies[a.id] ?? 0) > 0));
  }, [items, query, copies]);

  const toPrint = items.flatMap((item) => (item.sku ? Array.from({ length: copies[item.id] ?? 0 }, (_, n) => ({ item, n })) : []));

  function setCount(id: string, value: string) {
    const n = Math.max(0, Math.min(MAX_COPIES, Math.floor(Number(value) || 0)));
    setCopies((c) => ({ ...c, [id]: n }));
  }

  return (
    <div className="space-y-6">
      <div className="space-y-4 print:hidden">
        <div className="flex flex-wrap items-end gap-3">
          <div className="min-w-0 flex-1 basis-60">
            <Field id="label-search" label={t.search}>
              {(p) => <Input {...p} type="search" value={query} dir="auto" placeholder={t.search} onChange={(e) => setQuery(e.target.value)} />}
            </Field>
          </div>
          <label className="flex min-h-11 items-center gap-2 text-sm">
            <input type="checkbox" checked={showPrice} onChange={(e) => setShowPrice(e.target.checked)} className="accent-accent size-5" />
            {t.showPrice}
          </label>
        </div>

        <div className="border-line bg-bg divide-line max-h-[26rem] divide-y overflow-y-auto rounded-[var(--radius-card)] border">
          {visible.length === 0 ? <p className="text-fg-muted p-4 text-sm">{t.none}</p> : null}
          {visible.map((item) => (
            <div key={item.id} className="flex items-center gap-3 px-4 py-2">
              <div className="min-w-0 flex-1">
                <p dir="auto" className="truncate text-sm font-medium">{item.name}</p>
                <p className="text-fg-muted font-mono text-xs" dir="ltr">
                  {item.sku ?? <span className="font-sans">{t.noSku}</span>}
                </p>
              </div>
              <label className="sr-only" htmlFor={`copies-${item.id}`}>
                {t.copies} — {item.name}
              </label>
              <input
                id={`copies-${item.id}`}
                type="number"
                inputMode="numeric"
                min={0}
                max={MAX_COPIES}
                disabled={!item.sku}
                value={copies[item.id] ? String(copies[item.id]) : ""}
                placeholder="0"
                onChange={(e) => setCount(item.id, e.target.value)}
                className="border-line-strong bg-bg h-11 w-20 rounded-[var(--radius-control)] border px-2 text-center tabular-nums disabled:opacity-40"
              />
            </div>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            disabled={toPrint.length === 0}
            onClick={() => window.print()}
            className="bg-primary text-on-primary hover:bg-primary-hover inline-flex min-h-12 items-center rounded-[var(--radius-control)] px-5 text-sm font-semibold disabled:opacity-50"
          >
            {t.print}
          </button>
          <p className="text-sm" aria-live="polite">
            {toPrint.length > 0 ? format(t.selected, { count: toPrint.length }) : <span className="text-fg-muted">{t.empty}</span>}
          </p>
          {toPrint.length > 0 ? (
            <button type="button" onClick={() => setCopies({})} className="text-fg-muted hover:text-fg min-h-11 text-sm underline-offset-4 hover:underline">
              {t.reset}
            </button>
          ) : null}
        </div>
        <p className="text-fg-muted text-xs">{t.printHint}</p>
      </div>

      {toPrint.length > 0 ? (
        <div className="flex flex-wrap gap-[2mm] print:gap-[2mm]" dir="ltr">
          {toPrint.map(({ item, n }) => (
            <Label key={`${item.id}-${n}`} item={item} price={showPrice && item.selling_price != null ? formatMoney(item.selling_price, lang) : null} />
          ))}
        </div>
      ) : null}
    </div>
  );
}

function Label({ item, price }: { item: LabelItem; price: string | null }) {
  const code = item.sku ?? "";
  const bars = code128Bars(code);
  if (!bars) return null;
  const total = bars.width + QUIET * 2;
  return (
    <div className="flex h-[30mm] w-[50mm] break-inside-avoid flex-col justify-between overflow-hidden rounded-sm border border-dashed border-neutral-300 bg-white px-[2mm] py-[1.5mm] text-black print:border-transparent">
      <p dir="auto" className="line-clamp-2 text-[8pt] leading-tight font-semibold">{item.name}</p>
      <svg viewBox={`0 0 ${total} 40`} preserveAspectRatio="none" className="h-[12mm] w-full" shapeRendering="crispEdges" role="img" aria-label={code}>
        {bars.bars.map(([x, w]) => (
          <rect key={x} x={x + QUIET} y={0} width={w} height={40} fill="#000" />
        ))}
      </svg>
      <div className="flex items-baseline justify-between gap-2 text-[8pt] leading-none">
        <span className="font-mono tracking-wide">{code}</span>
        {price ? <span className="font-semibold tabular-nums">{price}</span> : null}
      </div>
    </div>
  );
}
