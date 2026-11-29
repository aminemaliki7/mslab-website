import { AdminPageHeader, EmptyState, Panel, RowList, StatusBadge } from "@/components/admin/ui";
import { SearchIcon } from "@/components/admin/icons";
import { requireAdmin } from "@/features/admin/auth";
import { formatAdminDateTime } from "@/features/admin/dictionary";
import { inquiryStatuses, quotationStatuses } from "@/features/admin/labels";
import { getAdminT, shellTitle } from "@/features/admin/lang";
import { searchInbox } from "@/features/admin/queries";
import { safeSearchTerm } from "@/features/admin/search";
import { shellDict } from "@/features/admin/shell-dictionary";
import { businessDict } from "@/features/business/dictionary";
import { orderStatusLabel } from "@/features/business/labels";
import { formatQty } from "@/features/business/money";
import { getPermissions } from "@/features/business/permissions";
import { searchBusiness } from "@/features/business/queries";
import { format } from "@/i18n/format";

export const generateMetadata = shellTitle((s) => s.search.title);

/**
 * Global search (ADR-029). Each group is queried only when the member holds its read permission,
 * and RLS filters the rows again. The term is sanitised for PostgREST filters (safeSearchTerm).
 */
export default async function SearchPage({ searchParams }: PageProps<"/admin/search">) {
  await requireAdmin();
  const [{ lang, t }, permissions, params] = await Promise.all([getAdminT(), getPermissions(), searchParams]);
  const s = shellDict(lang);
  const g = s.search.groups;
  const b = businessDict(lang);
  const q = safeSearchTerm(params.q);
  const can = (p: string) => permissions.has(p);
  const seesRequests = can("requests.read") || can("requests.read.custom") || can("requests.read.digital");

  const [business, inbox] =
    q.length >= 2
      ? await Promise.all([
          can("business.read") ? searchBusiness(q) : Promise.resolve({ customers: [], orders: [], items: [] }),
          seesRequests || can("messages.read") ? searchInbox(q) : Promise.resolve({ requests: [], messages: [] }),
        ])
      : [null, null];
  const qStatus = quotationStatuses(t);
  const iStatus = inquiryStatuses(t);

  const groups = business && inbox
    ? [
        {
          key: "customers",
          title: g.customers,
          items: business.customers.map((c) => ({ key: c.id, href: `/admin/sales/customers/${c.id}`, title: c.name, meta: [c.phone, c.email].filter(Boolean).join(" · ") })),
        },
        {
          key: "orders",
          title: g.orders,
          items: business.orders.map((o) => ({
            key: o.id,
            href: `/admin/sales/orders/${o.id}`,
            title: o.business_customers?.name ? `${o.number} · ${o.business_customers.name}` : o.number,
            meta: formatAdminDateTime(o.sold_at, lang),
            trailing: <StatusBadge status={orderStatusLabel(b, o.order_status)} />,
          })),
        },
        {
          key: "items",
          title: g.items,
          items: business.items.map((p) => ({ key: p.id, href: `/admin/inventory/items/${p.id}`, title: p.name, meta: [p.sku, `${formatQty(p.quantity_on_hand, lang)} ${p.unit}`].filter(Boolean).join(" · ") })),
        },
        {
          key: "requests",
          title: g.requests,
          items: (seesRequests ? inbox.requests : []).map((r) => ({
            key: r.id,
            href: `/admin/sales/requests/${r.id}`,
            title: r.company_name ? `${r.full_name} (${r.company_name})` : r.full_name,
            meta: `${r.reference} · ${formatAdminDateTime(r.created_at, lang)}`,
            trailing: <StatusBadge status={qStatus[r.status]} />,
          })),
        },
        {
          key: "messages",
          title: g.messages,
          items: (can("messages.read") ? inbox.messages : []).map((m) => ({
            key: m.id,
            href: `/admin/sales/messages/${m.id}`,
            title: m.subject,
            meta: `${m.full_name} · ${m.reference}`,
            trailing: <StatusBadge status={iStatus[m.status]} />,
          })),
        },
      ].filter((x) => x.items.length > 0)
    : [];

  return (
    <>
      <AdminPageHeader title={s.search.title} description={s.search.description} />
      <form method="get" action="/admin/search" role="search" className="relative mb-6 max-w-xl">
        <label htmlFor="search-page-q" className="sr-only">
          {s.ui.search}
        </label>
        <span className="text-fg-subtle pointer-events-none absolute inset-y-0 start-3 flex items-center">
          <SearchIcon />
        </span>
        <input id="search-page-q" name="q" type="search" defaultValue={q} autoFocus minLength={2} placeholder={s.ui.searchPlaceholder} className="border-line-strong bg-bg h-11 w-full rounded-[var(--radius-control)] border ps-10 pe-3" />
      </form>
      {q.length < 2 ? (
        <p className="text-fg-muted text-[0.8125rem]">{s.search.tooShort}</p>
      ) : groups.length === 0 ? (
        <EmptyState>{format(s.search.empty, { q })}</EmptyState>
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          {groups.map((group) => (
            <Panel key={group.key} title={group.title}>
              <RowList empty="" items={group.items} />
            </Panel>
          ))}
        </div>
      )}
    </>
  );
}
