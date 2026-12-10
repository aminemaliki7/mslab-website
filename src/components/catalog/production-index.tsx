import Image from "next/image";
import Link from "next/link";
import { ArrowIcon } from "@/components/ui/icons";
import { PHOTOS } from "@/config/photos";
import { PRODUCTION_LINES } from "@/config/production-lines";
import type { Dictionary } from "@/i18n/dictionaries";
import { cn } from "@/lib/utils";

/**
 * Process inks (C, M, Y, K — the hero's control strip, docs/ART_DIRECTION.md), cycled over the
 * six lines as the small marker beside each card's number. The product itself always sits on
 * white (owner, 2026-12-06): no coloured background behind the products.
 */
const INKS = ["var(--color-process-c)", "var(--color-process-m)", "var(--color-process-y)", "var(--color-process-k)"] as const;

/**
 * MSLAB's six production lines as product cards: the line's product photo (transparent
 * cut-out printed with MSLAB's identity) on white, then number, name and summary.
 * Phones: compact rows (photo beside the text). Tablets: two columns. Desktop: three.
 * Every card leads to the production request (`href`).
 */
export function ProductionIndex({ dict, href, className }: { dict: Dictionary; href: string; className?: string }) {
  return (
    <ul className={cn("reveal-stagger grid gap-3 sm:grid-cols-2 sm:gap-5 lg:grid-cols-3 lg:gap-6", className)}>
      {PRODUCTION_LINES.map((line, index) => {
        const ink = INKS[index % INKS.length];
        const copy = dict.productionLines[line.key];
        return (
          <li key={line.key} className="flex">
            <Link
              href={href}
              className="lift group bg-bg flex w-full overflow-hidden rounded-[var(--radius-card)] shadow-[0_18px_40px_-32px_rgb(14_26_43/0.45)] ring-1 ring-[var(--color-line)] sm:flex-col"
            >
              <span className="border-line relative block aspect-square w-28 shrink-0 overflow-hidden border-e bg-white sm:aspect-[4/3] sm:w-full sm:border-e-0 sm:border-b">
                <Image
                  src={PHOTOS[line.photo]}
                  alt={dict.photos[line.photo]}
                  fill
                  sizes="(min-width: 1024px) 24rem, (min-width: 640px) 45vw, 7rem"
                  className="lift-photo object-contain p-3 drop-shadow-[0_14px_18px_rgb(14_26_43/0.16)] sm:p-[9%]"
                />
              </span>
              <span className="flex min-w-0 flex-1 flex-col p-4 sm:p-6">
                <span className="text-fg-subtle flex items-center gap-3 text-xs font-semibold tracking-[0.14em] tabular-nums max-sm:hidden">
                  <span aria-hidden="true" className="h-[3px] w-6 rounded-[1px]" style={{ backgroundColor: ink }} />
                  {String(index + 1).padStart(2, "0")}
                </span>
                <span className="type-display text-fg block text-lg leading-snug sm:mt-3 sm:text-[1.375rem]">{copy.name}</span>
                <span className="text-fg-muted mt-1.5 block text-sm leading-relaxed text-pretty sm:mt-2 sm:text-[0.9375rem]">{copy.summary}</span>
                <span className="text-fg group-hover:text-accent mt-auto hidden items-center gap-1.5 pt-5 text-sm font-semibold transition-colors sm:inline-flex">
                  {dict.cx.hero.quote}
                  <ArrowIcon
                    width={16}
                    height={16}
                    aria-hidden="true"
                    className="transition-transform group-hover:translate-x-0.5 rtl:-scale-x-100 rtl:group-hover:-translate-x-0.5"
                  />
                </span>
              </span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
