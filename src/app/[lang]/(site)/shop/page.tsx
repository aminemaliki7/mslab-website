import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ShopFrame } from "@/components/creators/shop/shop-frame";
import { ShopProductCardView } from "@/components/creators/shop/shop-product-card";
import { PageHeader } from "@/components/layout/page-header";
import { Container, Section } from "@/components/ui/layout";
import { CREATORS_ENABLED } from "@/config/features";
import { listShopProducts } from "@/features/creators/shop";
import { getDictionary, getLocale } from "@/i18n/dictionaries";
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

/** Every published creator product, newest first. */
export default async function ShopPage() {
  if (!CREATORS_ENABLED) notFound();
  const locale = await getLocale();
  const [dict, products] = await Promise.all([getDictionary(locale), listShopProducts(60)]);
  const t = dict.creatorShop;

  return (
    <ShopFrame locale={locale} t={t}>
      <PageHeader eyebrow={t.shopIndex.eyebrow} title={t.shopIndex.title} lead={t.shopIndex.lead} />
      <Section className="pt-0 sm:pt-0">
        <Container>
          {products.length === 0 ? (
            <p className="text-fg-muted">{t.shopIndex.empty}</p>
          ) : (
            <ul className="grid grid-cols-2 gap-x-4 gap-y-8 lg:grid-cols-4">
              {products.map((product) => (
                <li key={product.id}>
                  <ShopProductCardView product={product} locale={locale} t={t} />
                </li>
              ))}
            </ul>
          )}
        </Container>
      </Section>
    </ShopFrame>
  );
}
