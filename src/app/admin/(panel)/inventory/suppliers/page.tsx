import { SupplierForm } from "@/components/admin/business/forms";
import { AdminPageHeader, EmptyState, Notice, Panel, Table, Td } from "@/components/admin/ui";
import { shellTitle } from "@/features/admin/lang";
import { shellDict } from "@/features/admin/shell-dictionary";
import Link from "next/link";
import { businessToday } from "@/features/business/dates";
import { getBusinessT } from "@/features/business/lang";
import { requirePermission } from "@/features/business/permissions";
import { listSuppliers } from "@/features/business/queries";

export const generateMetadata = shellTitle((s) => s.suppliers.title);

/** Suppliers (moved from "Catégories & fournisseurs", ADR-029). Entered by MSLAB — nothing pre-filled. */
export default async function SuppliersPage() {
  const { can } = await requirePermission("business.read");
  const { lang, b } = await getBusinessT();
  const s = shellDict(lang).suppliers;
  const { data, error } = await listSuppliers();
  // A supplier opens its purchases of the current year.
  const yearStart = `${businessToday().slice(0, 4)}-01-01`;

  return (
    <>
      <AdminPageHeader title={s.title} description={s.description} />
      {error ? <Notice tone="danger">{b.common.loadError}</Notice> : null}
      {can("business.expenses.manage") ? (
        <Panel id="new" title={b.settings.supplierName} className="mb-6">
          <SupplierForm />
        </Panel>
      ) : null}
      {data.length === 0 ? (
        <EmptyState>{b.settings.suppliersEmpty}</EmptyState>
      ) : (
        <Table head={[b.settings.supplierName, b.common.phone, b.common.email]}>
          {data.map((x) => (
            <tr key={x.id} className={x.is_archived ? "text-fg-muted" : undefined}>
              <Td label={b.settings.supplierName}>
                <Link href={`/admin/inventory/purchases?supplier=${x.id}&from=${yearStart}`} className="text-accent font-medium hover:underline">
                  {x.name}
                </Link>
              </Td>
              <Td label={b.common.phone}>
                <span dir="ltr">{x.phone ?? "—"}</span>
              </Td>
              <Td label={b.common.email}>
                <span dir="ltr">{x.email ?? "—"}</span>
              </Td>
            </tr>
          ))}
        </Table>
      )}
    </>
  );
}
