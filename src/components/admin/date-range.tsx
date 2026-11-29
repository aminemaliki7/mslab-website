import type { ReactNode } from "react";

/**
 * GET date-range filter for list pages (shareable URL, works without JavaScript). Extra filters
 * (selects) are passed as children so one bar holds every filter of the page.
 */
export function DateRangeFilter({ action, from, to, labels, children }: { action: string; from: string; to: string; labels: { from: string; to: string; apply: string }; children?: ReactNode }) {
  const control = "border-line-strong bg-bg h-9 rounded-[var(--radius-control)] border px-2.5 text-[0.8125rem] pointer-coarse:h-11";
  return (
    <form method="get" action={action} className="mb-5 flex flex-wrap items-end gap-2">
      <label className="text-fg-muted grid gap-0.5 text-xs">
        {labels.from}
        <input type="date" name="from" defaultValue={from} className={control} />
      </label>
      <label className="text-fg-muted grid gap-0.5 text-xs">
        {labels.to}
        <input type="date" name="to" defaultValue={to} className={control} />
      </label>
      {children}
      <button type="submit" className="border-line-strong bg-bg hover:bg-surface h-9 rounded-[var(--radius-control)] border px-3.5 text-[0.8125rem] font-medium pointer-coarse:h-11">
        {labels.apply}
      </button>
    </form>
  );
}

export const filterSelectClass = "border-line-strong bg-bg select-control h-9 rounded-[var(--radius-control)] border ps-2.5 pe-9 text-[0.8125rem] pointer-coarse:h-11";
