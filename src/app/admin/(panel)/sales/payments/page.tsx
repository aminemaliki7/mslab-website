import Link from "next/link";
import { DateRangeFilter, filterSelectClass } from "@/components/admin/date-range";
import { AdminPageHeader, EmptyState, KpiCard, Notice, Table, Td } from "@/components/admin/ui";
import { Badge } from "@/components/ui/layout";
import { formatAdminDateTime } from "@/features/admin/dictionary";
import { shellTitle } from "@/features/admin/lang";
import { shellDict } from "@/features/admin/shell-dictionary";
import { businessToday } from "@/features/business/dates";
import { getBusinessT } from "@/features/business/lang";
import { PAYMENT_METHODS } from "@/features/business/labels";
import { dbCents, formatMoney } from "@/features/business/money";
import { resolveRange } from "@/features/business/period";
import { requirePermission } from "@/features/business/permissions";
import { listPayments, type PaymentMethod } from "@/features/business/queries";

export const generateMetadata = shellTitle((s) => s.payments.title);

/** Every payment received, by payment date (ADR-029). Recorded from the sale page only. */
export default async function PaymentsPage({ searchParams }: PageProps<"/admin/sales/payments">) {
  await requirePermission("business.read");
  const { lang, b } = await getBusinessT();
  const p = shellDict(lang).payments;
  const params = await searchParams;
  const { from, to } = resolveRange(params, businessToday());
  const method = typeof params.method === "string" && (PAYMENT_METHODS as readonly string[]).includes(params.method) ? (params.method as PaymentMethod) : undefined;
  const { data, error } = await listPayments({ from, to, method });
  const total = data.filter((x) => !x.is_void).reduce((sum, x) => sum + dbCents(x.amount), 0);

  return (
    <>
      <AdminPageHeader
        title={p.title}
        description={p.description}
        actions={
          <a href={`/admin/export/payments?from=${from}&to=${to}`} download className="text-accent inline-flex min-h-9 items-center text-[0.8125rem] font-medium">
            ↓ {b.analytics.export}
          </a>
        }
      />
      <DateRangeFilter action="/admin/sales/payments" from={from} to={to} labels={{ from: b.common.from, to: b.common.to, apply: b.overview.apply }}>
        <label className="text-fg-muted grid gap-0.5 text-xs">
          {p.colMethod}
          <select name="method" defaultValue={method ?? ""} className={filterSelectClass}>
            <option value="">{p.allMethods}</option>
            {PAYMENT_METHODS.map((m) => (
              <option key={m} value={m}>
                {b.paymentMethod[m]}
              </option>
            ))}
          </select>
        </label>
      </DateRangeFilter>
      {error ? <Notice tone="danger">{b.common.loadError}</Notice> : null}

      <div className="mb-4 max-w-sm">
        <KpiCard label={p.total} value={formatMoney(total, lang, { cents: true })} />
      </div>

      {data.length === 0 ? (
        <EmptyState>{p.empty}</EmptyState>
      ) : (
        <Table head={[p.colDate, p.colSale, p.colCustomer, p.colMethod, p.colReference, p.colAmount]}>
          {data.map((x) => (
            <tr key={x.id} className={x.is_void ? "text-fg-muted" : undefined}>
              <Td label={p.colDate}>{formatAdminDateTime(x.paid_at, lang)}</Td>
              <Td label={p.colSale}>
                <Link href={`/admin/sales/orders/${x.sale_id}`} className="text-accent font-medium hover:underline">
                  {x.business_sales?.number ?? "—"}
                </Link>
              </Td>
              <Td label={p.colCustomer}>
                {x.business_customers ? (
                  <Link href={`/admin/sales/customers/${x.business_customers.id}`} className="hover:underline">
                    {x.business_customers.name}
                  </Link>
                ) : (
                  <span className="text-fg-muted">{p.walkIn}</span>
                )}
              </Td>
              <Td label={p.colMethod}>{b.paymentMethod[x.method]}</Td>
              <Td label={p.colReference}>{x.reference ?? "—"}</Td>
              <Td label={p.colAmount} className="md:text-end">
                <span className={`font-semibold tabular-nums ${x.is_void ? "line-through" : ""}`} dir="ltr">
                  {formatMoney(x.amount, lang)}
                </span>
                {x.is_void ? (
                  <Badge tone="danger" className="ms-2">
                    {p.voided}
                  </Badge>
                ) : null}
              </Td>
            </tr>
          ))}
        </Table>
      )}
    </>
  );
}
