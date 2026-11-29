import Link from "next/link";
import { FinancialKpis } from "@/components/admin/business/summary-view";
import { PeriodFilter, resolvePeriod } from "@/components/admin/business/period-filter";
import { AdminPageHeader, EmptyState, KpiCard, Notice, Panel, Table, Td } from "@/components/admin/ui";
import { shellTitle } from "@/features/admin/lang";
import { shellDict } from "@/features/admin/shell-dictionary";
import { businessDateOf, businessToday, formatShortDay } from "@/features/business/dates";
import { getBusinessT } from "@/features/business/lang";
import { formatMoney } from "@/features/business/money";
import { requirePermission } from "@/features/business/permissions";
import { listReceivables, periodSummary } from "@/features/business/queries";
import { parseSummary } from "@/features/business/summary";

export const generateMetadata = shellTitle((s) => s.finance.title);

/**
 * Financial summary (ADR-029). Revenue, cash collected, outflows by nature and receivables are
 * kept apart on purpose; net profit is NOT shown because the data needed for it is not recorded.
 * Figures: business_period_summary() (Postgres) and the open balances of recorded sales.
 */
export default async function FinancePage({ searchParams }: PageProps<"/admin/finance">) {
  await requirePermission("business.read");
  const { lang, b } = await getBusinessT();
  const s = shellDict(lang);
  const f = s.finance;
  const period = resolvePeriod(await searchParams, businessToday());
  const [{ data: raw, error }, receivables] = await Promise.all([periodSummary(period.from, period.to), listReceivables(100)]);
  const sum = parseSummary(raw);
  const m = (cents: number) => formatMoney(cents, lang, { cents: true });

  return (
    <>
      <AdminPageHeader title={f.title} description={f.description} />
      <PeriodFilter action="/admin/finance" period={period} b={b} />
      {error || receivables.error ? <Notice tone="danger">{b.common.loadError}</Notice> : null}

      <FinancialKpis s={sum} b={b} lang={lang} />

      <Panel title={f.outflows} description={f.outflowsHint} className="mt-4">
        <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <li><KpiCard label={f.operating} value={m(sum.expensesOperating)} href="/admin/finance/expenses?treatment=operating" /></li>
          <li><KpiCard label={f.stock} value={m(sum.expensesStock)} href="/admin/inventory/purchases" /></li>
          <li><KpiCard label={f.investment} value={m(sum.expensesInvestment)} href="/admin/finance/expenses?treatment=investment" /></li>
          <li><KpiCard label={f.totalOut} value={m(sum.expensesTotal)} /></li>
        </ul>
      </Panel>

      <p className="text-fg-muted bg-surface border-line mt-4 rounded-[var(--radius-card)] border px-4 py-3 text-xs">{f.netProfit}</p>

      <section aria-labelledby="receivables" className="mt-6">
        <h2 id="receivables" className="text-sm font-semibold">{f.outstanding}</h2>
        <p className="text-fg-muted mb-3 text-xs">{f.outstandingHint}</p>
        {receivables.data.length === 0 ? (
          <EmptyState>{f.outstandingEmpty}</EmptyState>
        ) : (
          <>
            <Table head={[f.colSale, f.colCustomer, f.colDate, f.colTotal, f.colPaid, f.colBalance]}>
              {receivables.data.map((x) => (
                <tr key={x.id}>
                  <Td label={f.colSale}>
                    <Link href={`/admin/sales/orders/${x.id}`} className="text-accent font-semibold hover:underline" dir="ltr">
                      {x.number}
                    </Link>
                  </Td>
                  <Td label={f.colCustomer}>{x.business_customers?.name ?? <span className="text-fg-muted">{s.payments.walkIn}</span>}</Td>
                  <Td label={f.colDate}>{formatShortDay(businessDateOf(x.sold_at), lang)}</Td>
                  <Td label={f.colTotal}><span className="tabular-nums" dir="ltr">{formatMoney(x.total, lang)}</span></Td>
                  <Td label={f.colPaid}><span className="tabular-nums" dir="ltr">{formatMoney(x.amount_paid, lang)}</span></Td>
                  <Td label={f.colBalance}><span className="text-warning font-semibold tabular-nums" dir="ltr">{formatMoney(x.balance, lang)}</span></Td>
                </tr>
              ))}
            </Table>
          </>
        )}
      </section>

      <nav aria-label={f.shortcuts} className="mt-6 flex flex-wrap gap-2 text-[0.8125rem]">
        {[
          { href: "/admin/finance/analytics", label: s.items.analytics },
          { href: "/admin/finance/reports", label: s.items.reports },
          { href: "/admin/finance/expenses", label: s.items.expenses },
          { href: "/admin/sales/payments", label: s.items.payments },
        ].map((l) => (
          <Link key={l.href} href={l.href} className="border-line-strong bg-bg hover:bg-surface inline-flex h-9 items-center rounded-[var(--radius-control)] border px-3 font-medium pointer-coarse:h-11">
            {l.label}
          </Link>
        ))}
      </nav>
    </>
  );
}
