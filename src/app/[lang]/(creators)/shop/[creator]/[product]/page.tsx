import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { JsonLd } from "@/components/content/json-ld";
import { AddToCart } from "@/components/creators/shop/add-to-cart";
import { ShopProductVisual } from "@/components/creators/shop/product-visual";
import { TextLink } from "@/components/creators/shop/edition";
import { ShopFrame } from "@/components/creators/shop/shop-frame";
import { Breadcrumbs } from "@/components/ui/breadcrumbs";
import { Container, Section } from "@/components/ui/layout";
import { CREATORS_ENABLED } from "@/config/features";
import { getShopProduct, listShopSlugs } from "@/features/creators/shop";
import { localizedValue } from "@/features/creators/shop-schema";
import { getDictionary, getLocale } from "@/i18n/dictionaries";
import { format } from "@/i18n/format";
import { localizedPath } from "@/i18n/routes";
import { siteUrl } from "@/lib/env";
import { catalogImageUrl } from "@/lib/supabase/storage";
import { buildPageMetadata } from "@/lib/seo";

type Params = { params: Promise<{ lang: string; creator: string; product: string }> };

/** Public URL of the approved front mockup (share image and Product.image); none for a live text preview. */
function mainImage(mockups: { view?: string; path: string; width?: number; height?: number }[]) {
  const mockup = mockups.find((m) => (m.view ?? "front") === "front") ?? mockups[0];
  return mockup ? { url: catalogImageUrl(mockup.path), width: mockup.width, height: mockup.height } : null;
}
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
    image: (() => {
      const image = mainImage(product.mockups);
      return image ? { ...image, alt: title } : undefined;
    })(),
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
  const image = mainImage(product.mockups);
  // The design alone (a public preview MSLAB adds when publishing; never the print file).
  const designAlone = product.mockups.find((m) => m.view === "design");

  return (
    <ShopFrame locale={locale} t={t}>
      {/* Offers only with a real published price. */}
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "Product",
          name: title,
          ...(description ? { description } : {}),
          brand: { "@type": "Brand", name: product.creator.name },
          url,
          ...(image ? { image: image.url } : {}),
          ...(prices.length > 0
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

          {/* Phones: picture → title, price and sizes → the design-alone tile (it would otherwise push
              the purchase block off the first screen). From lg: picture column | text column. */}
          <div className="mt-4 grid gap-8 sm:mt-8 lg:grid-cols-2 lg:gap-14">
            <div className="max-lg:contents">
              <div className="order-1 lg:order-none">
              <ShopProductVisual
                productKey={product.productKey}
                mockups={product.mockups}
                preview={product.preview}
                label={title}
                seed={product.slug}
                frame="portrait"
                sizes="(min-width: 1024px) 50vw, 100vw"
                priority
              />
              {/* No approved mockup yet: the main picture is an illustrative photo of the product type
                  (config/creator-photos.ts); the creator's own design is drawn below it when it has
                  text layers to draw (image-only designs wait for their mockup). */}
              {product.mockups.length === 0 ? <p className="text-ink-900/60 mt-2 text-xs">{p.photoNote}</p> : null}
              </div>
              {product.mockups.length === 0 && product.preview.length > 0 ? (
                <figure className="order-3 grid lg:order-none lg:mt-4 grid-cols-[7rem_1fr] items-center gap-4 sm:grid-cols-[9rem_1fr]">
                  <ShopProductVisual
                    productKey={product.productKey}
                    mockups={product.mockups}
                    preview={product.preview}
                    label=""
                    source="preview"
                    frame="portrait"
                    sizes="144px"
                  />
                  <figcaption className="text-ink-900/70 text-sm">{p.previewNote}</figcaption>
                </figure>
              ) : null}
              {designAlone ? (
                <figure className="order-3 grid lg:order-none lg:mt-4 grid-cols-[9rem_1fr] items-center gap-4 sm:grid-cols-[12rem_1fr]">
                  <div className="border-ink-900/15 relative aspect-square overflow-hidden border bg-white">
                    <Image src={catalogImageUrl(designAlone.path)} alt={format(p.designAlt, { title })} fill sizes="192px" className="object-contain p-3" />
                  </div>
                  <figcaption>
                    <span className="text-ink-900 block text-sm">{p.designTitle}</span>
                    <span className="text-ink-900/70 mt-1 block text-sm">{p.designNote}</span>
                  </figcaption>
                </figure>
              ) : null}
            </div>

            <div className="order-2 lg:order-none">
              <h1 className="type-serif text-ink-900 text-[clamp(2.25rem,4.5vw,3.25rem)]">{title}</h1>
              <p className="text-ink-900/70 mt-1">
                <Link href={creatorHref} className="inline-flex min-h-11 items-center underline-offset-4 hover:underline">
                  {format(p.by, { name: product.creator.name })}
                </Link>
              </p>
              {description ? <p className="text-fg mt-4 leading-relaxed whitespace-pre-line">{description}</p> : null}

              <div className="mt-8">
                <AddToCart variants={product.variants} locale={locale} cartHref={localizedPath(locale, { route: "cart" })} t={t} />
              </div>

              <dl className="border-ink-900/15 mt-10 border-b text-sm">
                <div className="border-ink-900/15 border-t py-4">
                  <dt className="text-ink-900">{p.madeTitle}</dt>
                  <dd className="text-ink-900/70 mt-1 leading-relaxed">{p.madeBody}</dd>
                </div>
                <div className="border-ink-900/15 border-t py-4">
                  <dt className="text-ink-900">{p.deliveryTitle}</dt>
                  <dd className="text-ink-900/70 mt-1 leading-relaxed">{p.deliveryBody}</dd>
                </div>
              </dl>
            </div>
          </div>
        </Container>
      </Section>

      <section aria-labelledby="product-creator" className="pb-16 lg:pb-24">
        <Container className="border-ink-900/15 grid gap-4 border-t pt-5 lg:grid-cols-12 lg:gap-8">
          <h2 id="product-creator" className="text-ink-900/60 text-xs tracking-[0.08em] uppercase lg:col-span-4">
            {p.creatorTitle}
          </h2>
          <div className="lg:col-span-7 lg:col-start-6">
            <p className="type-serif text-ink-900 text-3xl">{product.creator.name}</p>
            {product.creator.bio ? <p className="text-ink-900/75 mt-2 max-w-2xl text-sm leading-relaxed">{product.creator.bio}</p> : null}
            <TextLink href={creatorHref} className="mt-1">
              {format(p.creatorLink, { name: product.creator.name })}
            </TextLink>
          </div>
        </Container>
      </section>
    </ShopFrame>
  );
}
