import { JsonLd } from "@/components/content/json-ld";
import { Container } from "@/components/ui/layout";
import { localizedValue, type ShopProductCard } from "@/features/creators/shop-schema";
import type { Locale } from "@/i18n/config";
import { localizedPath } from "@/i18n/routes";
import { siteUrl } from "@/lib/env";

/**
 * Structured data for the MSLAB Creators pages (schema.org). Only what the page shows: names and
 * URLs of the listed products, the visible FAQ. No price here (prices live on product pages).
 */
export function CollectionLd({
  name,
  description,
  path,
  locale,
  products,
}: {
  name: string;
  description: string;
  path: string;
  locale: Locale;
  products: ShopProductCard[];
}) {
  return (
    <JsonLd
      data={{
        "@context": "https://schema.org",
        "@type": "CollectionPage",
        name,
        description,
        url: `${siteUrl}${path}`,
        inLanguage: locale,
        isPartOf: { "@type": "WebSite", name: "MSLAB", url: siteUrl },
        ...(products.length > 0
          ? {
              mainEntity: {
                "@type": "ItemList",
                numberOfItems: products.length,
                itemListElement: products.map((product, index) => ({
                  "@type": "ListItem",
                  position: index + 1,
                  name: localizedValue(product.title, locale),
                  url: `${siteUrl}${localizedPath(locale, { route: "creator-product", creator: product.creator.slug, product: product.slug })}`,
                })),
              },
            }
          : {}),
      }}
    />
  );
}

/** Visible questions and answers (native disclosure, keyboard-ready) with the matching FAQPage data. */
export function FaqSection({ id, title, items }: { id: string; title: string; items: { q: string; a: string }[] }) {
  return (
    <section aria-labelledby={id} className="pb-16 lg:pb-24">
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "FAQPage",
          mainEntity: items.map((item) => ({
            "@type": "Question",
            name: item.q,
            acceptedAnswer: { "@type": "Answer", text: item.a },
          })),
        }}
      />
      <Container className="border-ink-900/15 grid gap-6 border-t pt-5 lg:grid-cols-12 lg:gap-8">
        <h2 id={id} className="type-serif text-ink-900 text-[clamp(1.75rem,3.2vw,2.5rem)] text-balance lg:col-span-4">
          {title}
        </h2>
        <ul className="divide-ink-900/15 border-ink-900/15 divide-y border-b lg:col-span-7 lg:col-start-6">
          {items.map((item) => (
            <li key={item.q}>
              <details className="group">
                <summary className="text-ink-900 flex min-h-14 cursor-pointer list-none items-center justify-between gap-4 py-4 [&::-webkit-details-marker]:hidden">
                  {item.q}
                  <span aria-hidden="true" className="text-ink-900/60 shrink-0 text-xl leading-none transition-transform group-open:rotate-45">
                    +
                  </span>
                </summary>
                <p className="text-ink-900/75 pe-8 pb-5 text-sm leading-relaxed">{item.a}</p>
              </details>
            </li>
          ))}
        </ul>
      </Container>
    </section>
  );
}
