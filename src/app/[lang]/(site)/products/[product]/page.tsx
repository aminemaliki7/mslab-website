import type { Metadata } from "next";
import { notFound, permanentRedirect } from "next/navigation";
import { lang } from "next/root-params";
import { ProductActionBar } from "@/components/catalog/product-action-bar";
import { OfferBadge } from "@/components/catalog/offer-badge";
import { ProductCard, productCardLabels } from "@/components/catalog/product-card";
import { ProductGallery } from "@/components/catalog/product-gallery";
import { ProductArt } from "@/components/illustrations/product-art";
import { PRINT_ON_DEMAND_SLUG } from "@/components/illustrations/service-art";
import { STUDIO_SUPPORT_BY_PRODUCT } from "@/config/catalog-offers";
import { specTemplateFor } from "@/config/product-spec-templates";
import { listMockupProducts } from "@/features/print-on-demand/queries";
import { listServices } from "@/features/services/queries";
import { resolveVisualKey } from "@/features/catalog/visual";
import { JsonLd } from "@/components/content/json-ld";
import { RichText } from "@/components/content/rich-text";
import { AddToQuoteButton } from "@/components/quote/add-to-quote-button";
import { PhoneFold } from "@/components/ui/phone-fold";
import { ButtonLink } from "@/components/ui/button";
import { ArrowLink } from "@/components/ui/arrow-link";
import { Breadcrumbs } from "@/components/ui/breadcrumbs";
import { Container, Heading, Lead, Section } from "@/components/ui/layout";
import { getProductBySlug, listProducts, listRelatedProducts, type ProductDetail } from "@/features/catalog/queries";
import { hasLocale, locales, type Locale } from "@/i18n/config";
import { getDictionary, getLocale } from "@/i18n/dictionaries";
import { format } from "@/i18n/format";
import { localizedPath, type RouteKey, quoteFormHref, studioHref } from "@/i18n/routes";
import { siteUrl } from "@/lib/env";
import { buildPageMetadata } from "@/lib/seo";
import { STUDIO_ENABLED } from "@/config/features";

const NO_PRODUCT = "__none__";

/** Prerender the first pages of published products; the rest render on first request. */
export async function generateStaticParams() {
  const value = await lang();
  const locale: Locale = hasLocale(value) ? value : "fr";
  const { items } = await listProducts({ locale, page: 1 });
  return items.length > 0 ? items.map((p) => ({ product: p.slug })) : [{ product: NO_PRODUCT }];
}

function routesFor(product: ProductDetail): Record<Locale, RouteKey> {
  return Object.fromEntries(
    locales.map((l) => [l, { route: "product", slug: product.slugs[l] ?? product.slugs.fr }]),
  ) as Record<Locale, RouteKey>;
}

async function load(params: PageProps<"/[lang]/products/[product]">["params"]) {
  const { product: slug } = await params;
  const locale = await getLocale();
  if (slug === NO_PRODUCT) notFound();
  const decoded = decodeURIComponent(slug);
  const product = await getProductBySlug(locale, decoded);
  if (!product) notFound();
  const canonicalSlug = product.slugs[locale] ?? product.slugs.fr;
  if (decoded !== canonicalSlug) permanentRedirect(localizedPath(locale, { route: "product", slug: canonicalSlug }));
  return { locale, product };
}

export async function generateMetadata({ params }: PageProps<"/[lang]/products/[product]">): Promise<Metadata> {
  const { locale, product } = await load(params);
  const dict = await getDictionary(locale);
  const metadata = await buildPageMetadata({
    locale,
    route: routesFor(product),
    title: product.name,
    description: product.shortDescription ?? dict.pages.catalog.description,
  });
  const image = product.images[0];
  return image ? { ...metadata, openGraph: { ...metadata.openGraph, images: [{ url: image.url, alt: image.alt }] } } : metadata;
}

export default async function ProductPage({ params }: PageProps<"/[lang]/products/[product]">) {
  const { locale, product } = await load(params);
  const [dict, related, mockups, services] = await Promise.all([
    getDictionary(locale),
    listRelatedProducts(locale, product.id, product.categoryId),
    listMockupProducts(),
    listServices(locale),
  ]);
  const o = dict.cx.offer;
  const production = services.find((s) => s.slugs.fr === PRINT_ON_DEMAND_SLUG);
  const productionHref = production ? localizedPath(locale, { route: "service", slug: production.slug }) : null;
  // Studio link only when this product's support is active in the studio (admin → Studio).
  const support = STUDIO_SUPPORT_BY_PRODUCT[product.slugFr];
  const studioLink = STUDIO_ENABLED && support && mockups.includes(support) ? studioHref(locale, support) : null;
  // "What you specify" list for this kind of product (config/product-spec-templates.ts).
  const template = specTemplateFor(product.slugFr, product.category?.slugs.fr);
  const specItems = template ? dict.cx.specs[template] : [];

  const quoteHref = quoteFormHref(locale, product.id);
  const productUrl = `${siteUrl}${localizedPath(locale, { route: "product", slug: product.slug })}`;
  const crumbs = [
    { label: dict.nav.home, href: localizedPath(locale, { route: "home" }) },
    ...(product.category
      ? [{ label: product.category.name, href: localizedPath(locale, { route: "category", slug: product.category.slug }) }]
      : []),
    { label: product.name },
  ];

  return (
    <>
      {/* Verified fields only: no price/offers, ratings or availability (ADR-007/011). */}
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "Product",
          name: product.name,
          ...(product.shortDescription || product.description
            ? { description: product.shortDescription ?? product.description }
            : {}),
          ...(product.sku ? { sku: product.sku } : {}),
          ...(product.category ? { category: product.category.name } : {}),
          ...(product.images.length ? { image: product.images.map((i) => i.url) } : {}),
          url: productUrl,
        }}
      />

      <Section className="pt-4 pb-14 sm:pt-8 sm:pb-16 lg:pt-10 lg:pb-24">
        <Container>
          <Breadcrumbs label={dict.sections.breadcrumb} items={crumbs} />

          <div className="mt-4 grid gap-8 sm:mt-8 sm:gap-10 lg:grid-cols-2 lg:gap-14">
            <ProductGallery
              images={product.images}
              thumbLabelTemplate={dict.product.imageNumber}
              noImageLabel={dict.product.noImage}
              placeholder={<ProductArt kind={resolveVisualKey(product)} className="w-full max-w-sm" />}
            />

            <div>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
                <OfferBadge type={product.offerType} labels={o} />
                {/* Phones: the breadcrumb above already names the category. */}
                {product.category ? <p className="text-accent text-sm font-medium max-sm:hidden">{product.category.name}</p> : null}
              </div>
              <Heading as="h1" size="xl" className="mt-2">
                {product.name}
              </Heading>
              {product.sku ? (
                <p className="text-fg-muted mt-3 text-sm">
                  {dict.product.sku}{" "}
                  <bdi dir="ltr" className="text-fg font-[family-name:var(--font-geist-mono)]">
                    {product.sku}
                  </bdi>
                </p>
              ) : null}
              {product.shortDescription ? <Lead className="mt-5">{product.shortDescription}</Lead> : null}

              {/* Bulk production: MOQ when MSLAB has set one, otherwise "confirmed in your quote". */}
              <div className="border-fg mt-8 border-t-2 pt-4">
                {product.minOrderQuantity ? (
                  <p className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                    <span className="text-fg-muted text-sm">{dict.product.moq}</span>
                    <span className="text-fg font-semibold">{format(dict.product.moqValue, { count: product.minOrderQuantity })}</span>
                  </p>
                ) : (
                  <p className="text-fg text-sm font-medium">{dict.product.moqUnknown}</p>
                )}
              </div>

              <div id="product-actions" className="border-line mt-4 space-y-4 border-t pt-6">
                <ButtonLink href={quoteHref} size="lg" className="w-full sm:w-auto">
                  {dict.product.requestQuote}
                </ButtonLink>
                {/* Multi-product requests: collect several products, then send one quote (ADR-017). */}
                <AddToQuoteButton
                  product={{ productId: product.id, name: product.name, sku: product.sku, minOrderQuantity: product.minOrderQuantity }}
                  quoteHref={quoteFormHref(locale)}
                  labels={{ add: dict.quotePage.addToQuote, added: dict.quotePage.addedToQuote, view: dict.quotePage.viewQuote }}
                />
                <p className="text-fg-muted text-sm max-sm:hidden">{product.offerType === "standard" ? o.standardNote : dict.product.quoteHint}</p>
                {studioLink ? (
                  <div className="bg-accent-soft flex flex-wrap items-center justify-between gap-x-4 gap-y-2 rounded-[var(--radius-card)] px-4 py-3">
                    <p className="text-fg text-sm">{dict.cx.product.studioHint}</p>
                    <ArrowLink href={studioLink}>{dict.cx.product.studioCta}</ArrowLink>
                  </div>
                ) : null}
              </div>

              {specItems.length > 0 ? (
                <PhoneFold className="mt-8 sm:mt-10" title={dict.cx.product.specsTitle} headingClassName="type-display text-xl">
                  <dl className="border-fg mt-4 border-t-2">
                    {specItems.map((spec) => (
                      <div key={spec.label} className="border-line grid grid-cols-[minmax(0,2fr)_minmax(0,3fr)] gap-4 border-b py-3 text-sm">
                        <dt className="text-fg font-medium">{spec.label}</dt>
                        <dd className="text-fg-muted">{spec.hint}</dd>
                      </div>
                    ))}
                  </dl>
                  <p className="text-fg-muted mt-3 text-sm">{dict.cx.product.specsNote}</p>
                  {productionHref && product.offerType !== "standard" ? (
                    <ArrowLink href={`${productionHref}#demande`} className="mt-4">
                      {dict.cx.product.customLink}
                    </ArrowLink>
                  ) : null}
                </PhoneFold>
              ) : null}

              {product.specifications.length > 0 ? (
                <PhoneFold className="mt-8 max-sm:-mt-px sm:mt-10" title={dict.product.specifications} headingClassName="type-display text-xl">
                  <dl className="border-fg mt-4 border-t-2">
                    {product.specifications.map((spec) => (
                      <div key={spec.label} className="border-line grid grid-cols-[minmax(0,2fr)_minmax(0,3fr)] gap-4 border-b py-3 text-sm">
                        <dt className="text-fg-muted">{spec.label}</dt>
                        <dd className="text-fg font-medium">{spec.value}</dd>
                      </div>
                    ))}
                  </dl>
                </PhoneFold>
              ) : null}
            </div>
          </div>

          {product.description ? (
            <>
              {/* Phones: the long description folds behind one row; from sm it shows in full. */}
              <PhoneFold className="mt-8 sm:hidden" title={dict.product.description}>
                <RichText text={product.description} />
              </PhoneFold>
              <div className="border-fg mt-16 grid gap-6 border-t-2 pt-10 max-sm:hidden lg:grid-cols-12">
                <h2 className="type-display text-fg text-2xl lg:col-span-4">{dict.product.description}</h2>
                <RichText text={product.description} className="lg:col-span-8" />
              </div>
            </>
          ) : null}
        </Container>
      </Section>

      <ProductActionBar targetId="product-actions" productName={product.name} href={quoteHref} label={dict.common.requestQuote} />

      {related.length > 0 ? (
        <Section aria-labelledby="related-heading">
          <Container>
            <Heading as="h2" size="xl" id="related-heading" className="type-display">
              {dict.product.related}
            </Heading>
            <ul className="mt-8 grid grid-cols-2 gap-3 sm:gap-5 lg:grid-cols-4">
              {related.map((item) => (
                <li key={item.id}>
                  <ProductCard
                    product={item}
                    href={localizedPath(locale, { route: "product", slug: item.slug })}
                    labels={productCardLabels(dict)}
                  />
                </li>
              ))}
            </ul>
          </Container>
        </Section>
      ) : null}

    </>
  );
}
