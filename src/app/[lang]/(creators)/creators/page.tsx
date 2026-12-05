import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CreatorsHero } from "@/components/creators/shop/creators-hero";
import { SectionHead, TextLink } from "@/components/creators/shop/edition";
import { ShopProductVisual } from "@/components/creators/shop/product-visual";
import { ShopFrame } from "@/components/creators/shop/shop-frame";
import { CollectionLd } from "@/components/creators/shop/seo";
import { SHOP_GRID_CLASS, ShopProductCardView } from "@/components/creators/shop/shop-product-card";
import { ArrowIcon } from "@/components/ui/icons";
import { Container } from "@/components/ui/layout";
import { CREATORS_ENABLED } from "@/config/features";
import { CREATOR_PHOTO_QUALITY, CREATOR_PHOTOS } from "@/config/creator-photos";
import { listShopCreators, listShopProducts } from "@/features/creators/shop";
import type { ShopProductCard } from "@/features/creators/shop-schema";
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

/**
 * MSLAB Creators home ("Édition", DESIGN_SYSTEM §13): the colour-tile hero, the newest
 * products (one large, two small), then the index of creators, each with their own pieces.
 * Before the first product is published: a photo of printed tees, one sentence, the apply link.
 */
export default async function CreatorsPage() {
  if (!CREATORS_ENABLED) notFound();
  const locale = await getLocale();
  const [dict, creators, products] = await Promise.all([getDictionary(locale), listShopCreators(), listShopProducts(48)]);
  const t = dict.creatorShop;
  const h = t.home;
  const shopHref = localizedPath(locale, { route: "shop" });
  const applyHref = localizedPath(locale, { route: "creator-apply" });

  const featured = products.slice(0, 3);
  const byCreator = new Map<string, ShopProductCard[]>();
  for (const product of products) byCreator.set(product.creator.slug, [...(byCreator.get(product.creator.slug) ?? []), product]);

  return (
    <ShopFrame t={t}>
      <CollectionLd name={t.meta.creatorsTitle} description={t.meta.creatorsDescription} path={localizedPath(locale, { route: "creators" })} locale={locale} products={featured} />

      <CreatorsHero
        title={h.title}
        lead={h.intro}
        primary={{ href: shopHref, label: h.shopLink }}
        secondary={{ href: applyHref, label: h.applyLink }}
      />
      <div aria-hidden="true" className="h-12 lg:h-16" />

      {featured.length > 0 ? (
        <section aria-labelledby="creators-new" className="pb-16 lg:pb-24">
          <Container>
            {featured.length === 3 ? (
              <div className="border-ink-900/15 grid gap-x-5 gap-y-8 border-t pt-5 md:grid-cols-12 md:grid-rows-[auto_1fr]">
                <div className="md:col-span-5 md:col-start-8 md:row-start-1">
                  <h2 id="creators-new" className="type-serif text-ink-900 text-[clamp(1.75rem,3.2vw,2.5rem)]">
                    {h.newTitle}
                  </h2>
                  <TextLink href={shopHref}>{h.shopLink}</TextLink>
                </div>
                <ShopProductCardView
                  product={featured[0]}
                  locale={locale}
                  t={t}
                  sizes="(min-width: 768px) 55vw, 100vw"
                  priority
                  className="md:col-span-7 md:col-start-1 md:row-span-2 md:row-start-1"
                />
                <ul className="grid grid-cols-2 gap-x-3 gap-y-10 sm:gap-x-5 md:col-span-5 md:col-start-8 md:row-start-2 md:self-end">
                  {featured.slice(1).map((product) => (
                    <li key={product.id}>
                      <ShopProductCardView product={product} locale={locale} t={t} sizes="(min-width: 768px) 20vw, 50vw" />
                    </li>
                  ))}
                </ul>
              </div>
            ) : (
              <>
                <SectionHead id="creators-new" title={h.newTitle} action={<TextLink href={shopHref}>{h.shopLink}</TextLink>} />
                <ul className={`mt-8 ${SHOP_GRID_CLASS}`}>
                  {featured.map((product) => (
                    <li key={product.id}>
                      <ShopProductCardView product={product} locale={locale} t={t} />
                    </li>
                  ))}
                </ul>
              </>
            )}
          </Container>
        </section>
      ) : null}

      {creators.length > 0 ? (
        <section aria-labelledby="creators-list" className="pb-16 lg:pb-24">
          <Container>
            <SectionHead id="creators-list" title={h.creatorsTitle} lead={h.creatorsLead} />
            <ul className="border-ink-900/15 mt-8 border-b">
              {creators.map((creator) => {
                const pieces = (byCreator.get(creator.slug) ?? []).slice(0, 4);
                return (
                  <li key={creator.slug} className="border-ink-900/15 border-t">
                    <Link
                      href={localizedPath(locale, { route: "creator", slug: creator.slug })}
                      aria-label={format(h.viewCreator, { name: creator.name })}
                      className="group grid items-center gap-x-8 gap-y-4 py-6 md:grid-cols-12"
                    >
                      <span className="md:col-span-5">
                        <span className="type-serif text-ink-900 block text-[1.75rem] underline-offset-[6px] group-hover:underline">{creator.name}</span>
                        {creator.bio ? <span className="text-ink-900/70 mt-1 line-clamp-2 block text-sm leading-relaxed">{creator.bio}</span> : null}
                        <span className="text-ink-900/60 mt-2 block text-[13px]">{format(t.landing.productCount, { count: creator.productCount })}</span>
                      </span>
                      <span className="flex items-center gap-2 md:col-span-7 md:justify-end">
                        {pieces.map((product) => (
                          <ShopProductVisual
                            key={product.id}
                            productKey={product.productKey}
                            mockups={product.mockups}
                            preview={product.preview}
                            label=""
                            frame="portrait"
                            seed={product.slug}
                            sizes="96px"
                            className="w-[22%] max-w-24 shrink-0"
                          />
                        ))}
                        <ArrowIcon aria-hidden="true" width={18} height={18} className="text-ink-900/60 group-hover:text-ink-900 ms-auto shrink-0 rtl:-scale-x-100 md:ms-4" />
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </Container>
        </section>
      ) : null}

      {products.length === 0 ? (
        <section aria-labelledby="creators-empty" className="pb-16 lg:pb-24">
          <Container className="border-ink-900/15 grid items-end gap-8 border-t pt-8 md:grid-cols-12">
            <div className="md:col-span-5">
              <Image src={CREATOR_PHOTOS.foldedApparel} alt={h.photoAlt} sizes="(min-width: 768px) 40vw, 100vw" quality={CREATOR_PHOTO_QUALITY} className="aspect-[4/5] w-full object-cover" />
            </div>
            <div className="md:col-span-6 md:col-start-7 md:pb-4">
              <h2 id="creators-empty" className="type-serif text-ink-900 text-[clamp(1.75rem,3.2vw,2.5rem)] text-balance">
                {h.emptyTitle}
              </h2>
              <p className="text-ink-900/75 mt-3 max-w-md leading-relaxed">{h.emptyBody}</p>
              <TextLink href={applyHref} strong className="mt-4">
                {h.emptyCta}
              </TextLink>
            </div>
          </Container>
        </section>
      ) : null}
    </ShopFrame>
  );
}
