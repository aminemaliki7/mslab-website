import { MarkSeen } from "@/components/admin/mark-seen";
import { RelatedTasksPanel } from "@/components/admin/business/related-tasks";
import { PrintFilesPanel } from "@/components/admin/print-files-panel";
import { getSalePrintFiles } from "@/features/creators/print-files";
import { shellDict } from "@/features/admin/shell-dictionary";
import Link from "next/link";
import { notFound } from "next/navigation";
import { PaymentForm, ReasonForm, SaleCommentForm, SaleNotesForm, SaleProductionForm, SaleStatusForm } from "@/components/admin/business/forms";
import { AdminPageHeader, Dl, Fold, Notice, Panel, StatusBadge, Table, Td } from "@/components/admin/ui";
import { Badge } from "@/components/ui/layout";
import { format } from "@/i18n/format";
import { formatAdminDateTime, translateMessage } from "@/features/admin/dictionary";
import { formatShortDay } from "@/features/business/dates";
import { businessTitle, getBusinessT } from "@/features/business/lang";
import { orderStatusLabel, paymentStatusLabel } from "@/features/business/labels";
import { dbCents, formatMoney, formatQty, inputAmount } from "@/features/business/money";
import { requirePermission } from "@/features/business/permissions";
import { getSale, staffNames, staffOptions } from "@/features/business/queries";
import { businessToday } from "@/features/business/dates";

export const generateMetadata = businessTitle((b) => b.sales.title);

export default async function SalePage({ params, searchParams }: PageProps<"/admin/sales/orders/[id]">) {
  const { can } = await requirePermission("business.read");
  const { lang, b } = await getBusinessT();
  const s = b.sales;
  const { id } = await params;
  const query = await searchParams;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const [{ sale, items, payments, events }, names, staff] = await Promise.all([getSale(id), staffNames(), staffOptions()]);
  if (!sale) notFound();
  // Shop orders: what to print for each line (product, colour, size, file).
  const printLines = sale.channel === "shop" ? await getSalePrintFiles(sale.id, sale.number) : [];
  const canManage = can("business.sales.manage");
  const cancelled = sale.order_status === "cancelled";
  const hasValidPayments = payments.some((p) => !p.is_void);
  const o = shellDict(lang).order;
  const showProduction = sale.order_status !== "delivered" || Boolean(sale.assigned_to || sale.delivery_due || sale.production_notes);
  const late = sale.delivery_due !== null && sale.delivery_due < businessToday() && sale.order_status !== "delivered" && !cancelled;

  return (
    <>
      {/* Opening this page clears its notifications (owner request). */}
      <MarkSeen kind="sale" id={id} />
      <AdminPageHeader
        title={format(s.detailTitle, { number: sale.number })}
        description={format(s.soldOn, { date: formatAdminDateTime(sale.sold_at, lang), name: names.get(sale.created_by ?? "") ?? b.common.unknownUser })}
        back={{ href: "/admin/sales/orders", label: s.title }}
        actions={
          <>
            <StatusBadge status={orderStatusLabel(b, sale.order_status)} />
            <StatusBadge status={paymentStatusLabel(b, sale.payment_status)} />
          </>
        }
      />
      {sale.channel === "shop" ? <Notice>{s.shopOrder}</Notice> : null}
      {query.saved ? <Notice>{translateMessage("Vente enregistrée.", lang)}</Notice> : null}
      {cancelled ? (
        <Notice tone="danger">{format(s.cancelled, { date: formatAdminDateTime(sale.cancelled_at, lang), reason: sale.cancel_reason ?? "" })}</Notice>
      ) : null}

      <div className="grid gap-4 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <div className="space-y-6">
          <Panel title={s.itemsTitle}>
            <Dl
              items={[
                {
                  label: b.common.customer,
                  value: sale.business_customers ? (
                    <Link href={`/admin/sales/customers/${sale.business_customers.id}`} className="text-accent font-medium">{sale.business_customers.name}</Link>
                  ) : (
                    b.common.walkIn
                  ),
                },
                ...(sale.channel === "shop"
                  ? [
                      { label: s.customerPhone, value: sale.business_customers?.phone ? <a href={`tel:${sale.business_customers.phone}`} className="text-accent" dir="ltr">{sale.business_customers.phone}</a> : "—" },
                      {
                        label: s.deliveryTo,
                        value: (
                          <span className="whitespace-pre-line" dir="auto">
                            {[sale.delivery_address, sale.delivery_city].filter(Boolean).join("\n") || "—"}
                          </span>
                        ),
                      },
                    ]
                  : []),
                ...(sale.quotation_requests ? [{ label: s.requestRef, value: <Link href={`/admin/sales/requests/${sale.quotation_requests.id}`} className="text-accent" dir="ltr">{sale.quotation_requests.reference}</Link> }] : []),
                ...(sale.due_date ? [{ label: s.dueDate, value: formatShortDay(sale.due_date, lang) }] : []),
              ]}
            />
            <div className="mt-5">
              <Table head={[s.lineDescription, b.common.quantity, b.common.unitPrice, s.lineTotal]}>
                {items.map((i) => (
                  <tr key={i.id}>
                    <Td>
                      {i.product_id ? <Link href={`/admin/inventory/items/${i.product_id}`} className="hover:text-accent font-medium">{i.description}</Link> : <span className="font-medium">{i.description}</span>}
                      <p className="text-fg-muted text-xs">{s.lineKind[i.line_kind]}{i.deducts_stock ? "" : ` · ${s.noStockDeduction}`}</p>
                    </Td>
                    <Td label={b.common.quantity} className="tabular-nums"><span dir="ltr">{formatQty(i.quantity, lang)}</span> {i.unit}</Td>
                    <Td label={b.common.unitPrice} className="tabular-nums">
                      {formatMoney(i.unit_price, lang)}
                      {dbCents(i.discount_amount) > 0 ? <p className="text-fg-muted text-xs">− {formatMoney(i.discount_amount, lang)}</p> : null}
                    </Td>
                    <Td label={s.lineTotal} className="font-semibold tabular-nums">{formatMoney(i.line_total, lang)}</Td>
                  </tr>
                ))}
              </Table>
            </div>
            <dl className="ms-auto mt-4 grid max-w-xs grid-cols-2 gap-y-1 text-sm">
              <dt className="text-fg-muted">{s.subtotal}</dt>
              <dd className="text-end tabular-nums" dir="ltr">{formatMoney(sale.subtotal, lang)}</dd>
              {dbCents(sale.discount_amount) > 0 ? (
                <>
                  <dt className="text-fg-muted">{b.common.discount}</dt>
                  <dd className="text-end tabular-nums" dir="ltr">− {formatMoney(sale.discount_amount, lang)}</dd>
                </>
              ) : null}
              <dt className="font-semibold">{b.common.total}</dt>
              <dd className="text-end text-lg font-semibold tabular-nums" dir="ltr">{formatMoney(sale.total, lang)}</dd>
              <dt className="text-fg-muted">{s.colPaid}</dt>
              <dd className="text-end tabular-nums" dir="ltr">{formatMoney(sale.amount_paid, lang)}</dd>
              <dt className="font-semibold">{s.remaining}</dt>
              <dd className={`text-end font-semibold tabular-nums ${dbCents(sale.balance) > 0 && !cancelled ? "text-warning" : ""}`} dir="ltr">{formatMoney(sale.balance, lang)}</dd>
            </dl>
          </Panel>

          <PrintFilesPanel lines={printLines} saleId={sale.id} lang={lang} canUpload={can("creators.products.review")} />

          <Panel title={s.paymentsTitle}>
            {payments.length === 0 ? <p className="text-fg-muted mb-4 text-sm">{s.paymentsEmpty}</p> : null}
            <ul className="mb-5 space-y-3">
              {payments.map((p) => (
                <li key={p.id} className="border-line rounded-[var(--radius-control)] border p-3 text-sm">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className={p.is_void ? "text-fg-muted line-through" : ""}>
                      {formatAdminDateTime(p.paid_at, lang)} · {b.paymentMethod[p.method]}
                      {p.reference ? ` · ${p.reference}` : ""} · {names.get(p.created_by ?? "") ?? b.common.unknownUser}
                    </span>
                    <span className="font-semibold tabular-nums" dir="ltr">{formatMoney(p.amount, lang)}</span>
                  </div>
                  {p.is_void ? (
                    <p className="text-danger mt-1 text-xs">
                      <Badge tone="danger">{s.voided}</Badge> {formatAdminDateTime(p.voided_at, lang)} · {p.void_reason}
                    </p>
                  ) : can("business.finance.correct") ? (
                    <details className="mt-2">
                      <summary className="text-fg-muted cursor-pointer text-xs">{s.voidPayment}</summary>
                      <div className="mt-2"><ReasonForm kind="voidPayment" id={p.id} /></div>
                    </details>
                  ) : null}
                </li>
              ))}
            </ul>
            {canManage && !cancelled && dbCents(sale.balance) > 0 ? <PaymentForm saleId={sale.id} balance={inputAmount(sale.balance, lang)} /> : null}
          </Panel>
        </div>

        <div className="space-y-6">
          {/* One "follow-up" section: status, then production (who, promised date, what to produce).
              A counter sale already handed over has no production to follow: that part is hidden
              unless it holds something. */}
          {!cancelled && (canManage || showProduction) ? (
            <Panel title={s.statusTitle}>
              {canManage ? <SaleStatusForm saleId={sale.id} status={sale.order_status} /> : null}
              {showProduction ? (
                <div className={canManage ? "border-line mt-5 border-t pt-5" : undefined}>
                  <h3 className="mb-3 text-sm font-semibold">{o.title}</h3>
                  {canManage ? (
                    <SaleProductionForm saleId={sale.id} assignedTo={sale.assigned_to} deliveryDue={sale.delivery_due} notes={sale.production_notes} staff={staff} />
                  ) : (
                    <Dl
                      items={[
                        { label: o.assignee, value: sale.assigned_to ? (names.get(sale.assigned_to) ?? "—") : o.unassigned },
                        { label: o.deliveryDue, value: sale.delivery_due ? formatShortDay(sale.delivery_due, lang) : "—" },
                        { label: o.notes, value: sale.production_notes ? <span className="whitespace-pre-line">{sale.production_notes}</span> : "—" },
                      ]}
                    />
                  )}
                  {late ? <p className="text-danger mt-3 text-xs font-medium">{o.late}</p> : null}
                </div>
              ) : null}
            </Panel>
          ) : null}

          <RelatedTasksPanel saleId={sale.id} lang={lang} s={shellDict(lang)} canAssign={can("business.tasks.assign")} />
          <Panel title={s.eventsTitle}>
            <ol className="space-y-2 text-sm">
              {events.map((e) => (
                <li key={e.id} className="border-line border-s-2 ps-3">
                  <p className="font-medium">
                    {e.event_type === "status" && e.from_status && e.to_status
                      ? format(s.event.status, { from: b.orderStatus[e.from_status], to: b.orderStatus[e.to_status] })
                      : s.event[e.event_type as keyof typeof s.event]}
                    {e.amount !== null && e.event_type !== "status" ? <span className="tabular-nums" dir="ltr"> · {formatMoney(e.amount, lang)}</span> : null}
                  </p>
                  <p className="text-fg-muted text-xs">
                    {formatAdminDateTime(e.created_at, lang)} · {names.get(e.created_by ?? "") ?? b.common.unknownUser}
                  </p>
                  {e.note && e.event_type !== "payment" ? <p dir="auto" className="text-fg-muted text-xs">{e.note}</p> : null}
                </li>
              ))}
            </ol>
            {canManage || can("business.journal.comment") ? (
              <div className="border-line mt-4 border-t pt-4">
                <SaleCommentForm saleId={sale.id} />
              </div>
            ) : null}
          </Panel>

          {/* Rarely needed: folded. Notes open by themselves when they hold something. */}
          {canManage ? (
            <Fold title={s.detailsTitle} open={Boolean(sale.notes)}>
              <SaleNotesForm saleId={sale.id} notes={sale.notes} dueDate={sale.due_date} />
            </Fold>
          ) : sale.notes ? (
            <Panel title={s.detailsTitle}><p dir="auto" className="text-sm whitespace-pre-line">{sale.notes}</p></Panel>
          ) : null}

          {canManage && !cancelled ? (
            <Fold title={s.cancelTitle} hint={s.cancelHint} danger>
              {hasValidPayments ? <p className="text-warning text-sm">{translateMessage("Annulez d'abord les paiements de cette vente.", lang)}</p> : <ReasonForm kind="cancelSale" id={sale.id} />}
            </Fold>
          ) : null}
        </div>
      </div>
    </>
  );
}
