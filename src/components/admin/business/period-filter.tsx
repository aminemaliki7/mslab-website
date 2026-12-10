import Link from "next/link";
import { FilterPanel } from "@/components/admin/filter-panel";
import type { BusinessDict } from "@/features/business/dictionary";
import type { Period } from "@/features/business/period";

export { resolvePeriod } from "@/features/business/period";

/**
 * GET links + custom range form: shareable URLs. Phones: the quick periods scroll sideways on one
 * line and the custom range folds behind one button (FilterPanel), so the figures come first.
 */
export function PeriodFilter({ action, period, b }: { action: string; period: Period; b: BusinessDict }) {
  const o = b.overview;
  const control = "border-line-strong bg-bg h-9 w-full rounded-[var(--radius-control)] border px-2.5 text-[0.8125rem] sm:w-auto pointer-coarse:h-11";
  return (
    <div className="mb-5 grid gap-2 sm:flex sm:flex-wrap sm:items-end sm:gap-x-4">
      <div className="-mx-4 overflow-x-auto px-4 [scrollbar-width:none] sm:mx-0 sm:overflow-visible sm:px-0 [&::-webkit-scrollbar]:hidden">
        <nav aria-label={o.periods.custom} className="border-line-strong bg-bg inline-flex overflow-hidden rounded-[var(--radius-control)] border">
          {(["today", "yesterday", "7d", "30d"] as const).map((k, i) => (
            <Link
              key={k}
              href={k === "today" ? action : `${action}?period=${k}`}
              aria-current={period.key === k ? "page" : undefined}
              className={`aria-[current=page]:bg-surface-strong aria-[current=page]:text-fg text-fg-muted hover:bg-surface inline-flex h-9 items-center px-3 text-[0.8125rem] font-medium whitespace-nowrap pointer-coarse:h-11 ${i > 0 ? "border-line-strong border-s" : ""}`}
            >
              {o.periods[k]}
            </Link>
          ))}
        </nav>
      </div>
      <FilterPanel label={o.periods.custom} active={period.key === "custom" ? 1 : 0} className="">
        <form method="get" action={action} className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:items-end">
          <input type="hidden" name="period" value="custom" />
          <label className="text-fg-muted grid min-w-0 gap-0.5 text-xs">
            {b.common.from}
            <input type="date" name="from" defaultValue={period.from} className={control} />
          </label>
          <label className="text-fg-muted grid min-w-0 gap-0.5 text-xs">
            {b.common.to}
            <input type="date" name="to" defaultValue={period.to} className={control} />
          </label>
          <button type="submit" className={`col-span-2 h-9 rounded-[var(--radius-control)] px-3.5 text-[0.8125rem] font-medium pointer-coarse:h-11 ${period.key === "custom" ? "bg-primary text-on-primary" : "border-line-strong bg-bg hover:bg-surface border"}`}>
            {o.apply}
          </button>
        </form>
      </FilterPanel>
    </div>
  );
}
