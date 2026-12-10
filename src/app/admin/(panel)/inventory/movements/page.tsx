import Link from "next/link";
import { FilterPanel } from "@/components/admin/filter-panel";
import { AdminPageHeader, EmptyState, Notice, Table, Td } from "@/components/admin/ui";
import { Badge } from "@/components/ui/layout";
import { formatAdminDateTime } from "@/features/admin/dictionary";
import { addDays, businessToday, isIsoDate } from "@/features/business/dates";
import { businessTitle, getBusinessT } from "@/features/business/lang";
import { MOVEMENT_TYPES, movementTone } from "@/features/business/labels";
import { dbMilli, formatQty } from "@/features/business/money";
import { requirePermission } from "@/features/business/permissions";
import { listMovements, staffNames, type MovementType } from "@/features/business/queries";

export const generateMetadata = businessTitle((b) => b.stock.title);

export default async function StockLedgerPage({ searchParams }: PageProps<"/admin/inventory/movements">) {
  await requirePermission("business.read");
  const { lang, b } = await getBusinessT();
  const s = b.stock;
  const params = await searchParams;
  const today = businessToday();
  const from = isIsoDate(params.from) ? params.from : addDays(today, -30);
  const to = isIsoDate(params.to) && params.to >= from ? params.to : today;
  const type = typeof params.type === "string" && (MOVEMENT_TYPES as string[]).includes(params.type) ? (params.type as MovementType) : undefined;
  const product = typeof params.product === "string" && /^[0-9a-f-]{36}$/i.test(params.product) ? params.product : undefined;
  const [{ data, error }, names] = await Promise.all([listMovements({ type, from, to, product }), staffNames()]);
  const control = "border-line-strong bg-bg h-9 rounded-[var(--radius-control)] border px-2.5 text-[0.8125rem] pointer-coarse:h-11";

  return (
    <>
      <AdminPageHeader title={s.title} description={s.description} />
      <FilterPanel label={b.common.filter} active={[params.from, type, product].filter(Boolean).length}>
        <form method="get" action="/admin/inventory/movements" className="mb-6 grid gap-3 sm:flex sm:flex-wrap sm:items-end">
          {product ? <input type="hidden" name="product" value={product} /> : null}
          <div className="grid grid-cols-2 gap-3 sm:contents">
            <label className="grid gap-1 text-sm">
              {b.common.from}
              <input type="date" name="from" defaultValue={from} className={control} />
            </label>
            <label className="grid gap-1 text-sm">
              {b.common.to}
              <input type="date" name="to" defaultValue={to} className={control} />
            </label>
          </div>
          <label className="grid gap-1 text-sm">
            {s.colType}
            <select name="type" defaultValue={type ?? ""} className={`${control} select-control pe-10`}>
              <option value="">{s.allTypes}</option>
              {MOVEMENT_TYPES.map((m) => (
                <option key={m} value={m}>{b.movementType[m]}</option>
              ))}
            </select>
          </label>
          <button type="submit" className="border-line-strong bg-bg hover:bg-surface h-9 rounded-[var(--radius-control)] border px-3.5 text-[0.8125rem] font-medium pointer-coarse:h-11">{b.common.filter}</button>
          {product ? <Link href="/admin/inventory/movements" className="text-accent inline-flex min-h-11 items-center text-sm">{b.common.all}</Link> : null}
        </form>
      </FilterPanel>
      {error ? <Notice tone="danger">{b.common.loadError}</Notice> : null}
      {data.length === 0 ? (
        <EmptyState>{s.empty}</EmptyState>
      ) : (
        <Table head={[s.colWhen, s.colProduct, s.colType, s.colQty, s.colAfter, s.colReason]}>
          {data.map((m) => (
            <tr key={m.id}>
              <Td className="whitespace-nowrap">
                {formatAdminDateTime(m.occurred_at, lang)}
                <p className="text-fg-muted text-xs">{names.get(m.created_by ?? "") ?? b.common.unknownUser}</p>
              </Td>
              <Td label={s.colProduct}>
                {m.business_products ? (
                  <Link href={`/admin/inventory/items/${m.business_products.id}`} className="hover:text-accent font-semibold">{m.business_products.name}</Link>
                ) : null}
              </Td>
              <Td label={s.colType}>
                <Badge tone={movementTone(m.movement_type, dbMilli(m.quantity))}>{b.movementType[m.movement_type]}</Badge>
              </Td>
              <Td label={s.colQty} className="font-semibold tabular-nums">
                <span dir="ltr">{dbMilli(m.quantity) > 0 ? "+" : ""}{formatQty(m.quantity, lang)}</span> <span className="text-fg-muted text-xs">{m.business_products?.unit}</span>
              </Td>
              <Td label={s.colAfter} className="tabular-nums"><span dir="ltr">{formatQty(m.quantity_after, lang)}</span></Td>
              <Td label={s.colReason}>
                {m.business_sales ? <Link href={`/admin/sales/orders/${m.business_sales.id}`} className="text-accent font-medium">{m.business_sales.number}</Link> : null}
                {m.business_expenses ? <Link href={`/admin/finance/expenses/${m.business_expenses.id}`} className="text-accent font-medium">{m.business_expenses.label}</Link> : null}
                {m.reason && !m.business_sales ? <p dir="auto" className="text-fg-muted text-xs">{m.reason}</p> : null}
              </Td>
            </tr>
          ))}
        </Table>
      )}
    </>
  );
}
