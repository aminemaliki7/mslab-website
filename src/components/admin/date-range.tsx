import type { ReactNode } from "react";
import { FilterPanel } from "./filter-panel";

/**
 * GET date-range filter for list pages (shareable URL). Extra filters (selects) are passed as
 * children so one bar holds every filter of the page. Phones: dates side by side, the rest full
 * width, and — with `fold` — everything behind one "Filter" button (FilterPanel).
 */
export function DateRangeFilter({
  action,
  from,
  to,
  labels,
  fold,
  children,
}: {
  action: string;
  from: string;
  to: string;
  labels: { from: string; to: string; apply: string };
  fold?: { label: string; active: number };
  children?: ReactNode;
}) {
  const control = "border-line-strong bg-bg h-9 w-full rounded-[var(--radius-control)] border px-2.5 text-[0.8125rem] sm:w-auto pointer-coarse:h-11";
  const form = (
    <form method="get" action={action} className="mb-5 grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:items-end">
      <label className="text-fg-muted grid min-w-0 gap-0.5 text-xs">
        {labels.from}
        <input type="date" name="from" defaultValue={from} className={control} />
      </label>
      <label className="text-fg-muted grid min-w-0 gap-0.5 text-xs">
        {labels.to}
        <input type="date" name="to" defaultValue={to} className={control} />
      </label>
      {children ? <div className="col-span-2 grid gap-2 sm:contents">{children}</div> : null}
      <button type="submit" className="border-line-strong bg-bg hover:bg-surface col-span-2 h-9 rounded-[var(--radius-control)] border px-3.5 text-[0.8125rem] font-medium pointer-coarse:h-11">
        {labels.apply}
      </button>
    </form>
  );
  return fold ? (
    <FilterPanel label={fold.label} active={fold.active}>
      {form}
    </FilterPanel>
  ) : (
    form
  );
}

export const filterSelectClass = "border-line-strong bg-bg select-control h-9 rounded-[var(--radius-control)] border ps-2.5 pe-9 text-[0.8125rem] pointer-coarse:h-11";
