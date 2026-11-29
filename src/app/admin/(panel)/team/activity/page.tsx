import Link from "next/link";
import { filterSelectClass } from "@/components/admin/date-range";
import { AdminPageHeader, EmptyState, Notice, Table, Td } from "@/components/admin/ui";
import { Badge } from "@/components/ui/layout";
import { formatAdminDateTime } from "@/features/admin/dictionary";
import { shellTitle } from "@/features/admin/lang";
import { recentActivityLog } from "@/features/admin/queries";
import { shellDict, type AdminShellDict } from "@/features/admin/shell-dictionary";
import { getBusinessT } from "@/features/business/lang";
import { requirePermission } from "@/features/business/permissions";
import { staffOptions } from "@/features/business/queries";

export const generateMetadata = shellTitle((s) => s.activity.title);

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Audited table → readable name + record page (when the record has one). */
const TABLES: Record<string, { label: (s: AdminShellDict) => string; href?: string }> = {
  business_sales: { label: (s) => s.search.groups.orders, href: "/admin/sales/orders/" },
  business_sale_items: { label: (s) => s.search.groups.orders },
  business_payments: { label: (s) => s.items.payments },
  business_customers: { label: (s) => s.items.customers, href: "/admin/sales/customers/" },
  business_customer_notes: { label: (s) => s.items.customers },
  business_products: { label: (s) => s.items.stock, href: "/admin/inventory/items/" },
  inventory_movements: { label: (s) => s.items.movements },
  business_expenses: { label: (s) => s.items.expenses, href: "/admin/finance/expenses/" },
  business_expense_items: { label: (s) => s.items.expenses },
  business_suppliers: { label: (s) => s.items.suppliers },
  business_categories: { label: (s) => s.items.businessConfig },
  business_activities: { label: (s) => s.items.journal },
  business_activity_comments: { label: (s) => s.items.journal },
  business_tasks: { label: (s) => s.items.tasks, href: "/admin/operations/tasks/" },
  business_task_comments: { label: (s) => s.items.tasks },
  business_daily_reports: { label: (s) => s.items.reports, href: "/admin/finance/reports/" },
  business_report_corrections: { label: (s) => s.items.reports },
  business_report_comments: { label: (s) => s.items.reports },
  quotation_requests: { label: (s) => s.items.requests, href: "/admin/sales/requests/" },
  inquiries: { label: (s) => s.items.messages, href: "/admin/sales/messages/" },
  products: { label: (s) => s.items.catalogProducts, href: "/admin/catalog/products/" },
  product_images: { label: (s) => s.items.catalogProducts },
  categories: { label: (s) => s.items.catalogCategories, href: "/admin/catalog/categories/" },
  services: { label: (s) => s.items.catalogServices, href: "/admin/catalog/services/" },
  site_settings: { label: (s) => s.items.company },
  admin_profiles: { label: (s) => s.items.members },
  staff_roles: { label: (s) => s.items.members },
  role_permissions: { label: (s) => s.items.members },
  document_sequences: { label: (s) => s.items.numbering },
};

/**
 * Activity log (ADR-029): reads audit.log through the Phase 0 recent_activity() RPC, which refuses
 * callers without audit.read. Read-only; 50 rows per page, older pages with ?before=.
 */
export default async function ActivityPage({ searchParams }: PageProps<"/admin/team/activity">) {
  await requirePermission("audit.read");
  const { lang, b } = await getBusinessT();
  const s = shellDict(lang);
  const a = s.activity;
  const params = await searchParams;
  const before = typeof params.before === "string" && !Number.isNaN(Date.parse(params.before)) ? params.before : undefined;
  const actor = typeof params.actor === "string" && UUID.test(params.actor) ? params.actor : undefined;
  const [{ data, error }, staff] = await Promise.all([recentActivityLog({ before, actor }), staffOptions()]);
  const last = data.at(-1);
  const olderHref = last ? `/admin/team/activity?${new URLSearchParams({ before: last.occurred_at, ...(actor ? { actor } : {}) })}` : null;

  return (
    <>
      <AdminPageHeader title={a.title} description={a.description} />
      <form method="get" action="/admin/team/activity" className="mb-5 flex flex-wrap items-end gap-2">
        <label className="text-fg-muted grid gap-0.5 text-xs">
          {a.member}
          <select name="actor" defaultValue={actor ?? ""} className={filterSelectClass}>
            <option value="">{a.allMembers}</option>
            {staff.map((m) => (
              <option key={m.value} value={m.value}>
                {m.label}
              </option>
            ))}
          </select>
        </label>
        <button type="submit" className="border-line-strong bg-bg hover:bg-surface h-9 rounded-[var(--radius-control)] border px-3.5 text-[0.8125rem] font-medium pointer-coarse:h-11">
          {b.overview.apply}
        </button>
      </form>
      {error ? <Notice tone="danger">{error.code === "42501" ? a.forbidden : b.common.loadError}</Notice> : null}
      {data.length === 0 ? (
        <EmptyState>{a.empty}</EmptyState>
      ) : (
        <Table head={[a.colWhen, a.colWho, a.colAction, a.colWhat, a.colFields]}>
          {data.map((row) => {
            const table = TABLES[row.table_name];
            const fields = row.action === "UPDATE" && row.changes && typeof row.changes === "object" && !Array.isArray(row.changes) ? Object.keys(row.changes) : [];
            const href = table?.href && row.action !== "DELETE" && UUID.test(row.row_id) ? `${table.href}${row.row_id}` : null;
            return (
              <tr key={row.id}>
                <Td label={a.colWhen}>
                  <span className="whitespace-nowrap">{formatAdminDateTime(row.occurred_at, lang)}</span>
                </Td>
                <Td label={a.colWho}>{row.actor_name ?? <span className="text-fg-muted">{a.system}</span>}</Td>
                <Td label={a.colAction}>
                  <Badge tone={row.action === "DELETE" ? "danger" : row.action === "INSERT" ? "success" : "neutral"}>{a.actions[row.action as keyof typeof a.actions] ?? row.action}</Badge>
                </Td>
                <Td label={a.colWhat}>
                  {href ? (
                    <Link href={href} className="text-accent hover:underline">
                      {table?.label(s) ?? row.table_name}
                    </Link>
                  ) : (
                    (table?.label(s) ?? row.table_name)
                  )}
                </Td>
                <Td label={a.colFields}>
                  <span className="text-fg-muted font-mono text-xs break-all" dir="ltr">
                    {fields.slice(0, 6).join(", ")}
                    {fields.length > 6 ? ` +${fields.length - 6}` : ""}
                  </span>
                </Td>
              </tr>
            );
          })}
        </Table>
      )}
      <div className="mt-4 flex flex-wrap gap-2">
        {before ? (
          <Link href={actor ? `/admin/team/activity?actor=${actor}` : "/admin/team/activity"} className="border-line-strong bg-bg hover:bg-surface inline-flex h-9 items-center rounded-[var(--radius-control)] border px-3 text-[0.8125rem] font-medium pointer-coarse:h-11">
            {a.newest}
          </Link>
        ) : null}
        {olderHref && data.length >= 50 ? (
          <Link href={olderHref} className="border-line-strong bg-bg hover:bg-surface inline-flex h-9 items-center rounded-[var(--radius-control)] border px-3 text-[0.8125rem] font-medium pointer-coarse:h-11">
            {a.older}
          </Link>
        ) : null}
      </div>
    </>
  );
}
