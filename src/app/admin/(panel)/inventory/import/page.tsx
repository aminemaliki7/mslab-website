import Link from "next/link";
import { AddItems } from "@/components/admin/business/add-items";
import { AdminPageHeader } from "@/components/admin/ui";
import { businessTitle, getBusinessT } from "@/features/business/lang";
import { requirePermission } from "@/features/business/permissions";
import { productOptions } from "@/features/business/queries";

export const generateMetadata = businessTitle((b) => b.addItems.title);

/**
 * "Ajouter des articles" (ADR-030): one product by scanning it, or many from an Excel / CSV file.
 * Saving goes through importItems() (features/business/import-actions.ts). `?scan=1` opens the camera.
 */
export default async function AddItemsPage({ searchParams }: PageProps<"/admin/inventory/import">) {
  const { can } = await requirePermission("business.products.manage");
  const { b } = await getBusinessT();
  const params = await searchParams;
  const products = await productOptions();

  return (
    <>
      <AdminPageHeader
        title={b.addItems.title}
        description={b.addItems.description}
        actions={
          // Services, materials, category, unit, photo: the detailed item form.
          <Link href="/admin/inventory/items/new" className="text-accent inline-flex min-h-11 items-center text-sm font-medium underline-offset-4 hover:underline">
            {b.quick.moreOptions}
          </Link>
        }
      />
      <AddItems
        key={params.scan === "1" ? "scan" : "manual"}
        items={products.filter((p) => p.item_type !== "service")}
        canStock={can("business.stock.manage")}
        autoScan={params.scan === "1"}
      />
    </>
  );
}
