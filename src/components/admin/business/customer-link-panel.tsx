import Link from "next/link";
import { ActionButton } from "@/components/admin/admin-form";
import { buttonClasses } from "@/components/admin/button";
import { Panel, StatusBadge } from "@/components/admin/ui";
import { formatAdminDateTime, type AdminLang } from "@/features/admin/dictionary";
import type { AdminShellDict } from "@/features/admin/shell-dictionary";
import { linkInboxToCustomer } from "@/features/business/customer-actions";
import { businessDict } from "@/features/business/dictionary";
import { orderStatusLabel } from "@/features/business/labels";
import { formatMoney } from "@/features/business/money";
import { inboxCustomerContext } from "@/features/business/queries";

/**
 * Connects a website request or message to the business side (ADR-029 audit): linked customer,
 * or existing customers with the same e-mail / phone (link in one click, no duplicate), or
 * "create the customer" pre-filled; from a request, "new sale" and the sales it produced.
 * Shown only to members with business.read; buttons only with the matching permission.
 */
export async function CustomerLinkPanel({
  source,
  customerId,
  email,
  phone,
  lang,
  s,
  can,
}: {
  source: { kind: "request" | "inquiry"; id: string };
  customerId: string | null;
  email: string | null;
  phone: string | null;
  lang: AdminLang;
  s: AdminShellDict;
  can: (permission: string) => boolean;
}) {
  const c = s.crm;
  const b = businessDict(lang);
  const isRequest = source.kind === "request";
  const ctx = await inboxCustomerContext({ customerId, email, phone, requestId: isRequest ? source.id : undefined });
  const saleHref = (customer?: string) => `/admin/sales/orders/new?${new URLSearchParams({ ...(customer ? { customer } : {}), ...(isRequest ? { request: source.id } : {}) })}`;
  const createHref = `/admin/sales/customers/new?${isRequest ? "from_request" : "from_inquiry"}=${source.id}`;
  const hidden: Record<string, string> = isRequest ? { request_id: source.id } : { inquiry_id: source.id };

  return (
    <Panel title={c.title}>
      {ctx.linked ? (
        <div className="space-y-3">
          <p className="text-fg-muted text-xs">{c.linked}</p>
          <Link href={`/admin/sales/customers/${ctx.linked.id}`} className="text-accent block font-semibold hover:underline" dir="auto">
            {ctx.linked.name}
          </Link>
          <div className="flex flex-wrap gap-2">
            {can("business.sales.manage") ? (
              <Link href={saleHref(ctx.linked.id)} className={buttonClasses("primary", "sm")}>
                {c.newSale}
              </Link>
            ) : null}
            <Link href={`/admin/sales/customers/${ctx.linked.id}`} className={buttonClasses("secondary", "sm")}>
              {c.openCustomer}
            </Link>
          </div>
        </div>
      ) : (
        <div className="space-y-3">
          <p className="text-fg-muted text-[0.8125rem]">{isRequest ? c.notLinkedRequest : c.notLinkedMessage}</p>
          {ctx.matches.length > 0 ? (
            <div>
              <p className="text-fg mb-1.5 text-xs font-medium">{c.matches}</p>
              <ul className="divide-line border-line divide-y rounded-[var(--radius-control)] border">
                {ctx.matches.map((m) => (
                  <li key={m.id} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2">
                    <span className="min-w-0">
                      <Link href={`/admin/sales/customers/${m.id}`} className="text-fg block truncate text-[0.8125rem] font-medium hover:underline" dir="auto">
                        {m.name}
                      </Link>
                      <span className="text-fg-muted block truncate text-xs" dir="ltr">
                        {[m.email, m.phone].filter(Boolean).join(" · ")}
                      </span>
                    </span>
                    {can("business.customers.manage") ? <ActionButton action={linkInboxToCustomer} label={c.link} hidden={{ customer_id: m.id, ...hidden }} /> : null}
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
          <div className="flex flex-wrap gap-2">
            {can("business.customers.manage") ? (
              <Link href={createHref} className={buttonClasses(ctx.matches.length > 0 ? "secondary" : "primary", "sm")}>
                {c.create}
              </Link>
            ) : null}
            {isRequest && can("business.sales.manage") ? (
              <Link href={saleHref()} className={buttonClasses("secondary", "sm")}>
                {c.newSale}
              </Link>
            ) : null}
          </div>
        </div>
      )}

      {isRequest ? (
        <div className="border-line mt-4 border-t pt-3">
          <p className="text-fg-muted mb-1.5 text-xs font-medium">{c.sales}</p>
          {ctx.sales.length === 0 ? (
            <p className="text-fg-subtle text-xs">{c.noSales}</p>
          ) : (
            <ul className="space-y-1.5">
              {ctx.sales.map((sale) => (
                <li key={sale.id} className="flex flex-wrap items-center justify-between gap-2 text-[0.8125rem]">
                  <Link href={`/admin/sales/orders/${sale.id}`} className="text-accent font-medium hover:underline" dir="ltr">
                    {sale.number}
                  </Link>
                  <span className="text-fg-muted text-xs">{formatAdminDateTime(sale.sold_at, lang)}</span>
                  <span className="tabular-nums" dir="ltr">{formatMoney(sale.total, lang)}</span>
                  <StatusBadge status={orderStatusLabel(b, sale.order_status)} />
                </li>
              ))}
            </ul>
          )}
        </div>
      ) : null}
    </Panel>
  );
}
