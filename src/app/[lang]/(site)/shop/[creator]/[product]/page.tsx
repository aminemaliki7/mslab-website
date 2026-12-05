import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { JsonLd } from "@/components/content/json-ld";
import { AddToCart } from "@/components/creators/shop/add-to-cart";
import { CreatorInitial } from "@/components/creators/shop/creator-initial";
import { ShopProductVisual } from "@/components/creators/shop/product-visual";
import { SHOP_DEMO, ShopFrame } from "@/components/creators/shop/shop-frame";
import { Breadcrumbs } from "@/components/ui/breadcrumbs";
import { Container, Heading, Section } from "@/components/ui/layout";
import { CREATORS_ENABLED } from "@/config/features";
import { getShopProduct, listShopSlugs } from "@/features/creators/shop";
import { localizedValue } from "@/features/creators/shop-schema";
import { getDictionary, getLocale } from "@/i18n/dictionaries";
import { format } from "@/i18n/format";
import { localizedPath } from "@/i18n/routes";
import { siteUrl } from "@/lib/env";
import { buildPageMetadata } from "@/lib/seo";

type Params = { params: Promise<{ lang: string; creator: string; product: string }> };
const NONE = "__none__";

export async function generateStaticParams() {
  if (!CREATORS_ENABLED) return [{ creator: NONE, product: NONE }];
  const { products } = await listShopSlugs();
  return products.length > 0 ? products : [{ creator: NONE, product: NONE }];
}

async function load(params: Params["params"]) {
  if (!CREATORS_ENABLED) notFound();
  const { creator, product: slug } = await params;
  if (creator === NONE || slug === NONE) notFound();
  const locale = await getLocale();
  const product = await getShopProduct(decodeURIComponent(creator), decodeURIComponent(slug));
  if (!product) notFound();
  return { locale, product };
}

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { locale, product } = await load(params);
  const dict = await getDictionary(locale);
  const title = localizedValue(product.title, locale);
  return buildPageMetadata({
    locale,
    route: { route: "creator-product", creator: product.creator.slug, product: product.slug },
    title: `${title} — ${product.creator.name}`,
    description: format(dict.creatorShop.meta.productDescription, { title, creator: product.creator.name }),
  });
}

/** A creator product: picture, price for the chosen size (set by MSLAB), add to cart, the creator. */
export default async function CreatorProductPage({ params }: Params) {
  const { locale, product } = await load(params);
  const dict = await getDictionary(locale);
  const t = dict.creatorShop;
  const p = t.product;
  const title = localizedValue(product.title, locale);
  const description = localizedValue(product.description, locale);
  const creatorHref = localizedPath(locale, { route: "creator", slug: product.creator.slug });
  const url = `${siteUrl}${localizedPath(locale, { route: "creator-product", creator: product.creator.slug, product: product.slug })}`;
  const prices = product.variants.flatMap((v) => (v.price !== null ? [v.price] : []));

  return (
    <ShopFrame locale={locale} t={t}>
      {/* Offers only with a real published price — never in the local demo (fictional prices). */}
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "Product",
          name: title,
          ...(description ? { description } : {}),
          brand: { "@type": "Brand", name: product.creator.name },
          url,
          ...(!SHOP_DEMO && prices.length > 0
            ? {
                offers: {
                  "@type": "AggregateOffer",
                  priceCurrency: "MAD",
                  lowPrice: Math.min(...prices),
                  highPrice: Math.max(...prices),
                  offerCount: prices.length,
                },
              }
            : {}),
        }}
      />

      <Section className="pt-4 pb-14 sm:pt-8 sm:pb-16 lg:pt-10">
        <Container>
          <Breadcrumbs
            label={dict.sections.breadcrumb}
            items={[
              { label: t.nav.shop, href: localizedPath(locale, { route: "shop" }) },
              { label: product.creator.name, href: creatorHref },
              { label: title },
            ]}
          />

          <div className="mt-4 grid gap-8 sm:mt-8 lg:grid-cols-2 lg:gap-14">
            <div>
              <div className="bg-paper-100 overflow-hidden rounded-[var(--radius-card)]">
                <ShopProductVisual
                  productKey={product.productKey}
                  mockups={product.mockups}
                  preview={product.preview}
                  label={title}
                  sizes="(min-width: 1024px) 50vw, 100vw"
                  priority
                />
              </div>
              {product.mockups.length === 0 ? <p className="text-fg-muted mt-2 text-xs">{p.previewNote}</p> : null}
            </div>

            <div>
              <Heading as="h1" size="xl">
                {title}
              </Heading>
              <p className="text-fg-muted mt-2">
                <Link href={creatorHref} className="inline-flex min-h-11 items-center underline-offset-4 hover:underline">
                  {format(p.by, { name: product.creator.name })}
                </Link>
              </p>
              {description ? <p className="text-fg mt-4 leading-relaxed whitespace-pre-line">{description}</p> : null}

              <div className="mt-8">
                <AddToCart variants={product.variants} locale={locale} cartHref={localizedPath(locale, { route: "cart" })} t={t} />
              </div>

              <dl className="border-line mt-10 space-y-5 border-t pt-6 text-sm">
                <div>
                  <dt className="text-fg font-semibold">{p.madeTitle}</dt>
                  <dd className="text-fg-muted mt-1 leading-relaxed">{p.madeBody}</dd>
                </div>
                <div>
                  <dt className="text-fg font-semibold">{p.deliveryTitle}</dt>
                  <dd className="text-fg-muted mt-1 leading-relaxed">{p.deliveryBody}</dd>
                </div>
              </dl>
            </div>
          </div>
        </Container>
      </Section>

      <Section tone="surface" className="py-10 sm:py-12 lg:py-14">
        <Container>
          <h2 className="text-fg text-lg font-semibold">{p.creatorTitle}</h2>
          <div className="mt-4 flex flex-wrap items-start gap-4">
            <CreatorInitial name={product.creator.name} />
            <div className="min-w-0 flex-1">
              <p className="text-fg font-semibold">{product.creator.name}</p>
              {product.creator.bio ? <p className="text-fg-muted mt-1 max-w-2xl text-sm leading-relaxed">{product.creator.bio}</p> : null}
              <Link href={creatorHref} className="text-accent mt-2 inline-flex min-h-11 items-center text-sm font-semibold underline-offset-4 hover:underline">
                {format(p.creatorLink, { name: product.creator.name })}
              </Link>
            </div>
          </div>
        </Container>
      </Section>
    </ShopFrame>
  );
}
