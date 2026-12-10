"use client";

import { useEffect, useRef, useState, type ComponentProps, type CSSProperties } from "react";

type Edges = { start: boolean; end: boolean; rtl: boolean };

/**
 * A row that scrolls sideways on small screens (category links, filter chips). Two things a bare
 * `overflow-x-auto` row does not do on a phone:
 * - it opens on the current item (`aria-current`), so a category further down the list is not
 *   hidden off-screen on arrival;
 * - it fades the edge that hides more items, so the row reads as "there is more" (and the fade
 *   goes away at the end). Works right to left in Arabic.
 * Only the scroll position and a mask change: the row stays plain links for keyboards and
 * assistive technologies, and renders as-is without JavaScript.
 */
export function HScroll({ as: Tag = "div", className, style, children, ...props }: ComponentProps<"div"> & { as?: "div" | "nav" }) {
  const ref = useRef<HTMLDivElement>(null);
  const [edges, setEdges] = useState<Edges>({ start: false, end: false, rtl: false });

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const rtl = getComputedStyle(el).direction === "rtl";
    const measure = () => {
      const max = el.scrollWidth - el.clientWidth;
      const pos = Math.abs(el.scrollLeft); // negative in right-to-left scrollers
      setEdges({ start: max > 2 && pos > 2, end: max > 2 && pos < max - 2, rtl });
    };
    // Centre the current item without moving the page (scrollLeft only).
    const current = el.querySelector<HTMLElement>('[aria-current]:not([aria-current="false"])');
    if (current && el.scrollWidth > el.clientWidth) {
      const box = el.getBoundingClientRect();
      const item = current.getBoundingClientRect();
      el.scrollLeft += item.left + item.width / 2 - (box.left + box.width / 2);
    }
    measure();
    el.addEventListener("scroll", measure, { passive: true });
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => {
      el.removeEventListener("scroll", measure);
      observer.disconnect();
    };
  }, []);

  const fade = "2rem";
  const mask =
    edges.start || edges.end
      ? `linear-gradient(to ${edges.rtl ? "left" : "right"}, transparent 0, #000 ${edges.start ? fade : "0px"}, #000 calc(100% - ${edges.end ? fade : "0px"}), transparent 100%)`
      : undefined;

  return (
    <Tag ref={ref} className={className} style={{ ...style, maskImage: mask, WebkitMaskImage: mask } as CSSProperties} {...props}>
      {children}
    </Tag>
  );
}
