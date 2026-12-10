"use client";

import Link from "next/link";
import { cn } from "@/lib/utils";
import { DEFAULT_COLORS, MOCKUPS, type Design, type MockupKey } from "./mockups";

/**
 * Product presentation for the print-on-demand page: the floating mockup row in the hero.
 * Mockups show the dashed "your logo here" placeholder — never
 * a real client's design. Decorative motion only (anim-float, disabled for reduced motion).
 */

const PLACEHOLDER: Design = { imageUrl: null, text: "", scale: 0.7, dx: 0, dy: 0 };

/** Soft brand tints behind each mockup (cycled). */
const TINTS = ["#EFEBE5", "#E6DFD4", "#F3F0EB", "#EAE4DB", "#E1D9CD", "#F0ECE6"] as const;
const tint = (index: number) => TINTS[index % TINTS.length];

/** Hero: a row of product tiles; tapping one opens that product in the Studio page. */
export function HeroMockups({ products, names, hrefs, className }: { products: MockupKey[]; names: Record<MockupKey, string>; hrefs: Partial<Record<MockupKey, string>>; className?: string }) {
  const shown = products.slice(0, 5);
  return (
    <ul className={cn("grid grid-cols-3 gap-3 sm:gap-4 lg:grid-cols-5", className)}>
      {shown.map((key, index) => {
        const Mockup = MOCKUPS[key];
        return (
          // Only three tiles fit a phone row; the rest appear from lg up.
          <li key={key} className={cn(index >= 3 && "hidden lg:block")}>
            <Link
              href={hrefs[key] ?? "#"}
              className="group focus-visible:ring-accent block w-full overflow-hidden rounded-[var(--radius-tile)] text-start focus-visible:ring-2 focus-visible:outline-none"
              style={{ backgroundColor: tint(index) }}
            >
              {/* Multiply: the product photo's white backdrop takes the tile's tint. */}
              <span className="flex aspect-[4/5] items-center justify-center p-2 mix-blend-multiply transition-transform duration-300 group-hover:scale-[1.03] sm:p-4">
                <Mockup design={PLACEHOLDER} color={DEFAULT_COLORS[key]} label="" className="w-full" />
              </span>
              <span className="text-fg block px-3 pb-3 text-sm font-semibold">{names[key]}</span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
