import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { DesignForm } from "@/components/creators/design-form";
import { CopyLink } from "@/components/creators/shop/copy-link";
import { WorkspaceShell, WorkspaceSkeleton } from "@/components/creators/workspace-shell";
import { CREATORS_ENABLED } from "@/config/features";
import { getMyShopOverview, requireActiveCreator } from "@/features/creators/access";
import { DESIGN_PRODUCTS, isDesignProduct, type DesignProduct } from "@/features/creators/design-schema";
import { getDesignProductOptions, signedDesignThumbnails } from "@/features/creators/designs";
import { localizedValue, type ShopOverview } from "@/features/creators/shop-schema";
import type { Locale } from "@/i18n/config";
import { getDictionary, getLocale, type Dictionary } from "@/i18n/dictionaries";
import { format } from "@/i18n/format";
import { localizedPath } from "@/i18n/routes";
import { siteUrl } from "@/lib/env";
import { buildPageMetadata } from "@/lib/seo";

export async function generateMetadata(): Promise<Metadata> {
  const locale = await getLocale();
  const dict = await getDictionary(locale);
  if (!CREATORS_ENABLED) return { robots: { index: false, follow: false } };
  return buildPageMetadata({
    locale,
    route: { route: "creator-studio" },
    title: dict.creators.meta.studioTitle,
    description: dict.creators.studio.lead,
    index: false,
  });
}

/**
 * "Mes designs": an active creator sends designs (file + the products it should go on + colours)
 * and follows each one: review status, the products MSLAB made, and the design's share link.
 */
export default async function CreatorStudioPage() {
  if (!CREATORS_ENABLED) notFound();
  const locale = await getLocale();
  const dict = await getDictionary(locale);
  return (
    <Suspense fallback={<WorkspaceSkeleton />}>
      <StudioBody locale={locale} dict={dict} />
    </Suspense>
  );
}

async function StudioBody({ locale, dict }: { locale: Locale; dict: Dictionary }) {
  await requireActiveCreator(locale);
  const [shop, options] = await Promise.all([getMyShopOverview(), getDesignProductOptions(locale)]);
  const s = dict.creators.studio;
  const productNames = Object.fromEntries(DESIGN_PRODUCTS.map((key) => [key, dict.printOnDemand.studio.products[key]])) as Record<DesignProduct, string>;
  const w = dict.creatorShop.workspace;

  return (
    <WorkspaceShell locale={locale} t={dict.creators.workspace} title={s.title} current="studio">
      <p className="text-fg-muted max-w-2xl leading-relaxed">{s.lead}</p>
      <section aria-labelledby="design-new" className="border-line mt-6 rounded-[var(--radius-card)] border p-5 sm:p-6">
        <h2 id="design-new" className="text-fg mb-6 text-lg font-semibold">
          {s.newTitle}
        </h2>
        <DesignForm t={{ forms: dict.forms, studio: s, productNames, copy: w.copy, copied: w.copied }} options={options} linkBase={siteUrl} />
      </section>
      <section aria-labelledby="design-list" className="mt-10">
        <h2 id="design-list" className="text-fg text-lg font-semibold">
          {s.listTitle}
        </h2>
        {!shop ? (
          <p role="alert" className="text-danger mt-4 text-sm">
            {w.error}
          </p>
        ) : (
          <DesignList locale={locale} dict={dict} shop={shop} productNames={productNames} />
        )}
      </section>
    </WorkspaceShell>
  );
}

const DATE_LOCALES: Record<Locale, string> = { fr: "fr-MA", ar: "ar-MA", en: "en-GB" };

async function DesignList({ locale, dict, shop, productNames }: { locale: Locale; dict: Dictionary; shop: ShopOverview; productNames: Record<DesignProduct, string> }) {
  const s = dict.creators.studio;
  const w = dict.creatorShop.workspace;
  if (shop.designs.length === 0) return <p className="text-fg-muted mt-3">{s.empty}</p>;
  const thumbs = await signedDesignThumbnails(shop.designs.map((d) => ({ path: d.filePath, mimeType: d.mimeType })));
  const date = new Intl.DateTimeFormat(DATE_LOCALES[locale], { dateStyle: "medium", numberingSystem: "latn" });
  const linkOf = (slug: string) => shop.links.find((link) => link.designSlug === slug);

  return (
    <ul className="divide-line border-line mt-4 divide-y border-y">
      {shop.designs.map((design) => {
        const link = linkOf(design.slug);
        const published = design.products.some((p) => p.productStatus === "published");
        return (
          <li key={design.id} className="grid gap-4 py-6 sm:grid-cols-[8rem_1fr]">
            <div className="bg-paper-100 flex aspect-square items-center justify-center overflow-hidden rounded-[var(--radius-card)]">
              {thumbs[design.filePath] ? (
                // Private file through a short-lived signed URL (not served by the image optimizer).
                // eslint-disable-next-line @next/next/no-img-element
                <img src={thumbs[design.filePath]} alt="" className="size-full object-contain" loading="lazy" />
              ) : (
                <span className="text-fg-muted px-2 text-center text-xs break-all" dir="ltr">
                  {design.fileName}
                </span>
              )}
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-3">
                <h3 className="text-fg font-semibold" dir="auto">
                  {design.title}
                </h3>
                <span className="bg-paper-100 text-fg rounded-full px-2.5 py-0.5 text-xs font-semibold">{s.statuses[design.status]}</span>
              </div>
              <p className="text-fg-muted mt-1 text-sm">{format(s.sentOn, { date: date.format(new Date(design.createdAt)) })}</p>
              {design.status === "rejected" && design.statusReason ? (
                <p className="text-fg mt-2 text-sm whitespace-pre-line" dir="auto">
                  {format(s.reason, { reason: design.statusReason })}
                </p>
              ) : null}
              <ul className="mt-3 space-y-1 text-sm">
                {design.products.map((product) => (
                  <li key={product.productKey} className="flex flex-wrap items-center gap-x-3">
                    <span className="text-fg font-medium">{isDesignProduct(product.productKey) ? productNames[product.productKey] : product.productKey}</span>
                    {product.colors.length > 0 ? (
                      <span className="text-fg-muted">{product.colors.map((c) => localizedValue(c.name, locale)).join(", ")}</span>
                    ) : null}
                    <span className="text-fg-muted">·</span>
                    {product.productStatus === "published" && product.productSlug && shop.storeSlug ? (
                      <a
                        href={localizedPath(locale, { route: "creator-product", creator: shop.storeSlug, product: product.productSlug })}
                        className="text-accent inline-flex min-h-11 items-center font-semibold underline-offset-4 hover:underline"
                      >
                        {s.viewProduct}
                      </a>
                    ) : (
                      <span className="text-fg-muted">
                        {product.productStatus ? (w.statuses[product.productStatus as keyof typeof w.statuses] ?? product.productStatus) : design.status === "rejected" ? "—" : s.waiting}
                      </span>
                    )}
                  </li>
                ))}
              </ul>
              {link && design.status !== "rejected" ? (
                <div className="mt-4">
                  <p className="text-fg text-sm font-semibold">{s.link}</p>
                  <p className="text-fg-muted mt-0.5 mb-2 text-sm">{s.linkHint}</p>
                  <CopyLink url={`${siteUrl}/c/${link.code}`} label={w.copy} copiedLabel={w.copied} inputLabel={`${s.link} — ${design.title}`} />
                  <p className="text-fg-muted text-sm">{format(w.clicks, { recent: link.clicks30d, total: link.clicksTotal })}</p>
                </div>
              ) : null}
              {published && shop.storeSlug ? (
                <a
                  href={localizedPath(locale, { route: "creator-design", creator: shop.storeSlug, design: design.slug })}
                  className="text-accent mt-1 inline-flex min-h-11 items-center text-sm font-semibold underline-offset-4 hover:underline"
                >
                  {s.viewDesign}
                </a>
              ) : null}
            </div>
          </li>
        );
      })}
    </ul>
  );
}
