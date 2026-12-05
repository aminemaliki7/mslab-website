import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { CartView } from "@/components/creators/shop/cart-view";
import { ShopFrame } from "@/components/creators/shop/shop-frame";
import { Container, Section } from "@/components/ui/layout";
import { CREATORS_ENABLED } from "@/config/features";
import { getDictionary, getLocale } from "@/i18n/dictionaries";
import { buildPageMetadata } from "@/lib/seo";

export async function generateMetadata(): Promise<Metadata> {
  if (!CREATORS_ENABLED) return { robots: { index: false, follow: false } };
  const locale = await getLocale();
  const dict = await getDictionary(locale);
  return buildPageMetadata({
    locale,
    route: { route: "cart" },
    title: dict.creatorShop.meta.cartTitle,
    description: dict.creatorShop.cart.lead,
    index: false,
  });
}

/** Browser cart; every line is priced by the server (shop_cart_quote). */
export default async function CartPage() {
  if (!CREATORS_ENABLED) notFound();
  const locale = await getLocale();
  const dict = await getDictionary(locale);
  const t = dict.creatorShop;

  return (
    <ShopFrame locale={locale} t={t}>
      <Section className="pt-8 sm:pt-10 lg:pt-12">
        <Container>
          <h1 className="type-serif text-ink-900 text-[clamp(2.25rem,4.5vw,3.25rem)]">{t.cart.title}</h1>
          <p className="text-fg-muted mt-2 mb-8 text-sm">{t.cart.lead}</p>
          <CartView locale={locale} t={t} />
        </Container>
      </Section>
    </ShopFrame>
  );
}
