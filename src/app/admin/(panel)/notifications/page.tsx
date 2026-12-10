import Link from "next/link";
import { ActionButton } from "@/components/admin/admin-form";
import { NotificationLink } from "@/components/admin/notification-link";
import { AdminPageHeader, EmptyState, Notice } from "@/components/admin/ui";
import { requireAdmin } from "@/features/admin/auth";
import { formatAdminDateTime } from "@/features/admin/dictionary";
import { format } from "@/i18n/format";
import { formatShortDay, isIsoDate } from "@/features/business/dates";
import { businessTitle, getBusinessT } from "@/features/business/lang";
import { markAllNotificationsRead } from "@/features/business/notification-actions";
import { listNotifications, unreadNotifications } from "@/features/business/queries";

export const generateMetadata = businessTitle((b) => b.notifications.title);

const HREF: Record<string, (id: string) => string> = {
  quotation_request: (id) => `/admin/sales/requests/${id}`,
  inquiry: (id) => `/admin/sales/messages/${id}`,
  daily_report: (id) => `/admin/finance/reports/${id}`,
  task: (id) => `/admin/operations/tasks/${id}`,
  product: (id) => `/admin/inventory/items/${id}`,
  sale: (id) => `/admin/sales/orders/${id}`,
  // Journal removed (2026-12-03): older activity notices open the day closing.
  activity: () => `/admin/operations/closing`,
};

const TONE: Record<string, string> = {
  "task.overdue": "bg-danger",
  "incident.reported": "bg-danger",
  "stock.low": "bg-warning",
  "task.assigned": "bg-accent",
};

/**
 * Personal notification inbox (RLS: recipients read their own rows only). Only unread ones are
 * listed (owner request): a notification that was opened — here or by opening its record —
 * leaves the list. `?all=1` shows the read ones too.
 */
export default async function NotificationsPage({ searchParams }: PageProps<"/admin/notifications">) {
  await requireAdmin();
  const { lang, b } = await getBusinessT();
  const n = b.notifications;
  const showAll = (await searchParams).all === "1";
  const unread = await unreadNotifications();
  const { data: all, error } = await listNotifications();
  const data = showAll ? all : all.filter((item) => !item.read_at);

  return (
    <>
      <AdminPageHeader
        title={n.title}
        description={n.description}
        actions={unread > 0 ? <ActionButton action={markAllNotificationsRead} label={n.markAll} /> : null}
      />
      <p className="text-fg-muted -mt-4 mb-6 flex flex-wrap gap-x-4 text-sm">
        {unread > 0 ? <span>{format(n.unread, { count: unread })}</span> : null}
        <Link href={showAll ? "/admin/notifications" : "/admin/notifications?all=1"} className="text-accent inline-flex min-h-11 items-center font-medium underline-offset-4 hover:underline">
          {showAll ? n.hideRead : n.showRead}
        </Link>
      </p>
      {error ? <Notice tone="danger">{b.common.loadError}</Notice> : null}
      {data.length === 0 ? (
        <EmptyState>{showAll ? n.empty : n.emptyUnread}</EmptyState>
      ) : (
        <ul className="border-line bg-bg divide-line divide-y rounded-[var(--radius-card)] border">
          {data.map((item) => {
            const href = HREF[item.entity_type]?.(item.entity_id) ?? "/admin";
            const reference = item.type === "report.closed" && item.reference && isIsoDate(item.reference) ? formatShortDay(item.reference, lang) : item.reference;
            return (
              <li key={item.id}>
                <NotificationLink id={item.id} href={href} unread={!item.read_at} className={`hover:bg-surface flex items-start gap-3 px-4 py-3 ${item.read_at ? "" : "bg-accent-soft/30"}`}>
                  <span aria-hidden="true" className={`mt-2 size-2.5 shrink-0 rounded-full ${item.read_at ? "bg-line-strong" : (TONE[item.type] ?? "bg-primary")}`} />
                  <span className="min-w-0 flex-1">
                    <span className={`block ${item.read_at ? "" : "font-semibold"}`}>{n.types[item.type] ?? item.type}</span>
                    {reference ? <span dir="auto" className="text-fg-muted block truncate text-sm">{reference}</span> : null}
                  </span>
                  <time dateTime={item.created_at} className="text-fg-muted shrink-0 text-xs">{formatAdminDateTime(item.created_at, lang)}</time>
                </NotificationLink>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}
