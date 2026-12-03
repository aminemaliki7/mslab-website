import Link from "next/link";
import { ActionButton } from "@/components/admin/admin-form";
import { CloseDayForm } from "@/components/admin/business/report-task-forms";
import { Counters, FinancialKpis, OperationalDetails } from "@/components/admin/business/summary-view";
import { AdminPageHeader, Notice, Panel } from "@/components/admin/ui";
import { ButtonLink } from "@/components/admin/button";
import { addDays, businessToday, formatDay, isIsoDate } from "@/features/business/dates";
import { businessTitle, getBusinessT } from "@/features/business/lang";
import { requirePermission } from "@/features/business/permissions";
import { reopenDay } from "@/features/business/report-actions";
import { periodSummary, reportForDay } from "@/features/business/queries";
import { parseSummary } from "@/features/business/summary";

export const generateMetadata = businessTitle((b) => b.closing.title);

/**
 * End-of-day review: the live summary (same function as the overview), the day's timeline, the
 * manager's notes, then "Close business day". The report itself is built by Postgres.
 */
export default async function ClosingPage({ searchParams }: PageProps<"/admin/operations/closing">) {
  const { can } = await requirePermission("business.read");
  const { lang, b } = await getBusinessT();
  const c = b.closing;
  const params = await searchParams;
  const today = businessToday();
  const day = isIsoDate(params.day) && params.day <= today ? params.day : today;
  const [report, { data: raw, error }] = await Promise.all([reportForDay(day), periodSummary(day, day)]);
  const s = parseSummary(raw);
  // A reopened day counts as open again (same report, closed again later).
  const reopened = report?.status === "reopened";
  const closed = !!report && !reopened;
  const canClose = can("business.day.close");

  return (
    <>
      <AdminPageHeader
        title={c.title}
        description={c.description}
        actions={<ButtonLink href="/admin/finance/reports" variant="secondary">{b.reports.title}</ButtonLink>}
      />
      <nav aria-label={c.day} className="mb-6 flex flex-wrap items-center gap-3">
        <Link href={`/admin/operations/closing?day=${addDays(day, -1)}`} className="border-line-strong bg-bg hover:bg-surface inline-flex min-h-9 items-center rounded-[var(--radius-control)] border px-3 text-[0.8125rem] pointer-coarse:min-h-11">
          <span aria-hidden="true" className="rtl:-scale-x-100">←</span>&nbsp;{b.journal.previousDay}
        </Link>
        <h2 className="text-base font-semibold first-letter:uppercase">{formatDay(day, lang)}</h2>
        {day < today ? <Link href="/admin/operations/closing" className="text-accent inline-flex min-h-11 items-center text-sm font-medium">{b.journal.today}</Link> : null}
      </nav>

      {closed ? (
        <div className="mb-6 flex flex-wrap items-center gap-3">
          <div className="min-w-0 flex-1">
            <Notice tone="success">
              {c.alreadyClosed}{" "}
              <Link href={`/admin/finance/reports/${report.id}`} className="underline">{c.openReport}</Link>
            </Notice>
          </div>
          {/* Same day only: once the day is over, a correction by an administrator is needed. */}
          {canClose && day === today ? <ActionButton action={reopenDay} label={c.reopen} confirm={c.reopenConfirm} variant="secondary" hidden={{ day }} /> : null}
        </div>
      ) : null}
      {reopened ? <Notice tone="warning">{c.reopenedNotice}</Notice> : null}
      {error ? <Notice tone="danger">{b.common.loadError}</Notice> : null}

      <Panel title={`${c.summaryTitle} · ${c.financial}`}>
        <FinancialKpis s={s} b={b} lang={lang} />
      </Panel>

      <Panel title={`${c.summaryTitle} · ${c.operational}`} className="mt-6">
        <Counters
          items={[
            { label: c.ordersReceived, value: s.salesCount },
            { label: c.ordersCompleted, value: s.ordersCompleted },
            { label: c.ordersCancelled, value: s.ordersCancelled, tone: "warning" },
            { label: b.overview.newCustomers, value: s.newCustomers },
            { label: b.overview.tasks, value: s.tasksOpen, href: "/admin/operations/tasks" },
            { label: b.overview.lowStock, value: s.lowStock, href: "/admin/inventory?view=low", tone: "warning" },
          ]}
        />
        <div className="mt-6">
          <OperationalDetails s={s} b={b} lang={lang} />
        </div>
      </Panel>

      {!closed && canClose ? (
        <Panel title={c.close} className="mt-6">
          <CloseDayForm day={day} values={reopened ? report : undefined} />
        </Panel>
      ) : null}
    </>
  );
}
