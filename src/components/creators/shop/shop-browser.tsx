"use client";

import { useId, useMemo, useRef, useState, type ReactNode } from "react";
import { HScroll } from "@/components/ui/h-scroll";
import { CloseIcon } from "@/components/ui/icons";
import { format } from "@/i18n/format";
import { cn } from "@/lib/utils";
import { SHOP_GRID_CLASS } from "./shop-grid-class";

export type ShopBrowserItem = { id: string; kind: string; creator: string; price: number | null; card: ReactNode };

type Option = { key: string; label: string };
type Sort = "newest" | "price-asc" | "price-desc";

export type ShopBrowserLabels = {
  itemsOne: string;
  itemsOther: string;
  categoriesLabel: string;
  sort: string;
  sortNewest: string;
  sortPriceAsc: string;
  sortPriceDesc: string;
  filter: string;
  filterTitle: string;
  typeLabel: string;
  creatorLabel: string;
  allTypes: string;
  allCreators: string;
  showResults: string;
  reset: string;
  close: string;
  noResults: string;
};

/**
 * Boutique browser ("Édition", DESIGN_SYSTEM §13): product-type text tabs, a sort menu and a filter
 * sheet (product type, creator) over the server-rendered tiles. Items arrive newest first; the
 * filtering and sorting happen in the browser. Products without a price sort last.
 */
export function ShopBrowser({
  items,
  kinds,
  creators,
  labels,
  breadcrumb,
}: {
  items: ShopBrowserItem[];
  kinds: Option[];
  creators: Option[];
  labels: ShopBrowserLabels;
  /** The breadcrumb, shown at the start of the toolbar row. */
  breadcrumb: ReactNode;
}) {
  const [kind, setKind] = useState<string | null>(null);
  const [creator, setCreator] = useState<string | null>(null);
  const [sort, setSort] = useState<Sort>("newest");
  const dialogRef = useRef<HTMLDialogElement>(null);
  const id = useId();

  const visible = useMemo(() => {
    const list = items.filter((item) => (!kind || item.kind === kind) && (!creator || item.creator === creator));
    if (sort === "newest") return list;
    const direction = sort === "price-asc" ? 1 : -1;
    return [...list].sort((a, b) => {
      if (a.price === null || b.price === null) return a.price === b.price ? 0 : a.price === null ? 1 : -1;
      return (a.price - b.price) * direction;
    });
  }, [items, kind, creator, sort]);

  const count = format(visible.length === 1 ? labels.itemsOne : labels.itemsOther, { count: visible.length });
  const active = (kind ? 1 : 0) + (creator ? 1 : 0);
  const tabs = [{ key: null, label: labels.allTypes }, ...kinds];
  const control = "text-ink-900 inline-flex min-h-11 items-center text-[13px] tracking-wide";

  return (
    <>
      <div className="border-ink-900/15 flex flex-wrap items-center justify-between gap-x-6 gap-y-1 border-b">
        <div className="text-ink-900/70 flex min-w-0 items-center gap-3 text-[13px]">
          {breadcrumb}
          <p role="status" className="shrink-0">
            <span aria-hidden="true" className="me-3">
              ·
            </span>
            {count}
          </p>
        </div>
        <div className="flex items-center gap-5">
          <label className={cn(control, "gap-2")}>
            <span className="text-ink-900/60">{labels.sort}</span>
            <select
              value={sort}
              onChange={(event) => setSort(event.target.value as Sort)}
              className="text-ink-900 min-h-11 cursor-pointer bg-transparent pe-1 text-[13px] underline pointer-coarse:text-base decoration-1 underline-offset-[6px]"
            >
              <option value="newest">{labels.sortNewest}</option>
              <option value="price-asc">{labels.sortPriceAsc}</option>
              <option value="price-desc">{labels.sortPriceDesc}</option>
            </select>
          </label>
          <button type="button" aria-haspopup="dialog" onClick={() => dialogRef.current?.showModal()} className={cn(control, "gap-1 hover:underline underline-offset-[6px]")}>
            {labels.filter}
            {active ? <span className="text-crimson-800 tabular-nums">({active})</span> : null}
          </button>
        </div>
      </div>

      {kinds.length > 1 ? (
        <HScroll role="group" aria-label={labels.categoriesLabel} className="-mx-1 mt-4 flex gap-x-6 overflow-x-auto px-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {tabs.map((tab) => {
            const current = tab.key === kind;
            return (
              <button
                key={tab.key ?? "all"}
                type="button"
                aria-pressed={current}
                onClick={() => setKind(tab.key)}
                className={cn(
                  "inline-flex min-h-11 shrink-0 items-center text-sm underline-offset-[8px] transition-colors",
                  current ? "text-ink-900 underline decoration-1" : "text-ink-900/60 hover:text-ink-900",
                )}
              >
                {tab.label}
              </button>
            );
          })}
        </HScroll>
      ) : null}

      {visible.length > 0 ? (
        <ul className={cn("mt-6", SHOP_GRID_CLASS)}>
          {visible.map((item) => (
            <li key={item.id}>{item.card}</li>
          ))}
        </ul>
      ) : (
        <div className="border-ink-900/15 mt-6 border-t py-16 text-center">
          <p className="text-ink-900/75">{labels.noResults}</p>
          <button
            type="button"
            onClick={() => {
              setKind(null);
              setCreator(null);
            }}
            className="text-primary mt-2 inline-flex min-h-11 items-center text-sm underline decoration-1 underline-offset-[6px]"
          >
            {labels.reset}
          </button>
        </div>
      )}

      {/* Filter sheet: a native modal dialog (focus trap, Escape) sliding from the end side. */}
      <dialog
        ref={dialogRef}
        aria-labelledby={`${id}-title`}
        className="bg-ivory text-ink-900 fixed inset-y-0 end-0 start-auto m-0 h-dvh max-h-none w-full max-w-sm p-0 backdrop:bg-ink-900/30"
      >
        <form method="dialog" className="flex h-full flex-col">
          <div className="border-ink-900/15 flex h-14 items-center justify-between border-b px-5">
            <h2 id={`${id}-title`} className="type-serif text-2xl">
              {labels.filterTitle}
            </h2>
            <button type="submit" aria-label={labels.close} className="-me-2.5 inline-flex size-11 items-center justify-center">
              <CloseIcon width={20} height={20} />
            </button>
          </div>
          <div className="flex-1 overflow-x-hidden overflow-y-auto px-5 py-2">
            <FilterGroup legend={labels.typeLabel} name={`${id}-kind`} options={[{ key: "", label: labels.allTypes }, ...kinds]} value={kind ?? ""} onChange={(v) => setKind(v || null)} />
            {creators.length > 1 ? (
              <FilterGroup
                legend={labels.creatorLabel}
                name={`${id}-creator`}
                options={[{ key: "", label: labels.allCreators }, ...creators]}
                value={creator ?? ""}
                onChange={(v) => setCreator(v || null)}
              />
            ) : null}
          </div>
          <div className="border-ink-900/15 flex items-center justify-between gap-4 border-t px-5 py-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
            <button
              type="button"
              onClick={() => {
                setKind(null);
                setCreator(null);
              }}
              className="text-ink-900 inline-flex min-h-11 items-center text-sm underline decoration-1 underline-offset-[6px]"
            >
              {labels.reset}
            </button>
            <button type="submit" className="bg-primary text-on-primary hover:bg-primary-hover inline-flex min-h-12 items-center px-5 text-sm font-medium">
              {labels.showResults} ({visible.length})
            </button>
          </div>
        </form>
      </dialog>
    </>
  );
}

function FilterGroup({ legend, name, options, value, onChange }: { legend: string; name: string; options: Option[]; value: string; onChange: (value: string) => void }) {
  return (
    <fieldset className="border-ink-900/15 min-w-0 border-b py-4 last:border-b-0">
      <legend className="text-ink-900/60 mb-1 text-xs tracking-[0.08em] uppercase">{legend}</legend>
      {options.map((option) => (
        <label key={option.key || "all"} className="flex min-h-11 cursor-pointer items-center gap-3 text-sm">
          <input type="radio" name={name} value={option.key} checked={value === option.key} onChange={() => onChange(option.key)} className="accent-primary size-4" />
          {option.label}
        </label>
      ))}
    </fieldset>
  );
}
