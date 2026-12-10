"use client";

import { useId, useState, type ReactNode } from "react";
import { cn } from "@/lib/utils";
import { ChevronIcon, FilterIcon } from "./icons";

/**
 * Phones: a list's filters fold behind one "Filter" button (with the number of filters in use),
 * so the first results are on the first screen. From md up the filters show as before and the
 * button is gone. Used around the GET filter forms of list pages; `inline` puts it inside a
 * form (its fields then join the form's own row from md up), e.g. after an always-visible search.
 */
export function FilterPanel({ label, active = 0, inline = false, children, className }: { label: string; active?: number; inline?: boolean; children: ReactNode; className?: string }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  return (
    // `className` replaces the default spacing (cn() does not merge conflicting utilities).
    <div className={inline ? "md:contents" : (className ?? "mb-4 md:mb-0")}>
      <button
        type="button"
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setOpen((v) => !v)}
        className="border-line-strong bg-bg text-fg flex h-11 w-full items-center gap-2 rounded-[var(--radius-control)] border px-3.5 text-sm font-medium md:hidden"
      >
        <FilterIcon size={18} />
        <span>{label}</span>
        {active > 0 ? <span className="bg-primary text-on-primary rounded-full px-1.5 text-xs leading-5 font-semibold tabular-nums">{active}</span> : null}
        <ChevronIcon size={16} className={cn("text-fg-subtle ms-auto transition-transform rtl:-scale-x-100", open && "rotate-90 rtl:rotate-90")} />
      </button>
      <div id={id} className={cn(open ? "mt-3" : "max-md:hidden", inline && "grid gap-3 md:contents")}>
        {children}
      </div>
    </div>
  );
}
