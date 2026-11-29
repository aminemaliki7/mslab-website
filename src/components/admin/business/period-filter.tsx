import Link from "next/link";
import type { BusinessDict } from "@/features/business/dictionary";
import type { Period } from "@/features/business/period";

export { resolvePeriod } from "@/features/business/period";

/** GET links + custom range form: shareable URLs, works without JavaScript. */
export function PeriodFilter({ action, period, b }: { action: string; period: Period; b: BusinessDict }) {
  const o = b.overview;
  const control = "border-line-strong bg-bg h-9 rounded-[var(--radius-control)] border px-2.5 text-[0.8125rem] pointer-coarse:h-11";
  return (
    <div className="mb-5 flex flex-wrap items-end gap-x-4 gap-y-2">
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
      <form method="get" action={action} className="flex flex-wrap items-end gap-2">
        <input type="hidden" name="period" value="custom" />
        <label className="text-fg-muted grid gap-0.5 text-xs">
          {b.common.from}
          <input type="date" name="from" defaultValue={period.from} className={control} />
        </label>
        <label className="text-fg-muted grid gap-0.5 text-xs">
          {b.common.to}
          <input type="date" name="to" defaultValue={period.to} className={control} />
        </label>
        <button type="submit" className={`h-9 rounded-[var(--radius-control)] px-3.5 text-[0.8125rem] font-medium pointer-coarse:h-11 ${period.key === "custom" ? "bg-primary text-on-primary" : "border-line-strong bg-bg hover:bg-surface border"}`}>
          {o.apply}
        </button>
      </form>
    </div>
  );
}
