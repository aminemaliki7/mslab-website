import Link from "next/link";
import { ButtonLink } from "@/components/admin/button";
import { DateRangeFilter, filterSelectClass } from "@/components/admin/date-range";
import { AdminPageHeader, EmptyState, KpiCard, Notice, Table, Td } from "@/components/admin/ui";
import { Badge } from "@/components/ui/layout";
import { shellTitle } from "@/features/admin/lang";
import { shellDict } from "@/features/admin/shell-dictionary";
import { businessToday, formatShortDay } from "@/features/business/dates";
import { getBusinessT } from "@/features/business/lang";
import { dbCents, formatMoney } from "@/features/business/money";
import { resolveRange } from "@/features/business/period";
import { requirePermission } from "@/features/business/permissions";
import { listExpenses, listSuppliers } from "@/features/business/queries";

export const generateMetadata = shellTitle((s) => s.purchases.title);

/**
 * Stock purchases (ADR-029): the expenses of nature "stock_purchase" (business_record_expense posts
 * the `purchase` stock movements and updates the cost). Same rows as Finance › Expenses, filtered —
 * no second purchase table.
 */
export default async function PurchasesPage({ searchParams }: PageProps<"/admin/inventory/purchases">) {
  const { can } = await requirePermission("business.read");
  const { lang, b } = await getBusinessT();
  const s = shellDict(lang);
  const p = s.purchases;
  const params = await searchParams;
  const { from, to } = resolveRange(params, businessToday());
  const supplier = typeof params.supplier === "string" && /^[0-9a-f-]{36}$/i.test(params.supplier) ? params.supplier : undefined;
  const [{ data, error }, { data: suppliers }] = await Promise.all([listExpenses({ from, to, treatment: "stock_purchase", supplier }), listSuppliers()]);
  const total = data.filter((x) => !x.is_void).reduce((sum, x) => sum + dbCents(x.amount), 0);

  return (
    <>
      <AdminPageHeader
        title={p.title}
        description={p.description}
        actions={
          can("business.expenses.manage") ? (
            <>
              <ButtonLink href="/admin/inventory/receive?scan=1">{b.scan.scanDelivery}</ButtonLink>
              <ButtonLink href="/admin/inventory/purchases/new" variant="secondary">
                {p.record}
              </ButtonLink>
            </>
          ) : null
        }
      />
      <DateRangeFilter action="/admin/inventory/purchases" from={from} to={to} labels={{ from: b.common.from, to: b.common.to, apply: b.overview.apply }}>
        <label className="text-fg-muted grid gap-0.5 text-xs">
          {p.colSupplier}
          <select name="supplier" defaultValue={supplier ?? ""} className={filterSelectClass}>
            <option value="">{b.common.all}</option>
            {suppliers.map((x) => (
              <option key={x.id} value={x.id}>
                {x.name}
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
        <Table head={[p.colDate, p.colLabel, p.colSupplier, p.colAmount]}>
          {data.map((x) => (
            <tr key={x.id} className={x.is_void ? "text-fg-muted" : undefined}>
              <Td label={p.colDate}>{formatShortDay(x.expense_date, lang)}</Td>
              <Td label={p.colLabel}>
                <Link href={`/admin/finance/expenses/${x.id}`} className="text-accent font-medium hover:underline">
                  {x.label}
                </Link>
                {x.is_void ? (
                  <Badge tone="danger" className="ms-2">
                    {s.payments.voided}
                  </Badge>
                ) : null}
              </Td>
              <Td label={p.colSupplier}>
                {x.supplier_id && x.business_suppliers ? (
                  <Link href={`/admin/inventory/purchases?supplier=${x.supplier_id}&from=${from}&to=${to}`} className="hover:underline">
                    {x.business_suppliers.name}
                  </Link>
                ) : (
                  "—"
                )}
              </Td>
              <Td label={p.colAmount} className="md:text-end">
                <span className={`font-semibold tabular-nums ${x.is_void ? "line-through" : ""}`} dir="ltr">
                  {formatMoney(x.amount, lang)}
                </span>
              </Td>
            </tr>
          ))}
        </Table>
      )}
    </>
  );
}
