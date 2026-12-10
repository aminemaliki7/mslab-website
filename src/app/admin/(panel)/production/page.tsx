import Link from "next/link";
import { ButtonLink } from "@/components/admin/button";
import { AdminPageHeader, EmptyState, Notice, StatusBadge, Table, Tabs, Td } from "@/components/admin/ui";
import { formatAdminDateTime } from "@/features/admin/dictionary";
import { shellTitle } from "@/features/admin/lang";
import { shellDict } from "@/features/admin/shell-dictionary";
import { getBusinessT } from "@/features/business/lang";
import { ORDER_STATUSES, orderStatusLabel, paymentStatusLabel } from "@/features/business/labels";
import { requirePermission } from "@/features/business/permissions";
import { listOrdersByStatus, orderStatusCounts, staffNames, type OrderStatus } from "@/features/business/queries";
import { businessToday, formatShortDay } from "@/features/business/dates";
import { formatQty } from "@/features/business/money";
import type { AdminLang } from "@/features/admin/dictionary";
import { format } from "@/i18n/format";

export const generateMetadata = shellTitle((s) => s.production.title);

/** Stages shown as board columns: the orders still moving through the workshop. */
const BOARD: OrderStatus[] = ["new", "confirmed", "in_production", "quality_check", "ready"];
const PER_STAGE = 50;

/**
 * Production tracking (ADR-029): the same business_sales rows as "Sales & orders", seen by stage.
 * No price here — the workshop view only needs who, what stage, since when. Status changes stay on
 * the order page (business_set_sale_status RPC, history kept in business_sale_events).
 */
export default async function ProductionPage({ searchParams }: PageProps<"/admin/production">) {
  const { can } = await requirePermission("business.read");
  const { lang, b } = await getBusinessT();
  const s = shellDict(lang);
  const p = s.production;
  const params = await searchParams;
  const status = typeof params.status === "string" && (ORDER_STATUSES as string[]).includes(params.status) ? (params.status as OrderStatus) : undefined;

  const [counts, names] = await Promise.all([orderStatusCounts(), staffNames()]);
  const today = businessToday();
  const tabs = [
    { href: "/admin/production", label: p.board, current: !status, count: BOARD.reduce((n, k) => n + counts[k], 0) },
    ...ORDER_STATUSES.map((k) => ({ href: `/admin/production?status=${k}`, label: b.orderStatus[k], count: counts[k], current: status === k })),
  ];
  const header = (
    <AdminPageHeader
      title={p.title}
      description={p.description}
      actions={can("business.sales.manage") ? <ButtonLink href="/admin/sales/orders/new">{s.quick.sale}</ButtonLink> : null}
    />
  );

  if (!status) {
    const columns = await Promise.all(BOARD.map((k) => listOrdersByStatus(k, PER_STAGE)));
    const failed = columns.some((c) => c.error);
    return (
      <>
        {header}
        <Tabs label={p.title} items={tabs} />
        {failed ? <Notice tone="danger">{b.common.loadError}</Notice> : null}
        {/* Board: one column per stage; columns stack on phones (no sideways scrolling). */}
        <div>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-5">
            {BOARD.map((k, i) => {
              const rows = columns[i].data;
              return (
                <section key={k} aria-labelledby={`col-${k}`} className="bg-surface border-line flex flex-col rounded-[var(--radius-card)] border sm:min-h-48">
                  <h2 id={`col-${k}`} className="flex items-center justify-between gap-2 px-3 py-0.5 text-[0.8125rem] font-semibold sm:py-2.5">
                    <Link href={`/admin/production?status=${k}`} className="inline-flex min-h-11 items-center hover:underline sm:min-h-0">
                      {b.orderStatus[k]}
                    </Link>
                    <span className="bg-bg border-line rounded-full border px-1.5 text-[0.6875rem] leading-5 tabular-nums">{counts[k]}</span>
                  </h2>
                  {rows.length === 0 ? (
                    <p className="text-fg-subtle px-3 pb-3 text-xs">{p.emptyColumn}</p>
                  ) : (
                    <ul className="space-y-2 px-2 pb-2">
                      {rows.map((o) => (
                        <li key={o.id}>
                          <Link href={`/admin/sales/orders/${o.id}`} className="bg-bg border-line hover:border-line-strong block rounded-[var(--radius-control)] border p-2.5">
                            <span className="flex items-center justify-between gap-2">
                              <span className="text-[0.8125rem] font-semibold tabular-nums" dir="ltr">{o.number}</span>
                              <StatusBadge status={paymentStatusLabel(b, o.payment_status)} />
                            </span>
                            <span dir="auto" className="text-fg mt-1 block truncate text-xs">
                              {o.business_customers?.name ?? s.payments.walkIn}
                            </span>
                            <Contents items={o.business_sale_items} lang={lang} max={2} />
                            <Planning assignee={o.assigned_to ? (names.get(o.assigned_to) ?? null) : null} due={o.delivery_due} today={today} lang={lang} lateLabel={s.order.late} />
                            <span className="text-fg-muted mt-0.5 block text-[0.6875rem]">{format(p.since, { date: formatAdminDateTime(o.status_changed_at, lang) })}</span>
                          </Link>
                        </li>
                      ))}
                    </ul>
                  )}
                  {counts[k] > rows.length ? (
                    <Link href={`/admin/production?status=${k}`} className="text-accent mt-auto px-3 pb-3 text-xs font-medium">
                      {b.common.seeAll} ({counts[k]})
                    </Link>
                  ) : null}
                </section>
              );
            })}
          </div>
        </div>
      </>
    );
  }

  const { data, error } = await listOrdersByStatus(status, 200);
  return (
    <>
      {header}
      <Tabs label={p.title} items={tabs} />
      {error ? <Notice tone="danger">{b.common.loadError}</Notice> : null}
      {data.length === 0 ? (
        <EmptyState>{p.empty}</EmptyState>
      ) : (
        <Table head={[p.colOrder, p.colCustomer, p.colDate, p.colStatus, p.colPayment]}>
          {data.map((o) => (
            <tr key={o.id}>
              <Td label={p.colOrder}>
                <Link href={`/admin/sales/orders/${o.id}`} className="text-accent font-semibold hover:underline" dir="ltr">
                  {o.number}
                </Link>
              </Td>
              <Td label={p.colCustomer}>
                {o.business_customers?.name ?? <span className="text-fg-muted">{s.payments.walkIn}</span>}
                <Contents items={o.business_sale_items} lang={lang} max={3} />
                <Planning assignee={o.assigned_to ? (names.get(o.assigned_to) ?? null) : null} due={o.delivery_due} today={today} lang={lang} lateLabel={s.order.late} />
              </Td>
              <Td label={p.colDate}>
                <span className="block">{formatAdminDateTime(o.sold_at, lang)}</span>
                <span className="text-fg-muted block text-xs">{format(p.since, { date: formatAdminDateTime(o.status_changed_at, lang) })}</span>
              </Td>
              <Td label={p.colStatus}>
                <StatusBadge status={orderStatusLabel(b, o.order_status)} />
              </Td>
              <Td label={p.colPayment}>
                <StatusBadge status={paymentStatusLabel(b, o.payment_status)} />
              </Td>
            </tr>
          ))}
        </Table>
      )}
    </>
  );
}

/** What the order contains ("2 × T-shirt brodé"): the workshop sees the work, not the price. */
function Contents({ items, lang, max }: { items: Array<{ position: number; description: string; quantity: number; unit: string | null }>; lang: AdminLang; max: number }) {
  if (items.length === 0) return null;
  const sorted = [...items].sort((a, b) => a.position - b.position);
  return (
    <ul className="text-fg-muted mt-1 space-y-0.5 text-[0.6875rem] leading-snug">
      {sorted.slice(0, max).map((i) => (
        <li key={i.position} className="truncate" dir="auto">
          <span className="tabular-nums" dir="ltr">{formatQty(i.quantity, lang)}</span>
          {i.unit ? ` ${i.unit}` : ""} × {i.description}
        </li>
      ))}
      {sorted.length > max ? <li>+{sorted.length - max}</li> : null}
    </ul>
  );
}

/** Who is on it and the date promised to the customer (late in red). */
function Planning({ assignee, due, today, lang, lateLabel }: { assignee: string | null; due: string | null; today: string; lang: AdminLang; lateLabel: string }) {
  if (!assignee && !due) return null;
  const late = due !== null && due < today;
  return (
    <span className="mt-1 flex flex-wrap items-center gap-x-2 text-[0.6875rem]">
      {assignee ? <span className="text-fg font-medium" dir="auto">{assignee}</span> : null}
      {due ? (
        <span className={late ? "text-danger font-semibold" : "text-fg-muted"}>
          {formatShortDay(due, lang)}
          {late ? ` · ${lateLabel}` : ""}
        </span>
      ) : null}
    </span>
  );
}
