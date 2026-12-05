import Link from "next/link";
import type { ReactNode } from "react";
import { ArrowIcon } from "@/components/ui/icons";
import { Container } from "@/components/ui/layout";
import { cn } from "@/lib/utils";

/**
 * Building blocks of the MSLAB Creators "Édition" pages (DESIGN_SYSTEM §13): serif headings,
 * hairline rules, text links. No cards, shadows, gradients or banners.
 */

/** Text link with a small arrow (mirrored in RTL). `strong`: the one teal action of a block. */
export function TextLink({ href, children, strong = false, className }: { href: string; children: ReactNode; strong?: boolean; className?: string }) {
  return (
    <Link
      href={href}
      className={cn(
        "group inline-flex min-h-11 items-center gap-2 text-sm underline-offset-[6px]",
        strong ? "text-primary hover:text-primary-hover font-medium underline decoration-1" : "text-ink-900 hover:underline",
        className,
      )}
    >
      {children}
      <ArrowIcon aria-hidden="true" width={15} height={15} className="transition-transform group-hover:translate-x-0.5 rtl:-scale-x-100 rtl:group-hover:-translate-x-0.5" />
    </Link>
  );
}

/** Rectangular primary button (the Creators section has no pill buttons). */
export const editionButtonClass =
  "bg-primary text-on-primary hover:bg-primary-hover inline-flex min-h-12 items-center justify-center gap-2 px-6 text-sm font-medium tracking-wide transition-colors";

/** Page opening: the h1 in the serif on the start side, the introduction and links beside it. */
export function PageIntro({ title, children, className }: { title: string; children?: ReactNode; className?: string }) {
  return (
    <Container className={cn("grid gap-6 pt-10 pb-10 sm:pt-14 lg:grid-cols-12 lg:gap-8 lg:pt-20 lg:pb-16", className)}>
      <h1 className="type-serif text-ink-900 text-[clamp(2.25rem,5.2vw,4rem)] text-balance lg:col-span-7">{title}</h1>
      {children ? <div className="lg:col-span-4 lg:col-start-9 lg:self-end">{children}</div> : null}
    </Container>
  );
}

/** Section title on a hairline, with an optional lead and link on the end side. */
export function SectionHead({ id, title, lead, action, className }: { id: string; title: string; lead?: string; action?: ReactNode; className?: string }) {
  return (
    <div className={cn("border-ink-900/15 flex flex-wrap items-end justify-between gap-x-8 gap-y-2 border-t pt-5", className)}>
      <div className="max-w-xl">
        <h2 id={id} className="type-serif text-ink-900 text-[clamp(1.75rem,3.2vw,2.5rem)]">
          {title}
        </h2>
        {lead ? <p className="text-ink-900/70 mt-2 text-sm leading-relaxed">{lead}</p> : null}
      </div>
      {action}
    </div>
  );
}
