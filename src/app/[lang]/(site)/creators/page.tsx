import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CreatorInitial } from "@/components/creators/shop/creator-initial";
import { ShopFrame } from "@/components/creators/shop/shop-frame";
import { ShopProductCardView } from "@/components/creators/shop/shop-product-card";
import { PageHeader } from "@/components/layout/page-header";
import { ButtonLink } from "@/components/ui/button";
import { Container, Heading, Section } from "@/components/ui/layout";
import { CREATORS_ENABLED } from "@/config/features";
import { listShopCreators, listShopProducts } from "@/features/creators/shop";
import { getDictionary, getLocale } from "@/i18n/dictionaries";
import { format } from "@/i18n/format";
import { localizedPath } from "@/i18n/routes";
import { buildPageMetadata } from "@/lib/seo";

export async function generateMetadata(): Promise<Metadata> {
  if (!CREATORS_ENABLED) return { robots: { index: false, follow: false } };
  const locale = await getLocale();
  const dict = await getDictionary(locale);
  return buildPageMetadata({
    locale,
    route: { route: "creators" },
    title: dict.creatorShop.meta.creatorsTitle,
    description: dict.creatorShop.meta.creatorsDescription,
  });
}

/** MSLAB Creators home (docs/CREATOR_SHOP_PROPOSAL.md §3): the creators, the newest products, the call to apply. */
export default async function CreatorsPage() {
  if (!CREATORS_ENABLED) notFound();
  const locale = await getLocale();
  const [dict, creators, products] = await Promise.all([getDictionary(locale), listShopCreators(), listShopProducts(8)]);
  const t = dict.creatorShop;
  const l = t.landing;

  return (
    <ShopFrame locale={locale} t={t}>
      <PageHeader eyebrow={l.eyebrow} title={l.title} lead={l.lead} />

      <Section className="pt-0 sm:pt-0">
        <Container>
          <Heading as="h2" size="md">
            {l.creatorsTitle}
          </Heading>
          {creators.length === 0 ? (
            <p className="text-fg-muted mt-4">{l.empty}</p>
          ) : (
            <ul className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {creators.map((creator) => (
                <li key={creator.slug}>
                  <Link
                    href={localizedPath(locale, { route: "creator", slug: creator.slug })}
                    className="group border-line hover:border-fg flex h-full items-start gap-4 rounded-[var(--radius-card)] border p-5 transition-colors"
                  >
                    <CreatorInitial name={creator.name} />
                    <span className="flex min-w-0 flex-col gap-1">
                      <span className="text-fg font-semibold underline-offset-4 group-hover:underline">{creator.name}</span>
                      {creator.bio ? <span className="text-fg-muted line-clamp-2 text-sm">{creator.bio}</span> : null}
                      <span className="text-fg-muted text-xs">{format(l.productCount, { count: creator.productCount })}</span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Container>
      </Section>

      {products.length > 0 ? (
        <Section tone="surface">
          <Container>
            <div className="flex flex-wrap items-end justify-between gap-4">
              <Heading as="h2" size="md">
                {l.productsTitle}
              </Heading>
              <Link href={localizedPath(locale, { route: "shop" })} className="text-accent inline-flex min-h-11 items-center font-semibold underline-offset-4 hover:underline">
                {l.seeAll}
              </Link>
            </div>
            <ul className="mt-6 grid grid-cols-2 gap-x-4 gap-y-8 lg:grid-cols-4">
              {products.map((product) => (
                <li key={product.id}>
                  <ShopProductCardView product={product} locale={locale} t={t} />
                </li>
              ))}
            </ul>
          </Container>
        </Section>
      ) : null}

      <Section>
        <Container className="max-w-3xl text-center">
          <Heading as="h2" size="md">
            {l.applyTitle}
          </Heading>
          <p className="text-fg-muted mt-3">{l.applyBody}</p>
          <ButtonLink href={localizedPath(locale, { route: "creator-apply" })} size="lg" className="mt-6">
            {l.applyCta}
          </ButtonLink>
        </Container>
      </Section>
    </ShopFrame>
  );
}
