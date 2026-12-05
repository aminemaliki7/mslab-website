import type { Metadata } from "next";
import Image from "next/image";
import { notFound } from "next/navigation";
import { TextLink } from "@/components/creators/shop/edition";
import { ShopBrowser } from "@/components/creators/shop/shop-browser";
import { ShopFrame } from "@/components/creators/shop/shop-frame";
import { SHOP_GRID_CLASS } from "@/components/creators/shop/shop-grid-class";
import { CollectionLd } from "@/components/creators/shop/seo";
import { ShopProductCardView } from "@/components/creators/shop/shop-product-card";
import { Breadcrumbs } from "@/components/ui/breadcrumbs";
import { Container } from "@/components/ui/layout";
import { CREATOR_PHOTO_QUALITY, CREATOR_PRODUCT_PHOTOS } from "@/config/creator-photos";
import { CREATORS_ENABLED } from "@/config/features";
import { listShopProducts } from "@/features/creators/shop";
import { isMockupKey } from "@/features/print-on-demand/mockup-keys";
import { getDictionary, getLocale } from "@/i18n/dictionaries";
import { localizedPath } from "@/i18n/routes";
import { buildPageMetadata } from "@/lib/seo";

export async function generateMetadata(): Promise<Metadata> {
  if (!CREATORS_ENABLED) return { robots: { index: false, follow: false } };
  const locale = await getLocale();
  const dict = await getDictionary(locale);
  return buildPageMetadata({
    locale,
    route: { route: "shop" },
    title: dict.creatorShop.meta.shopTitle,
    description: dict.creatorShop.meta.shopDescription,
  });
}

/**
 * Boutique ("Édition", DESIGN_SYSTEM §13): the title, a breadcrumb with the item count, sort and
 * filters, product-type tabs, then the grid — nothing else. Before the first product is
 * published, a photo of each product type MSLAB prints on, labelled with its name.
 */
export default async function ShopPage() {
  if (!CREATORS_ENABLED) notFound();
  const locale = await getLocale();
  const [dict, products] = await Promise.all([getDictionary(locale), listShopProducts(60)]);
  const t = dict.creatorShop;
  const s = t.shopIndex;
  const productNames = dict.printOnDemand.studio.products;
  const shopHref = localizedPath(locale, { route: "shop" });

  const kinds = [...new Set(products.map((p) => p.productKey))].map((key) => ({ key, label: isMockupKey(key) ? productNames[key] : key }));
  const creators = [...new Map(products.map((p) => [p.creator.slug, p.creator.name])).entries()].map(([key, label]) => ({ key, label }));
  const breadcrumb = (
    <Breadcrumbs
      label={dict.sections.breadcrumb}
      items={[
        { label: t.nav.label, href: localizedPath(locale, { route: "creators" }) },
        { label: s.title, href: shopHref },
      ]}
    />
  );

  return (
    <ShopFrame t={t}>
      <CollectionLd name={t.meta.shopTitle} description={t.meta.shopDescription} path={shopHref} locale={locale} products={products} />
      <Container className="pt-8 pb-16 sm:pt-12 lg:pb-24">
        <h1 className="type-serif text-ink-900 mb-4 text-[clamp(2.25rem,4.5vw,3.25rem)]">{s.title}</h1>

        {products.length > 0 ? (
          <ShopBrowser
            items={products.map((product) => ({
              id: product.id,
              kind: product.productKey,
              creator: product.creator.slug,
              price: product.priceFrom,
              card: <ShopProductCardView product={product} locale={locale} t={t} />,
            }))}
            kinds={kinds}
            creators={creators}
            breadcrumb={breadcrumb}
            labels={{
              itemsOne: s.itemsOne,
              itemsOther: s.itemsOther,
              categoriesLabel: s.categoriesLabel,
              sort: s.sort,
              sortNewest: s.sortNewest,
              sortPriceAsc: s.sortPriceAsc,
              sortPriceDesc: s.sortPriceDesc,
              filter: s.filter,
              filterTitle: s.filterTitle,
              typeLabel: s.typeLabel,
              creatorLabel: s.creatorLabel,
              allTypes: s.allTypes,
              allCreators: s.allCreators,
              showResults: s.showResults,
              reset: s.reset,
              close: s.close,
              noResults: s.noResults,
            }}
          />
        ) : (
          <>
            <div className="border-ink-900/15 text-ink-900/70 border-b text-[13px]">{breadcrumb}</div>
            <section aria-labelledby="shop-empty" className="pt-10">
              <h2 id="shop-empty" className="type-serif text-ink-900 text-[clamp(1.75rem,3.2vw,2.5rem)] text-balance">
                {s.emptyTitle}
              </h2>
              <p className="text-ink-900/75 mt-2">{s.emptyBody}</p>
              <ul className={`mt-8 ${SHOP_GRID_CLASS}`}>
                {CREATOR_PRODUCT_PHOTOS.map(({ key, photo }) => (
                  <li key={key}>
                    <Image src={photo} alt="" quality={CREATOR_PHOTO_QUALITY} sizes="(min-width: 1024px) 25vw, (min-width: 768px) 33vw, 50vw" className="aspect-[4/5] w-full object-cover" />
                    <p className="text-ink-900 mt-3 text-sm">{productNames[key]}</p>
                  </li>
                ))}
              </ul>
              <TextLink href={localizedPath(locale, { route: "creator-apply" })} strong className="mt-8">
                {s.emptyCta}
              </TextLink>
            </section>
          </>
        )}
      </Container>
    </ShopFrame>
  );
}
