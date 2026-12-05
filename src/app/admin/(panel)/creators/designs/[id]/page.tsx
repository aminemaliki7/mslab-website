import Link from "next/link";
import { notFound } from "next/navigation";
import { DesignReviewForms, ProductStatusButtons, PublishProductForm } from "@/components/admin/creator-design-forms";
import { AdminPageHeader, Dl, Panel, StatusBadge } from "@/components/admin/ui";
import { CREATORS_ENABLED } from "@/config/features";
import { formatAdminDateTime } from "@/features/admin/dictionary";
import { getAdminT } from "@/features/admin/lang";
import { requirePermission } from "@/features/business/permissions";
import { designStatusLabels } from "@/features/creators/admin-labels";
import { asCreatorsClient } from "@/features/creators/db-types";
import { designAdminDict } from "@/features/creators/design-admin-dictionary";
import { isDesignProduct } from "@/features/creators/design-schema";
import { CREATOR_FILES_BUCKET, getDesignProductOptions } from "@/features/creators/designs";
import { getDictionary } from "@/i18n/dictionaries";
import { format } from "@/i18n/format";
import { localizedPath } from "@/i18n/routes";
import { siteUrl } from "@/lib/env";
import { createSessionClient } from "@/lib/supabase/server";

export async function generateMetadata() {
  const { lang } = await getAdminT();
  return { title: designAdminDict(lang).title };
}

const PREVIEWABLE = new Set(["image/png", "image/jpeg", "image/webp"]);

function fileSize(bytes: number): string {
  return bytes >= 1024 * 1024 ? `${(bytes / (1024 * 1024)).toFixed(1)} Mo` : `${Math.max(1, Math.round(bytes / 1024))} Ko`;
}

export default async function CreatorDesignPage({ params }: PageProps<"/admin/creators/designs/[id]">) {
  if (!CREATORS_ENABLED) notFound();
  const { can } = await requirePermission("creators.products.review");
  const { lang } = await getAdminT();
  const d = designAdminDict(lang);
  const statuses = designStatusLabels(lang);
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();

  const db = asCreatorsClient(await createSessionClient());
  const { data: design } = await db.from("creator_designs").select("*").eq("id", id).maybeSingle();
  if (!design) notFound();

  const [{ data: creator }, { data: requests }, { data: links }, dict, options] = await Promise.all([
    db.from("creators").select("id, display_name, slug").eq("id", design.creator_id).maybeSingle(),
    db.from("creator_design_requests").select("*").eq("design_id", id).order("created_at"),
    db.from("creator_links").select("code, is_active").eq("design_id", id),
    getDictionary(lang),
    getDesignProductOptions(lang),
  ]);
  const productIds = (requests ?? []).flatMap((r) => (r.product_id ? [r.product_id] : []));
  const { data: products } = productIds.length
    ? await db.from("creator_products").select("*").in("id", productIds)
    : { data: [] as never[] };
  const revisionIds = (products ?? []).flatMap((p) => (p.published_revision_id ? [p.published_revision_id] : []));
  const { data: variants } = revisionIds.length
    ? await db.from("creator_product_variants").select("revision_id, color_option_id, size_option_id").in("revision_id", revisionIds)
    : { data: [] as never[] };

  // Private original: short-lived links (download, and inline view for raster images only).
  const files = db.storage.from(CREATOR_FILES_BUCKET);
  const [download, view] = await Promise.all([
    files.createSignedUrl(design.file_path, 60 * 10, { download: design.file_name }),
    PREVIEWABLE.has(design.mime_type) ? files.createSignedUrl(design.file_path, 60 * 10) : Promise.resolve({ data: null }),
  ]);

  const productNames = dict.printOnDemand.studio.products;
  const link = links?.[0];
  const hasPublished = (products ?? []).some((p) => p.status === "published");

  return (
    <>
      <AdminPageHeader
        title={design.title}
        description={format(d.sent, { date: formatAdminDateTime(design.created_at, lang), creator: creator?.display_name ?? "—" })}
        back={{ href: "/admin/creators/designs", label: d.title }}
        actions={<StatusBadge status={statuses[design.status]} />}
      />
      <div className="grid gap-4 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <div className="space-y-6">
          <Panel title={d.file} description={d.fileNote}>
            <div className="grid gap-4 sm:grid-cols-[12rem_1fr]">
              <div className="bg-surface flex aspect-square items-center justify-center overflow-hidden rounded-lg">
                {view.data?.signedUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={view.data.signedUrl} alt="" className="size-full object-contain" />
                ) : (
                  <span className="text-fg-muted text-xs" dir="ltr">
                    {design.mime_type}
                  </span>
                )}
              </div>
              <div>
                <Dl
                  items={[
                    { label: d.fileName, value: <span className="break-all" dir="ltr">{design.file_name}</span> },
                    { label: d.fileType, value: <span dir="ltr">{design.mime_type}</span> },
                    { label: d.fileSize, value: fileSize(design.size_bytes) },
                    { label: d.fileDims, value: design.width && design.height ? <span dir="ltr">{`${design.width} × ${design.height} px`}</span> : "—" },
                  ]}
                />
                {download.data?.signedUrl ? (
                  <a href={download.data.signedUrl} className="text-accent mt-3 inline-flex min-h-11 items-center text-sm font-semibold underline-offset-4 hover:underline">
                    {d.download}
                  </a>
                ) : null}
              </div>
            </div>
            {design.description ? (
              <div className="mt-4">
                <p className="text-fg-muted text-xs font-semibold">{d.descriptionLabel}</p>
                <p className="mt-1 text-sm whitespace-pre-line" dir="auto">
                  {design.description}
                </p>
              </div>
            ) : null}
          </Panel>

          <Panel title={d.products}>
            <div className="divide-line space-y-6 divide-y">
              {(requests ?? []).map((request) => {
                const key = request.product_key;
                const productOptions = isDesignProduct(key) ? options[key] : { colors: [], sizes: [] };
                const product = (products ?? []).find((p) => p.id === request.product_id) ?? null;
                const sold = (variants ?? []).filter((v) => product && v.revision_id === product.published_revision_id);
                const requested = productOptions.colors.filter((c) => request.color_option_ids.includes(c.id));
                return (
                  <section key={request.id} aria-labelledby={`product-${request.id}`} className="pt-6 first:pt-0">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <h3 id={`product-${request.id}`} className="text-fg text-base font-semibold">
                        {productNames[key as keyof typeof productNames] ?? key}
                      </h3>
                      <span className="text-fg-muted text-sm">
                        {d.productStatus} : {product ? (d.productStatuses[product.status as keyof typeof d.productStatuses] ?? product.status) : d.notMade}
                      </span>
                    </div>
                    <p className="text-fg-muted mt-1 text-sm">
                      {d.requestedColors} : {requested.length ? requested.map((c) => c.name).join(", ") : d.noColorsRequested}
                    </p>
                    {product && product.status === "published" && creator?.slug ? (
                      <a
                        href={localizedPath("fr", { route: "creator-product", creator: creator.slug, product: product.slug })}
                        target="_blank"
                        rel="noopener"
                        className="text-accent mt-1 inline-flex min-h-11 items-center text-sm font-semibold underline-offset-4 hover:underline"
                      >
                        {d.viewProduct}
                      </a>
                    ) : null}
                    {product ? (
                      <div className="mt-3">
                        <ProductStatusButtons productId={product.id} designId={design.id} status={product.status} />
                      </div>
                    ) : null}
                    {design.status === "approved" ? (
                      <div className="border-line mt-4 rounded-lg border p-4">
                        <PublishProductForm
                          requestId={request.id}
                          existing={Boolean(product)}
                          colors={productOptions.colors}
                          sizes={productOptions.sizes}
                          defaults={{
                            titleFr: product?.title_fr ?? design.title,
                            titleAr: product?.title_ar ?? "",
                            titleEn: product?.title_en ?? "",
                            descriptionFr: product?.description_fr ?? design.description ?? "",
                            descriptionAr: product?.description_ar ?? "",
                            descriptionEn: product?.description_en ?? "",
                            colorIds: product ? [...new Set(sold.flatMap((v) => (v.color_option_id ? [v.color_option_id] : [])))] : request.color_option_ids,
                            sizeIds: product ? [...new Set(sold.flatMap((v) => (v.size_option_id ? [v.size_option_id] : [])))] : productOptions.sizes.map((s) => s.id),
                          }}
                        />
                      </div>
                    ) : design.status !== "rejected" ? (
                      <p className="text-fg-muted mt-3 text-sm">{d.approveFirst}</p>
                    ) : null}
                  </section>
                );
              })}
            </div>
          </Panel>
        </div>

        <div className="space-y-6">
          <Panel title={d.decision}>
            {design.status === "rejected" && design.status_reason ? (
              <div className="mb-4">
                <p className="text-fg-muted text-xs font-semibold">{d.rejectionReason}</p>
                <p className="mt-1 text-sm whitespace-pre-line" dir="auto">
                  {design.status_reason}
                </p>
              </div>
            ) : null}
            <DesignReviewForms id={design.id} status={design.status} />
            {design.status === "approved" ? <p className="text-fg-muted text-sm">{statuses.approved.label}</p> : null}
          </Panel>
          <Panel title={d.colCreator}>
            {creator ? (
              can("creators.manage") ? (
                <Link href={`/admin/creators/accounts/${creator.id}`} className="text-accent text-sm font-semibold">
                  {creator.display_name}
                </Link>
              ) : (
                <p className="text-sm">{creator.display_name}</p>
              )
            ) : (
              "—"
            )}
          </Panel>
          {link ? (
            <Panel title={d.link}>
              <p className="font-[family-name:var(--font-geist-mono)] text-sm break-all" dir="ltr">{`${siteUrl}/c/${link.code}`}</p>
              {hasPublished && creator?.slug ? (
                <a
                  href={localizedPath("fr", { route: "creator-design", creator: creator.slug, design: design.slug })}
                  target="_blank"
                  rel="noopener"
                  className="text-accent mt-2 inline-flex min-h-11 items-center text-sm font-semibold underline-offset-4 hover:underline"
                >
                  {d.publicPage}
                </a>
              ) : null}
            </Panel>
          ) : null}
        </div>
      </div>
    </>
  );
}
