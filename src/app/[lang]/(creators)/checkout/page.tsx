import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { CheckoutForm } from "@/components/creators/shop/checkout-form";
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
    route: { route: "checkout" },
    title: dict.creatorShop.meta.checkoutTitle,
    description: dict.creatorShop.checkout.lead,
    index: false,
  });
}

/** Guest checkout (D12). Until Phase 4 (D7) the server validates and answers "orders not open yet". */
export default async function CheckoutPage() {
  if (!CREATORS_ENABLED) notFound();
  const locale = await getLocale();
  const dict = await getDictionary(locale);
  const t = dict.creatorShop;

  return (
    <ShopFrame locale={locale} t={t}>
      <Section className="pt-8 sm:pt-10 lg:pt-12">
        <Container>
          <h1 className="type-serif text-ink-900 text-[clamp(2.25rem,4.5vw,3.25rem)]">{t.checkout.title}</h1>
          <p className="text-fg-muted mt-2 mb-8 text-sm">{t.checkout.lead}</p>
          <CheckoutForm locale={locale} t={t} forms={dict.forms} />
        </Container>
      </Section>
    </ShopFrame>
  );
}
