import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { CreatorInitial } from "@/components/creators/shop/creator-initial";
import { ShopFrame } from "@/components/creators/shop/shop-frame";
import { ShopProductCardView } from "@/components/creators/shop/shop-product-card";
import { Breadcrumbs } from "@/components/ui/breadcrumbs";
import { Container, Heading, Section } from "@/components/ui/layout";
import { CREATORS_ENABLED } from "@/config/features";
import { getShopCreator, listShopSlugs } from "@/features/creators/shop";
import { getDictionary, getLocale } from "@/i18n/dictionaries";
import { format } from "@/i18n/format";
import { localizedPath } from "@/i18n/routes";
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
      <Section className="pb-8 sm:pb-10">
        <Container>
          <Breadcrumbs
            items={[
              { label: t.nav.home, href: localizedPath(locale, { route: "creators" }) },
              { label: creator.name },
            ]}
            label={dict.sections.breadcrumb}
          />
          <div className="mt-6 flex flex-wrap items-start gap-5">
            <CreatorInitial name={creator.name} large />
            <div className="min-w-0 flex-1">
              <p className="text-accent text-sm font-semibold">{t.creator.eyebrow}</p>
              <Heading as="h1" size="xl" className="mt-1">
                {creator.name}
              </Heading>
              {creator.bio ? <p className="text-fg-muted mt-3 max-w-2xl leading-relaxed">{creator.bio}</p> : null}
              {links.length > 0 ? (
                <div className="mt-4">
                  <h2 className="sr-only">{format(t.creator.linksTitle, { name: creator.name })}</h2>
                  <ul className="flex flex-wrap gap-2">
                    {links.map((link) => (
                      <li key={link.url}>
                        <a
                          href={link.url}
                          rel="noopener noreferrer nofollow ugc"
                          target="_blank"
                          className="border-line text-fg hover:border-fg inline-flex min-h-11 items-center rounded-full border px-4 text-sm capitalize"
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

      <Section tone="surface">
        <Container>
          <Heading as="h2" size="md">
            {t.creator.productsTitle}
          </Heading>
          {creator.products.length === 0 ? (
            <p className="text-fg-muted mt-4">{t.creator.empty}</p>
          ) : (
            <ul className="mt-6 grid grid-cols-2 gap-x-4 gap-y-8 lg:grid-cols-4">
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
