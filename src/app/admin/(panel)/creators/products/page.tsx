import { notFound } from "next/navigation";
import { buttonClasses } from "@/components/admin/button";
import { PrintFileForm } from "@/components/admin/creator-design-forms";
import { AdminPageHeader, EmptyState, Notice, Panel, StatusBadge } from "@/components/admin/ui";
import { CREATORS_ENABLED } from "@/config/features";
import { getAdminT } from "@/features/admin/lang";
import { requirePermission } from "@/features/business/permissions";
import { designAdminDict } from "@/features/creators/design-admin-dictionary";
import { listProductPrintFiles, PRINT_MIN_PIXELS } from "@/features/creators/print-files";
import { format } from "@/i18n/format";
import { localizedPath } from "@/i18n/routes";
import { catalogImageUrl } from "@/lib/supabase/storage";

export async function generateMetadata() {
  const { lang } = await getAdminT();
  return { title: designAdminDict(lang).print.productsTitle };
}

/**
 * Shop products (owner request 2026-12-05): each product's photo with, beside it, the design
 * alone — the exact file to print — to download, add or replace before any order arrives.
 */
export default async function CreatorProductsPage() {
  if (!CREATORS_ENABLED) notFound();
  await requirePermission("creators.products.review");
  const { lang, t } = await getAdminT();
  const d = designAdminDict(lang);
  const p = d.print;
  const { products, error } = await listProductPrintFiles();

  return (
    <>
      <AdminPageHeader title={p.productsTitle} description={p.productsDescription} />
      {error ? <Notice tone="danger">{t.common.loadError}</Notice> : null}
      {products.length === 0 && !error ? <EmptyState>{p.empty}</EmptyState> : null}
      <div className="grid gap-4 lg:grid-cols-2">
        {products.map((product) => {
          const { design } = product;
          const longest = design ? Math.max(design.width ?? 0, design.height ?? 0) : 0;
          const lowRes = design !== null && longest > 0 && longest < PRINT_MIN_PIXELS;
          const shopHref = product.creator.slug ? localizedPath("fr", { route: "creator-product", creator: product.creator.slug, product: product.slug }) : null;
          return (
            <Panel
              key={product.id}
              title={product.title}
              actions={product.status === "published" ? null : <StatusBadge status={{ label: d.productStatuses[product.status as keyof typeof d.productStatuses] ?? product.status, tone: "warning" }} />}
            >
              <div className="space-y-4">
                <div className="grid grid-cols-2 gap-3">
                  <figure>
                    <div className="bg-surface aspect-square overflow-hidden rounded-lg">
                      {product.photoPath ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={catalogImageUrl(product.photoPath)} alt="" className="size-full object-cover" />
                      ) : null}
                    </div>
                    <figcaption className="text-fg-muted mt-1 text-xs">{p.photo}</figcaption>
                  </figure>
                  <figure>
                    <div className="bg-surface flex aspect-square items-center justify-center overflow-hidden rounded-lg [background-image:repeating-conic-gradient(var(--color-line)_0_25%,transparent_0_50%)] [background-size:16px_16px]">
                      {product.previewUrl ? (
                        <a href={product.previewUrl} target="_blank" rel="noreferrer" className="block size-full">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img src={product.previewUrl} alt={design?.title ?? ""} className="size-full object-contain" />
                        </a>
                      ) : design ? (
                        <span className="text-fg-muted text-xs" dir="ltr">{design.mimeType}</span>
                      ) : (
                        <span className="text-danger px-3 text-center text-xs font-medium">{p.missing}</span>
                      )}
                    </div>
                    <figcaption className="text-fg-muted mt-1 text-xs">{p.designAlone}</figcaption>
                  </figure>
                </div>
                <p className="text-fg-muted text-xs">{product.creator.name ?? "—"}</p>
                {design && product.downloadUrl ? (
                  <div className="space-y-1">
                    <a href={product.downloadUrl} className={buttonClasses("primary", "md", "inline-flex items-center")}>
                      {p.download}
                    </a>
                    <p className="text-fg-muted text-xs" dir="ltr">
                      {design.fileName}
                      {design.width && design.height ? ` · ${design.width} × ${design.height} px` : ""}
                    </p>
                    {lowRes ? <p className="text-warning text-xs font-medium">{format(p.lowRes, { w: String(design.width), h: String(design.height) })}</p> : null}
                  </div>
                ) : null}
                <details open={!design} className="border-line rounded-[var(--radius-control)] border p-3">
                  <summary className="cursor-pointer text-sm font-medium">{design ? p.replace : p.add}</summary>
                  <div className="mt-3">
                    <PrintFileForm productId={product.id} hasFile={Boolean(design)} />
                  </div>
                </details>
                {shopHref ? (
                  <a href={shopHref} target="_blank" rel="noreferrer" className="text-accent text-sm underline-offset-4 hover:underline">
                    {p.openShop}
                  </a>
                ) : null}
              </div>
            </Panel>
          );
        })}
      </div>
    </>
  );
}
