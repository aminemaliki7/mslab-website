import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { JsonLd } from "@/components/content/json-ld";
import { SectionHead, TextLink } from "@/components/creators/shop/edition";
import { ShopFrame } from "@/components/creators/shop/shop-frame";
import { ShopProductCardView } from "@/components/creators/shop/shop-product-card";
import { SHOP_GRID_CLASS } from "@/components/creators/shop/shop-grid-class";
import { Breadcrumbs } from "@/components/ui/breadcrumbs";
import { Container, Section } from "@/components/ui/layout";
import { CREATORS_ENABLED } from "@/config/features";
import { getShopDesign, listShopSlugs } from "@/features/creators/shop";
import { localizedValue } from "@/features/creators/shop-schema";
import { getDictionary, getLocale } from "@/i18n/dictionaries";
import { format } from "@/i18n/format";
import { localizedPath } from "@/i18n/routes";
import { siteUrl } from "@/lib/env";
import { buildPageMetadata } from "@/lib/seo";
import { catalogImageUrl } from "@/lib/supabase/storage";

type Params = { params: Promise<{ lang: string; creator: string; design: string }> };
const NONE = "__none__";

export async function generateStaticParams() {
  if (!CREATORS_ENABLED) return [{ creator: NONE, design: NONE }];
  const { designs } = await listShopSlugs();
  return designs.length > 0 ? designs : [{ creator: NONE, design: NONE }];
}

async function load(params: Params["params"]) {
  if (!CREATORS_ENABLED) notFound();
  const { creator, design: slug } = await params;
  if (creator === NONE || slug === NONE) notFound();
  const locale = await getLocale();
  const design = await getShopDesign(decodeURIComponent(creator), decodeURIComponent(slug));
  if (!design) notFound();
  return { locale, design };
}

/** First front photo of the design's products (share image). */
function shareImage(design: NonNullable<Awaited<ReturnType<typeof getShopDesign>>>) {
  for (const product of design.products) {
    const mockup = product.mockups.find((m) => (m.view ?? "front") === "front") ?? product.mockups[0];
    if (mockup) return { url: catalogImageUrl(mockup.path), width: mockup.width, height: mockup.height };
  }
  return null;
}

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { locale, design } = await load(params);
  const dict = await getDictionary(locale);
  const image = shareImage(design);
  return buildPageMetadata({
    locale,
    route: { route: "creator-design", creator: design.creator.slug, design: design.slug },
    title: `${design.title} — ${design.creator.name}`,
    description: design.description ?? format(dict.creatorShop.meta.designDescription, { title: design.title, creator: design.creator.name }),
    image: image ? { ...image, alt: design.title } : undefined,
  });
}

/** A design's public page (its share link opens here): every product MSLAB made from it. */
export default async function CreatorDesignPage({ params }: Params) {
  const { locale, design } = await load(params);
  const dict = await getDictionary(locale);
  const t = dict.creatorShop;
  const creatorHref = localizedPath(locale, { route: "creator", slug: design.creator.slug });
  const url = `${siteUrl}${localizedPath(locale, { route: "creator-design", creator: design.creator.slug, design: design.slug })}`;

  return (
    <ShopFrame>
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "CollectionPage",
          name: design.title,
          url,
          inLanguage: locale,
          ...(design.description ? { description: design.description } : {}),
          author: { "@type": "Person", name: design.creator.name, url: `${siteUrl}${creatorHref}` },
          hasPart: design.products.map((product) => ({
            "@type": "Product",
            name: localizedValue(product.title, locale),
            url: `${siteUrl}${localizedPath(locale, { route: "creator-product", creator: product.creator.slug, product: product.slug })}`,
          })),
        }}
      />
      <Section className="pb-8 sm:pb-10">
        <Container>
          <Breadcrumbs
            items={[
              { label: t.nav.home, href: localizedPath(locale, { route: "creators" }) },
              { label: design.creator.name, href: creatorHref },
              { label: design.title },
            ]}
            label={dict.sections.breadcrumb}
          />
          <div className="mt-6 grid gap-6 lg:grid-cols-12 lg:gap-8">
            <div className="lg:col-span-7">
              <p className="text-ink-900/60 text-xs tracking-[0.08em] uppercase">{t.design.eyebrow}</p>
              <h1 className="type-serif text-ink-900 text-[clamp(2.25rem,4.5vw,3.25rem)]" dir="auto">
                {design.title}
              </h1>
              <TextLink href={creatorHref} className="mt-1">
                {format(t.design.by, { name: design.creator.name })}
              </TextLink>
            </div>
            {design.description ? (
              <div className="lg:col-span-4 lg:col-start-9 lg:self-end">
                <p className="text-ink-900/80 leading-relaxed whitespace-pre-line" dir="auto">
                  {design.description}
                </p>
              </div>
            ) : null}
          </div>
        </Container>
      </Section>

      <Section className="pt-0 sm:pt-0 lg:pt-0">
        <Container>
          <SectionHead id="design-products" title={t.design.productsTitle} />
          <ul className={`mt-8 ${SHOP_GRID_CLASS}`}>
            {design.products.map((product, index) => (
              <li key={product.id}>
                <ShopProductCardView product={product} locale={locale} t={t} showCreator={false} priority={index < 2} />
              </li>
            ))}
          </ul>
        </Container>
      </Section>
    </ShopFrame>
  );
}
