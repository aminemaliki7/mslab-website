import { AddItems } from "@/components/admin/business/add-items";
import { AdminPageHeader } from "@/components/admin/ui";
import { businessTitle, getBusinessT } from "@/features/business/lang";
import { requirePermission } from "@/features/business/permissions";
import { listSuppliers, productOptions } from "@/features/business/queries";

export const generateMetadata = businessTitle((b) => b.addItems.title);

/**
 * "Ajouter des articles" (ADR-030): one product by scanning it, or many from an Excel / CSV file.
 * Saving goes through importItems() (features/business/import-actions.ts). `?scan=1` opens the camera.
 */
export default async function AddItemsPage({ searchParams }: PageProps<"/admin/inventory/import">) {
  const { can } = await requirePermission("business.products.manage");
  const { b } = await getBusinessT();
  const params = await searchParams;
  const [products, { data: suppliers }] = await Promise.all([productOptions(), listSuppliers()]);

  return (
    <>
      <AdminPageHeader title={b.addItems.title} description={b.addItems.description} />
      <AddItems
        key={params.scan === "1" ? "scan" : "manual"}
        items={products.filter((p) => p.item_type !== "service")}
        suppliers={suppliers.filter((s) => !s.is_archived).map((s) => ({ value: s.id, label: s.name }))}
        canStock={can("business.stock.manage")}
        canPurchase={can("business.expenses.manage")}
        autoScan={params.scan === "1"}
      />
    </>
  );
}
