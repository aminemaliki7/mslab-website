import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { JsonLd } from "@/components/content/json-ld";
import { ShopFrame } from "@/components/creators/shop/shop-frame";
import { ShopProductCardView } from "@/components/creators/shop/shop-product-card";
import { SectionHead } from "@/components/creators/shop/edition";
import { SHOP_GRID_CLASS } from "@/components/creators/shop/shop-grid-class";
import { Breadcrumbs } from "@/components/ui/breadcrumbs";
import { Container, Section } from "@/components/ui/layout";
import { CREATORS_ENABLED } from "@/config/features";
import { getShopCreator, listShopSlugs } from "@/features/creators/shop";
import { getDictionary, getLocale } from "@/i18n/dictionaries";
import { format } from "@/i18n/format";
import { localizedPath } from "@/i18n/routes";
import { siteUrl } from "@/lib/env";
import { buildPageMetadata } from "@/lib/seo";

type Params = { params: Promise<{ lang: string; creator: string }> };
const NO_CREATOR = "__none__";

export async function generateStaticParams() {
  if (!CREATORS_ENABLED) return [{ creator: NO_CREATOR }];
  const { creators } = await listShopSlugs();
  return creators.length > 0 ? creators.map((creator) => ({ creator })) : [{ creator: NO_CREATOR }];
}

async function load(params: Params["params"]) {
  if (!CREATORS_ENABLED) notFound();
  const { creator: slug } = await params;
  if (slug === NO_CREATOR) notFound();
  const locale = await getLocale();
  const creator = await getShopCreator(decodeURIComponent(slug));
  if (!creator) notFound();
  return { locale, creator };
}

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { locale, creator } = await load(params);
  const dict = await getDictionary(locale);
  return buildPageMetadata({
    locale,
    route: { route: "creator", slug: creator.slug },
    title: `${creator.name} — MSLAB Creators`,
    description: format(dict.creatorShop.meta.creatorDescription, { name: creator.name }),
  });
}

const SAFE_URL = /^https:\/\/[^\s]+$/i;

/** A creator's public store: bio, social links, published products. */
export default async function CreatorStorePage({ params }: Params) {
  const { locale, creator } = await load(params);
  const dict = await getDictionary(locale);
  const t = dict.creatorShop;
  const links = creator.socialLinks.filter((link) => SAFE_URL.test(link.url));

  return (
    <ShopFrame locale={locale} t={t}>
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "ProfilePage",
          url: `${siteUrl}${localizedPath(locale, { route: "creator", slug: creator.slug })}`,
          inLanguage: locale,
          mainEntity: {
            "@type": "Person",
            name: creator.name,
            ...(creator.bio ? { description: creator.bio } : {}),
            ...(links.length > 0 ? { sameAs: links.map((link) => link.url) } : {}),
          },
        }}
      />
      <Section className="pb-8 sm:pb-10">
        <Container>
          <Breadcrumbs
            items={[
              { label: t.nav.home, href: localizedPath(locale, { route: "creators" }) },
              { label: creator.name },
            ]}
            label={dict.sections.breadcrumb}
          />
          <div className="mt-6 grid gap-6 lg:grid-cols-12 lg:gap-8">
            <div className="lg:col-span-7">
              <p className="text-ink-900/60 text-xs tracking-[0.08em] uppercase">{t.creator.eyebrow}</p>
              <h1 className="type-serif text-ink-900 text-[clamp(2.25rem,4.5vw,3.25rem)]">{creator.name}</h1>
            </div>
            <div className="lg:col-span-4 lg:col-start-9 lg:self-end">
              {creator.bio ? <p className="text-ink-900/80 leading-relaxed">{creator.bio}</p> : null}
              {links.length > 0 ? (
                <div className="mt-4">
                  <h2 className="sr-only">{format(t.creator.linksTitle, { name: creator.name })}</h2>
                  <ul className="flex flex-wrap gap-x-5">
                    {links.map((link) => (
                      <li key={link.url}>
                        <a
                          href={link.url}
                          rel="noopener noreferrer nofollow ugc"
                          target="_blank"
                          className="text-ink-900 inline-flex min-h-11 items-center text-sm capitalize underline decoration-1 underline-offset-[6px]"
                        >
                          {link.network}
                        </a>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}
            </div>
          </div>
        </Container>
      </Section>

      <Section className="pt-0 sm:pt-0 lg:pt-0">
        <Container>
          <SectionHead id="creator-products" title={t.creator.productsTitle} />
          {creator.products.length === 0 ? (
            <p className="text-ink-900/75 mt-4">{t.creator.empty}</p>
          ) : (
            <ul className={`mt-8 ${SHOP_GRID_CLASS}`}>
              {creator.products.map((product) => (
                <li key={product.id}>
                  <ShopProductCardView product={product} locale={locale} t={t} showCreator={false} />
                </li>
              ))}
            </ul>
          )}
        </Container>
      </Section>
    </ShopFrame>
  );
}
