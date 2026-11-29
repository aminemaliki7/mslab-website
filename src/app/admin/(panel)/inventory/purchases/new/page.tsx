import { ExpenseForm } from "@/components/admin/business/expense-form";
import { AdminPageHeader, Panel } from "@/components/admin/ui";
import { shellDict } from "@/features/admin/shell-dictionary";
import { businessToday } from "@/features/business/dates";
import { businessTitle, getBusinessT } from "@/features/business/lang";
import { requirePermission } from "@/features/business/permissions";
import { listCategories, listSuppliers, productOptions } from "@/features/business/queries";

export const generateMetadata = businessTitle((b) => b.scan.receiveTitle);

/**
 * Goods receipt (ADR-030): the expense form opened as a stock purchase, with the scan bar. Saving
 * goes through business_record_expense like any purchase (stock + purchase cost + expense, one
 * transaction), then opens the recorded purchase. `?scan=1` opens the camera at once.
 */
export default async function ReceiveGoodsPage({ searchParams }: PageProps<"/admin/inventory/purchases/new">) {
  const { can } = await requirePermission("business.expenses.manage");
  const { lang, b } = await getBusinessT();
  const params = await searchParams;
  const [{ data: categories }, { data: suppliers }, products] = await Promise.all([listCategories("expense"), listSuppliers(), productOptions()]);

  return (
    <>
      <AdminPageHeader title={b.scan.receiveTitle} description={b.scan.receiveDescription} back={{ href: "/admin/inventory/purchases", label: shellDict(lang).purchases.title }} />
      <Panel className="max-w-4xl">
        <ExpenseForm
          key={params.scan === "1" ? "scan" : "manual"}
          today={businessToday()}
          initialTreatment="stock_purchase"
          stay={false}
          defaultLabel={b.scan.receiveLabel}
          autoScan={params.scan === "1"}
          canCreateItem={can("business.products.manage")}
          categories={categories.filter((c) => c.is_active).map((c) => ({ value: c.id, label: c.name }))}
          suppliers={suppliers.filter((s) => !s.is_archived).map((s) => ({ value: s.id, label: s.name }))}
          stockItems={products.filter((p) => p.track_stock).map((p) => ({ id: p.id, name: p.name, unit: p.unit, purchase_cost: p.purchase_cost, sku: p.sku, barcode: p.barcode }))}
        />
      </Panel>
    </>
  );
}
