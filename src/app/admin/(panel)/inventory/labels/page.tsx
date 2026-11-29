import { LabelSheet } from "@/components/admin/business/label-sheet";
import { AdminPageHeader } from "@/components/admin/ui";
import { businessTitle, getBusinessT } from "@/features/business/lang";
import { requirePermission } from "@/features/business/permissions";
import { productOptions } from "@/features/business/queries";

export const generateMetadata = businessTitle((b) => b.labels.title);

/** Barcode labels for stock items (ADR-030): the reference printed as Code 128, read by the sale scanner. */
export default async function LabelsPage({ searchParams }: PageProps<"/admin/inventory/labels">) {
  await requirePermission("business.read");
  const { b } = await getBusinessT();
  const params = await searchParams;
  const products = await productOptions();
  const items = products
    .filter((p) => p.item_type !== "service")
    .map((p) => ({ id: p.id, name: p.name, sku: p.sku, selling_price: p.selling_price, unit: p.unit }));
  // ?item=<id> (one label, from an item page) or ?items=<id>:<qty>,… (from a delivery just received).
  const known = new Set(items.map((i) => i.id));
  const initial: Record<string, number> = {};
  if (typeof params.item === "string" && known.has(params.item)) initial[params.item] = 1;
  if (typeof params.items === "string") {
    for (const pair of params.items.split(",").slice(0, 100)) {
      const [id, qty] = pair.split(":");
      const n = Math.floor(Number(qty));
      if (known.has(id) && Number.isFinite(n) && n > 0) initial[id] = Math.min(n, 200);
    }
  }

  return (
    <>
      <div className="print:hidden">
        <AdminPageHeader title={b.labels.title} description={b.labels.description} back={{ href: "/admin/inventory", label: b.products.title }} />
      </div>
      <LabelSheet items={items} initial={initial} />
    </>
  );
}
