import Link from "next/link";
import type { ReactNode } from "react";
import { ArrowIcon } from "@/components/ui/icons";
import { Badge } from "@/components/ui/layout";
import type { StatusLabel } from "@/features/admin/labels";
import { cn } from "@/lib/utils";

/**
 * Page title + one plain sentence saying what the page is for, optional back link and actions.
 * Every admin page starts with this so a new team member always knows where they are.
 */
export function AdminPageHeader({ title, description, actions, back }: { title: string; description?: string; actions?: ReactNode; back?: { href: string; label: string } }) {
  return (
    <div className="mb-6">
      {back ? (
        <Link href={back.href} className="text-fg-muted hover:text-fg mb-1 inline-flex min-h-8 items-center gap-1.5 text-[0.8125rem] pointer-coarse:min-h-11">
          <ArrowIcon width={16} height={16} className="-scale-x-100 rtl:scale-x-100" />
          {back.label}
        </Link>
      ) : null}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 dir="auto" className="text-fg text-xl font-semibold tracking-tight text-start">
            {title}
          </h1>
          {description ? <p className="text-fg-muted mt-1 max-w-3xl text-[0.8125rem] leading-relaxed">{description}</p> : null}
        </div>
        {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
      </div>
    </div>
  );
}

export function Panel({ title, description, children, className, actions, id }: { title?: string; description?: string; children: ReactNode; className?: string; actions?: ReactNode; id?: string }) {
  return (
    <section id={id} className={cn("border-line bg-bg scroll-mt-20 rounded-[var(--radius-card)] border", className)}>
      {title ? (
        <div className="border-line flex min-h-12 flex-wrap items-center justify-between gap-x-3 gap-y-1 border-b px-4 py-2.5">
          <div className="min-w-0">
            <h2 className="text-sm font-semibold">{title}</h2>
            {description ? <p className="text-fg-muted mt-0.5 text-xs">{description}</p> : null}
          </div>
          {actions}
        </div>
      ) : null}
      <div className="p-4">{children}</div>
    </section>
  );
}

/** Folded section for fields most people never need (page address, display order…). */
export function Advanced({ label, hint, children }: { label: string; hint: string; children: ReactNode }) {
  return (
    <details className="border-line bg-bg group rounded-[var(--radius-card)] border">
      <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-3 px-4 py-2.5 [&::-webkit-details-marker]:hidden">
        <span>
          <span className="block text-sm font-semibold">{label}</span>
          <span className="text-fg-muted block text-sm">{hint}</span>
        </span>
        <span aria-hidden="true" className="text-fg-muted text-xl leading-none transition-transform group-open:rotate-45">
          +
        </span>
      </summary>
      <div className="border-line space-y-5 border-t p-4">{children}</div>
    </details>
  );
}

/**
 * A section folded by default: for what is rarely needed on a page (cancel, technical details,
 * history, reference tables). Keeps the screen short; one tap opens it.
 */
export function Fold({ title, hint, children, open = false, danger = false, className }: { title: string; hint?: string; children: ReactNode; open?: boolean; danger?: boolean; className?: string }) {
  return (
    <details open={open} className={cn("border-line bg-bg group rounded-[var(--radius-card)] border", className)}>
      <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-3 px-4 py-2.5 [&::-webkit-details-marker]:hidden">
        <span className="min-w-0">
          <span className={cn("block text-sm font-semibold", danger && "text-danger")}>{title}</span>
          {hint ? <span className="text-fg-muted block text-xs">{hint}</span> : null}
        </span>
        <span aria-hidden="true" className="text-fg-muted text-xl leading-none transition-transform group-open:rotate-45">
          +
        </span>
      </summary>
      <div className="border-line border-t p-4">{children}</div>
    </details>
  );
}

export function StatusBadge({ status }: { status: StatusLabel }) {
  return <Badge tone={status.tone}>{status.label}</Badge>;
}

export function Notice({ tone = "success", children }: { tone?: "success" | "warning" | "danger"; children: ReactNode }) {
  const tones = { success: "bg-success-soft text-success", warning: "bg-warning-soft text-warning", danger: "bg-danger-soft text-danger" };
  return (
    <p role={tone === "danger" ? "alert" : "status"} className={cn("mb-5 rounded-[var(--radius-control)] px-3.5 py-2.5 text-[0.8125rem] font-medium", tones[tone])}>
      {children}
    </p>
  );
}

export function EmptyState({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div className="border-line bg-bg text-fg-muted rounded-[var(--radius-card)] border border-dashed px-6 py-10 text-center text-[0.8125rem]">
      <p>{children}</p>
      {action ? <div className="mt-4 flex justify-center">{action}</div> : null}
    </div>
  );
}

/**
 * List table. From md up: a normal table. On phones each row becomes a card and every cell
 * shows its column name (pass `label` to <Td>) — no sideways scrolling.
 */
export function Table({ head, children }: { head: string[]; children: ReactNode }) {
  return (
    <div className="md:border-line md:bg-bg md:overflow-x-auto md:rounded-[var(--radius-card)] md:border">
      <table className="w-full text-start text-sm max-md:block md:min-w-[40rem]">
        <thead className="bg-surface text-fg-muted border-line border-b text-xs max-md:hidden">
          <tr>
            {head.map((h) => (
              <th key={h} scope="col" className="px-4 py-2.5 text-start font-medium whitespace-nowrap">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="md:divide-line max-md:block max-md:space-y-3 md:divide-y [&>tr]:max-md:border-line [&>tr]:max-md:bg-bg [&>tr]:max-md:block [&>tr]:max-md:rounded-[var(--radius-card)] [&>tr]:max-md:border [&>tr]:max-md:p-4">
          {children}
        </tbody>
      </table>
    </div>
  );
}

export function Td({ children, className, label }: { children: ReactNode; className?: string; label?: string }) {
  // dir="auto": customer text may be in another script than the interface.
  return (
    <td dir="auto" className={cn("px-4 py-2.5 align-top text-start text-[0.8125rem] max-md:flex max-md:items-start max-md:gap-3 max-md:px-0 max-md:py-1", className)}>
      {label ? <span className="text-fg-muted w-28 shrink-0 text-xs md:hidden">{label}</span> : null}
      <div className="min-w-0 max-md:flex-1">{children}</div>
    </td>
  );
}

/** GET filter bar (status + search) — shareable URLs, works without JS. */
export function FilterBar({
  action,
  q,
  status,
  statuses,
  labels,
}: {
  action: string;
  q?: string;
  status?: string;
  statuses: Record<string, { label: string }>;
  labels: { search: string; placeholder: string; status: string; allStatuses: string; submit: string };
}) {
  const control = "border-line-strong bg-bg h-9 rounded-[var(--radius-control)] border px-3 text-[0.8125rem] pointer-coarse:h-11";
  return (
    <form action={action} method="get" className="mb-5 grid grid-cols-[minmax(0,1fr)_auto] gap-2 sm:flex sm:flex-wrap">
      <label htmlFor="filter-q" className="sr-only">
        {labels.search}
      </label>
      <input id="filter-q" name="q" type="search" defaultValue={q} placeholder={labels.placeholder} className={cn(control, "col-span-2 min-w-0 sm:min-w-64 sm:flex-1")} />
      <label htmlFor="filter-status" className="sr-only">
        {labels.status}
      </label>
      <select id="filter-status" name="status" defaultValue={status ?? ""} className={cn(control, "min-w-0")}>
        <option value="">{labels.allStatuses}</option>
        {Object.entries(statuses).map(([value, s]) => (
          <option key={value} value={value}>
            {s.label}
          </option>
        ))}
      </select>
      <button type="submit" className="border-line-strong bg-bg hover:bg-surface h-9 rounded-[var(--radius-control)] border px-4 text-[0.8125rem] font-medium pointer-coarse:h-11">
        {labels.submit}
      </button>
    </form>
  );
}

export function Dl({ items }: { items: Array<{ label: string; value: ReactNode }> }) {
  return (
    <dl className="grid gap-x-6 gap-y-3 text-sm sm:grid-cols-[11rem_minmax(0,1fr)]">
      {items.map((item) => (
        <div key={item.label} className="contents">
          <dt className="text-fg-muted">{item.label}</dt>
          <dd dir="auto" className="text-fg min-w-0 break-words text-start max-sm:mb-2">
            {item.value}
          </dd>
        </div>
      ))}
    </dl>
  );
}


// ─── ADR-029 building blocks ────────────────────────────────────────────────

/** One figure with its definition. `hint` says exactly what is counted (no ambiguous KPI). */
export function KpiCard({ label, value, hint, href, tone }: { label: string; value: ReactNode; hint?: string; href?: string; tone?: "warning" | "danger" | "success" }) {
  const toneClass = tone === "danger" ? "text-danger" : tone === "warning" ? "text-warning" : tone === "success" ? "text-success" : "text-fg";
  const body = (
    <>
      <span className="text-fg-muted block text-xs font-medium">{label}</span>
      <span className={cn("mt-1 block text-xl font-semibold tabular-nums", toneClass)} dir="ltr">
        {value}
      </span>
      {hint ? <span className="text-fg-subtle mt-1 block text-xs leading-snug">{hint}</span> : null}
    </>
  );
  const box = "border-line bg-bg block h-full rounded-[var(--radius-card)] border p-4";
  return href ? (
    <Link href={href} className={cn(box, "hover:border-line-strong transition-colors")}>
      {body}
    </Link>
  ) : (
    <div className={box}>{body}</div>
  );
}

/** Link tabs (status views) with optional counts — shareable URLs, works without JavaScript. */
export function Tabs({ items, label }: { label: string; items: Array<{ href: string; label: string; count?: number; current: boolean }> }) {
  return (
    <nav aria-label={label} className="mb-5">
      <ul className="flex flex-wrap gap-1.5">
        {items.map((item) => (
          <li key={item.href}>
            <Link
              href={item.href}
              aria-current={item.current ? "page" : undefined}
              className={cn(
                "inline-flex min-h-8 items-center gap-1.5 rounded-[var(--radius-control)] border px-2.5 text-[0.8125rem] font-medium whitespace-nowrap pointer-coarse:min-h-11",
                item.current ? "border-line-strong bg-surface-strong text-fg" : "border-line bg-bg text-fg-muted hover:text-fg",
              )}
            >
              {item.label}
              {item.count !== undefined ? <span className="bg-surface-strong text-fg-muted rounded-full px-1.5 text-[0.6875rem] leading-5 tabular-nums">{item.count}</span> : null}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}


/** Small "see all" link for panel headers. */
export function SeeAll({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link href={href} className="text-accent inline-flex min-h-8 items-center text-xs font-medium hover:underline pointer-coarse:min-h-11">
      {children}
    </Link>
  );
}

/** Compact clickable list (dashboard panels): title, meta line, trailing badge or figure. */
export function RowList({ items, empty }: { empty: string; items: Array<{ key: string; href: string; title: string; meta: ReactNode; trailing?: ReactNode; muted?: boolean }> }) {
  if (items.length === 0) return <p className="text-fg-muted text-[0.8125rem]">{empty}</p>;
  return (
    <ul className="divide-line -mx-4 -my-4 divide-y">
      {items.map((item) => (
        <li key={item.key}>
          <Link href={item.href} className={cn("hover:bg-surface flex min-h-12 items-center justify-between gap-3 px-4 py-2", item.muted && "opacity-60")}>
            <span className="min-w-0">
              <span dir="auto" className="text-fg block truncate text-start text-[0.8125rem] font-medium">{item.title}</span>
              <span className="text-fg-muted block truncate text-xs">{item.meta}</span>
            </span>
            {item.trailing}
          </Link>
        </li>
      ))}
    </ul>
  );
}
