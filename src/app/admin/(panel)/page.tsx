import Link from "next/link";
import { ChevronIcon, NavIconGlyph, PlusIcon, ScanIcon } from "@/components/admin/icons";
import { AdminPageHeader, Notice, Panel, RowList, SeeAll, StatusBadge } from "@/components/admin/ui";
import { requireAdmin } from "@/features/admin/auth";
import { formatAdminDateTime, type AdminLang } from "@/features/admin/dictionary";
import { guideDict } from "@/features/admin/guide-content";
import { inquiryStatuses, quotationStatuses } from "@/features/admin/labels";
import { getAdminT } from "@/features/admin/lang";
import type { NavIcon } from "@/features/admin/navigation";
import { newInboxCounts, recentInbox } from "@/features/admin/queries";
import { shellDict, type AdminShellDict } from "@/features/admin/shell-dictionary";
import { businessToday, formatDay } from "@/features/business/dates";
import { businessDict } from "@/features/business/dictionary";
import { formatMoney } from "@/features/business/money";
import { getPermissions } from "@/features/business/permissions";
import { listTasks, myOpenOrdersCount, periodSummary, reportForDay } from "@/features/business/queries";
import { parseSummary } from "@/features/business/summary";
import { format } from "@/i18n/format";

export async function generateMetadata() {
  const { lang } = await getAdminT();
  return { title: shellDict(lang).home.title };
}

type Action = { key: keyof AdminShellDict["home"]["actions"]; href: string; permission: string; icon: NavIcon | "plus" | "scan" };

/** The counter actions, in order; at most four are shown (those the member may do). */
const ACTIONS: Action[] = [
  // The two scanner screens (ADR-030): the member scans, the rest is automatic.
  { key: "sell", href: "/admin/sales/quick?scan=1", permission: "business.sales.manage", icon: "scan" },
  { key: "receive", href: "/admin/inventory/receive?scan=1", permission: "business.expenses.manage", icon: "box" },
  { key: "expense", href: "/admin/finance/expenses#new", permission: "business.expenses.manage", icon: "wallet" },
  { key: "customer", href: "/admin/sales/customers/new", permission: "business.customers.manage", icon: "users" },
  { key: "journal", href: "/admin/operations#new", permission: "business.journal.write", icon: "journal" },
  { key: "task", href: "/admin/operations/tasks#new", permission: "business.tasks.assign", icon: "check" },
];

/**
 * "Aujourd'hui" (ADR-029, simplified at the owner's request): the manager serves customers at the
 * counter, so the home page only offers the actions to record, today's three figures and a short
 * list of what is waiting. Everything else lives in its own page (menu). Figures come from
 * business_period_summary() for today — recorded rows only, never sample data.
 */
export default async function TodayPage() {
  // Session first: requireAdmin() marks the render as request-time (connection()) before any
  // Supabase client reads the clock; starting getPermissions() alongside it made Next report
  // "Date.now() while prerendering" on /admin.
  const admin = await requireAdmin();
  const [{ lang, t }, permissions] = await Promise.all([getAdminT(), getPermissions()]);
  const s = shellDict(lang);
  const h = s.home;
  const can = (p: string) => permissions.has(p);
  const firstName = (admin.profile.full_name ?? "").trim().split(/\s+/)[0];
  const seesRequests = can("requests.read") || can("requests.read.custom") || can("requests.read.digital");
  const seesMessages = can("messages.read");

  if (!can("business.read")) {
    const title = firstName ? format(h.hello, { name: firstName }) : h.title;
    if (!seesRequests && !seesMessages) {
      return (
        <>
          <AdminPageHeader title={title} />
          <Notice tone="warning">{h.noAccess}</Notice>
        </>
      );
    }
    return <WebsiteHome title={title} lang={lang} t={t} s={s} seesRequests={seesRequests} seesMessages={seesMessages} />;
  }

  const today = businessToday();
  const [{ data: raw, error }, inbox, { data: myTasks }, todayReport, myOrders] = await Promise.all([
    periodSummary(today, today),
    newInboxCounts(),
    listTasks({ view: "mine", userId: admin.id, today, limit: 50 }),
    reportForDay(today),
    myOpenOrdersCount(admin.id),
  ]);
  const sum = parseSummary(raw);
  const open = sum.ordersOpen;
  const money = (cents: number) => formatMoney(cents, lang, { cents: true });

  const actions = ACTIONS.filter((a) => can(a.permission)).slice(0, 4);

  // What is waiting, most urgent first; only non-zero lines, five at most.
  const todo = [
    { label: h.myOrders, value: myOrders, href: "/admin/production" },
    { label: h.toDeliver, value: open.ready ?? 0, href: "/admin/production?status=ready" },
    { label: h.toConfirm, value: open.new ?? 0, href: "/admin/production?status=new" },
    { label: h.overdueTasks, value: sum.tasksOverdue, href: "/admin/operations/tasks?view=overdue", danger: true },
    seesRequests ? { label: h.newRequests, value: inbox.requests, href: "/admin/sales/requests?status=new" } : null,
    seesMessages ? { label: h.newMessages, value: inbox.messages, href: "/admin/sales/messages?status=new" } : null,
    { label: h.lowStock, value: sum.lowStock, href: "/admin/inventory?view=low" },
    { label: h.myTasks, value: myTasks.length, href: "/admin/operations/tasks?view=mine" },
  ]
    .filter((x): x is { label: string; value: number; href: string; danger?: boolean } => x !== null && x.value > 0)
    .slice(0, 5);
  const closeDay = can("business.day.close") && !todayReport;

  return (
    <div className="mx-auto max-w-4xl">
      <AdminPageHeader
        title={firstName ? format(h.hello, { name: firstName }) : h.title}
        description={formatDay(today, lang)}
        actions={
          // The map of how sections connect (top of the guide), one tap away for new members.
          <Link href="/admin/guide#map" className="text-accent inline-flex min-h-11 items-center text-sm font-medium underline-offset-4 hover:underline">
            {guideDict(lang).map.link}
          </Link>
        }
      />

      {actions.length > 0 ? (
        <ul className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
          {actions.map((a, i) => (
            <li key={a.key}>
              <Link
                href={a.href}
                className={
                  i === 0 && a.key === "sell"
                    ? "bg-primary text-on-primary hover:bg-primary-hover flex min-h-20 flex-col items-start justify-between gap-2 rounded-[var(--radius-card)] p-4 text-[0.9375rem] font-semibold"
                    : "border-line bg-bg hover:border-line-strong hover:bg-surface/60 text-fg flex min-h-20 flex-col items-start justify-between gap-2 rounded-[var(--radius-card)] border p-4 text-[0.9375rem] font-semibold"
                }
              >
                <span className={i === 0 && a.key === "sell" ? "" : "text-primary"}>{a.icon === "plus" ? <PlusIcon size={22} /> : a.icon === "scan" ? <ScanIcon size={22} /> : <NavIconGlyph name={a.icon} size={22} />}</span>
                {h.actions[a.key]}
              </Link>
            </li>
          ))}
        </ul>
      ) : null}

      {error ? <Notice tone="danger">{businessDict(lang).common.loadError}</Notice> : null}
      {/* Today's three figures: one compact block on phones, three cards from tablet width. */}
      <ul className="border-line bg-bg divide-line mb-6 divide-y rounded-[var(--radius-card)] border sm:grid sm:grid-cols-3 sm:gap-3 sm:divide-y-0 sm:border-0 sm:bg-transparent">
        {[
          { label: h.salesToday, value: `${sum.salesCount} · ${money(sum.revenue)}`, href: "/admin/sales/orders" },
          { label: h.collectedToday, value: money(sum.collected), href: "/admin/sales/payments" },
          { label: h.owed, value: money(sum.receivableTotal), href: "/admin/finance", hint: h.owedHint, warn: sum.receivableTotal > 0 },
        ].map((k) => (
          <li key={k.label}>
            <Link href={k.href} className="hover:bg-surface sm:border-line sm:bg-bg sm:hover:border-line-strong flex min-h-12 items-center justify-between gap-3 px-4 py-2.5 sm:block sm:h-full sm:rounded-[var(--radius-card)] sm:border sm:p-4 sm:hover:bg-bg">
              <span className="text-fg-muted text-xs font-medium">{k.label}</span>
              <span className={`block text-base font-semibold tabular-nums sm:mt-1 sm:text-xl ${k.warn ? "text-warning" : "text-fg"}`} dir="ltr">
                {k.value}
              </span>
              {k.hint ? <span className="text-fg-subtle mt-1 hidden text-xs sm:block">{k.hint}</span> : null}
            </Link>
          </li>
        ))}
      </ul>

      <Panel title={h.todo}>
        {todo.length === 0 && !closeDay ? (
          <p className="text-success text-sm font-medium">{h.todoEmpty}</p>
        ) : (
          <ul className="divide-line -mx-4 -my-4 divide-y">
            {todo.map((x) => (
              <li key={x.label}>
                <Link href={x.href} className="hover:bg-surface flex min-h-12 items-center gap-3 px-4 py-2 text-sm">
                  <span className={`min-w-8 rounded-full px-2 text-center text-xs leading-6 font-semibold tabular-nums ${x.danger ? "bg-danger-soft text-danger" : "bg-warning-soft text-warning"}`}>{x.value}</span>
                  <span className="flex-1 font-medium">{x.label}</span>
                  <ChevronIcon size={16} className="text-fg-subtle rtl:-scale-x-100" />
                </Link>
              </li>
            ))}
            {closeDay ? (
              <li>
                <Link href="/admin/operations/closing" className="hover:bg-surface flex min-h-12 items-center gap-3 px-4 py-2 text-sm">
                  <span className="text-primary min-w-8 text-center">
                    <NavIconGlyph name="lock" size={18} />
                  </span>
                  <span className="flex-1 font-medium">{h.dayOpen}</span>
                  <ChevronIcon size={16} className="text-fg-subtle rtl:-scale-x-100" />
                </Link>
              </li>
            ) : null}
          </ul>
        )}
      </Panel>
    </div>
  );
}

type AdminT = Awaited<ReturnType<typeof getAdminT>>["t"];

/** Members without business access (website editors): the website inbox. */
async function WebsiteHome({ title, lang, t, s, seesRequests, seesMessages }: { title: string; lang: AdminLang; t: AdminT; s: AdminShellDict; seesRequests: boolean; seesMessages: boolean }) {
  const recent = await recentInbox(6);
  const qStatus = quotationStatuses(t);
  const iStatus = inquiryStatuses(t);
  return (
    <>
      <AdminPageHeader title={title} description={s.home.websiteIntro} />
      <div className="grid gap-4 xl:grid-cols-2">
        {seesRequests ? (
          <Panel title={s.tabs.requests} actions={<SeeAll href="/admin/sales/requests">{t.common.seeAll}</SeeAll>}>
            <RowList
              empty={s.home.recentRequestsEmpty}
              items={recent.requests.map((q) => ({
                key: q.id,
                href: `/admin/sales/requests/${q.id}`,
                title: q.company_name ? `${q.full_name} (${q.company_name})` : q.full_name,
                meta: `${q.reference} · ${formatAdminDateTime(q.created_at, lang)}`,
                trailing: <StatusBadge status={qStatus[q.status]} />,
              }))}
            />
          </Panel>
        ) : null}
        {seesMessages ? (
          <Panel title={s.tabs.messages} actions={<SeeAll href="/admin/sales/messages">{t.common.seeAll}</SeeAll>}>
            <RowList
              empty={t.dashboard.noMessages}
              items={recent.messages.map((i) => ({
                key: i.id,
                href: `/admin/sales/messages/${i.id}`,
                title: i.subject,
                meta: `${i.full_name} · ${i.reference} · ${formatAdminDateTime(i.created_at, lang)}`,
                trailing: <StatusBadge status={iStatus[i.status]} />,
              }))}
            />
          </Panel>
        ) : null}
      </div>
    </>
  );
}
