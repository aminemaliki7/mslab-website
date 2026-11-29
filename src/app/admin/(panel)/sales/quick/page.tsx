import Link from "next/link";
import { ScanCounter } from "@/components/admin/business/scan-counter";
import { AdminPageHeader } from "@/components/admin/ui";
import { businessTitle, getBusinessT } from "@/features/business/lang";
import { requirePermission } from "@/features/business/permissions";
import { customerOptions, productOptions } from "@/features/business/queries";

export const generateMetadata = businessTitle((b) => b.quick.sellTitle);

/**
 * "Vendre" (ADR-030): scan → one tap. Walk-in, paid in full and handed over by default; the full
 * sale form (discounts, custom lines, dates) stays one link away. `?scan=1` opens the camera.
 */
export default async function QuickSellPage({ searchParams }: PageProps<"/admin/sales/quick">) {
  const { can } = await requirePermission("business.sales.manage");
  const { b } = await getBusinessT();
  const params = await searchParams;
  const [products, customers] = await Promise.all([productOptions(), customerOptions()]);

  return (
    <>
      <AdminPageHeader
        title={b.quick.sellTitle}
        description={b.quick.sellDescription}
        actions={
          <Link href="/admin/sales/orders/new" className="text-accent inline-flex min-h-11 items-center text-sm font-medium underline-offset-4 hover:underline">
            {b.quick.moreOptions}
          </Link>
        }
      />
      <ScanCounter
        key={params.scan === "1" ? "scan" : "manual"}
        mode="sell"
        items={products.filter((p) => p.item_type !== "service")}
        parties={customers.map((c) => ({ value: c.id, label: c.phone ? `${c.name} · ${c.phone}` : c.name }))}
        autoScan={params.scan === "1"}
        canCreateItem={false}
        canReceive={can("business.expenses.manage")}
      />
    </>
  );
}
