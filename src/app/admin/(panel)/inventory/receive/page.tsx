import Link from "next/link";
import { ScanCounter } from "@/components/admin/business/scan-counter";
import { AdminPageHeader } from "@/components/admin/ui";
import { businessTitle, getBusinessT } from "@/features/business/lang";
import { requirePermission } from "@/features/business/permissions";
import { listSuppliers, productOptions } from "@/features/business/queries";

export const generateMetadata = businessTitle((b) => b.quick.receiveTitle);

/**
 * "Recevoir" (ADR-030): scan the delivery → one tap. Label, date, amount (= items total), nature
 * and purchase-cost update are automatic; an unknown barcode becomes an item on the spot. The full
 * purchase form stays one link away. `?scan=1` opens the camera.
 */
export default async function QuickReceivePage({ searchParams }: PageProps<"/admin/inventory/receive">) {
  const { can } = await requirePermission("business.expenses.manage");
  const { b } = await getBusinessT();
  const params = await searchParams;
  const [products, { data: suppliers }] = await Promise.all([productOptions(), listSuppliers()]);

  return (
    <>
      <AdminPageHeader
        title={b.quick.receiveTitle}
        description={b.quick.receiveDescription}
        actions={
          <Link href="/admin/inventory/purchases/new" className="text-accent inline-flex min-h-11 items-center text-sm font-medium underline-offset-4 hover:underline">
            {b.quick.moreOptions}
          </Link>
        }
      />
      <ScanCounter
        key={params.scan === "1" ? "scan" : "manual"}
        mode="receive"
        items={products.filter((p) => p.track_stock)}
        parties={suppliers.filter((s) => !s.is_archived).map((s) => ({ value: s.id, label: s.name }))}
        autoScan={params.scan === "1"}
        canCreateItem={can("business.products.manage")}
        canReceive
      />
    </>
  );
}
