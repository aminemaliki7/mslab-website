"use client";

import { useId, useState, type ReactNode } from "react";
import { ChevronIcon } from "@/components/ui/icons";
import { cn } from "@/lib/utils";

/**
 * A footer link group. Phones: a 48 px row that opens the links (the footer stays about one
 * screen tall instead of three); from `sm` the heading and links always show, as before.
 * Closed links are hidden with CSS only on phones, so tablets and desktops never depend on
 * JavaScript, and on phones the row is a real button (aria-expanded).
 */
export function FooterGroup({
  label,
  heading,
  headingId,
  as: Tag = "div",
  className,
  children,
}: {
  /** Plain text for the phone row. */
  label: string;
  /** What the heading shows from `sm` (may be a link). */
  heading: ReactNode;
  headingId?: string;
  as?: "div" | "nav";
  className?: string;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const panelId = useId();
  return (
    <Tag aria-labelledby={Tag === "nav" ? headingId : undefined} className={cn("max-sm:border-t max-sm:border-white/10", className)}>
      <h2 id={headingId} className="text-sm font-semibold text-white">
        <button
          type="button"
          aria-expanded={open}
          aria-controls={panelId}
          onClick={() => setOpen((value) => !value)}
          className="flex min-h-12 w-full cursor-pointer items-center justify-between gap-3 text-start sm:hidden"
        >
          {label}
          <ChevronIcon width={18} height={18} aria-hidden="true" className={cn("shrink-0 text-white/60 transition-transform duration-200", open ? "-rotate-90" : "rotate-90")} />
        </button>
        <span className="max-sm:hidden">{heading}</span>
      </h2>
      <div id={panelId} className={cn(open ? "max-sm:pb-3" : "max-sm:hidden")}>
        {children}
      </div>
    </Tag>
  );
}
