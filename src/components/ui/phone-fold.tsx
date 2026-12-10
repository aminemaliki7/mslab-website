"use client";

import { useId, useState, type ReactNode } from "react";
import { ChevronIcon } from "@/components/ui/icons";
import { cn } from "@/lib/utils";

/**
 * Secondary information that phones fold away (specifications, long descriptions): below `sm`
 * the heading is a 48 px row with a chevron that opens the content; from `sm` the heading and
 * content always show, exactly as before. The fold is CSS-only on larger screens (no JavaScript
 * needed to read the content there); on phones the row is a real button with aria-expanded.
 */
export function PhoneFold({
  title,
  as: Heading = "h2",
  headingClassName,
  className,
  children,
}: {
  title: string;
  as?: "h2" | "h3";
  /** Classes of the heading from `sm` (the phone row has its own). */
  headingClassName?: string;
  className?: string;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const panelId = useId();
  return (
    <div className={cn("max-sm:border-line max-sm:border-y", className)}>
      <Heading className="text-fg">
        <button
          type="button"
          aria-expanded={open}
          aria-controls={panelId}
          onClick={() => setOpen((value) => !value)}
          className="flex min-h-12 w-full cursor-pointer items-center justify-between gap-3 text-start font-semibold sm:hidden"
        >
          {title}
          <ChevronIcon width={18} height={18} aria-hidden="true" className={cn("text-fg-muted shrink-0 transition-transform duration-200", open ? "-rotate-90" : "rotate-90")} />
        </button>
        <span className={cn("max-sm:hidden", headingClassName)}>{title}</span>
      </Heading>
      <div id={panelId} className={cn(open ? "max-sm:pb-4" : "max-sm:hidden")}>
        {children}
      </div>
    </div>
  );
}
