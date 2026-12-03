"use client";

import { useEffect, useRef, type ReactNode } from "react";

/**
 * A "+ New …" form folded under its list, so the list comes first. It opens by itself when the
 * page is reached through a link to its anchor (e.g. "Nouveau → Dépense" = /admin/finance/expenses#new),
 * and when that anchor is clicked again on the same page.
 */
export function HashFold({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  const ref = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    const openIfTargeted = () => {
      if (window.location.hash === `#${id}` && ref.current) {
        ref.current.open = true;
        ref.current.scrollIntoView({ block: "start" });
      }
    };
    openIfTargeted();
    window.addEventListener("hashchange", openIfTargeted);
    return () => window.removeEventListener("hashchange", openIfTargeted);
  }, [id]);

  return (
    <details ref={ref} id={id} className="border-line bg-bg group mb-6 scroll-mt-20 rounded-[var(--radius-card)] border">
      <summary className="text-primary flex min-h-12 cursor-pointer list-none items-center gap-2 px-4 py-2.5 text-sm font-semibold [&::-webkit-details-marker]:hidden">
        <span aria-hidden="true" className="text-xl leading-none transition-transform group-open:rotate-45">
          +
        </span>
        {title}
      </summary>
      <div className="border-line border-t p-4">{children}</div>
    </details>
  );
}
