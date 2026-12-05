import Link from "next/link";
import { formatShopAmount, localizedValue, type ShopProductCard } from "@/features/creators/shop-schema";
import type { Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/dictionaries";
import { format } from "@/i18n/format";
import { localizedPath } from "@/i18n/routes";
import { ShopProductVisual } from "./product-visual";

/** Shop card: picture, title, creator, "from" price set by MSLAB. The whole card is one link. */
export function ShopProductCardView({
  product,
  locale,
  t,
  showCreator = true,
}: {
  product: ShopProductCard;
  locale: Locale;
  t: Dictionary["creatorShop"];
  showCreator?: boolean;
}) {
  const title = localizedValue(product.title, locale);
  const href = localizedPath(locale, { route: "creator-product", creator: product.creator.slug, product: product.slug });
  const price = product.priceFrom !== null ? format(t.price, { amount: formatShopAmount(product.priceFrom, locale) }) : null;
  return (
    <Link href={href} className="group flex h-full flex-col">
      <span className="bg-paper-100 group-hover:bg-sand-200 block overflow-hidden rounded-[var(--radius-card)] transition-colors duration-300">
        <ShopProductVisual
          productKey={product.productKey}
          mockups={product.mockups}
          preview={product.preview}
          label=""
          className="transition-transform duration-300 group-hover:scale-[1.02]"
        />
      </span>
      <span className="mt-3 flex flex-1 flex-col gap-1">
        <span className="text-fg font-semibold underline-offset-4 group-hover:underline">{title}</span>
        {showCreator ? <span className="text-fg-muted text-sm">{format(t.card.by, { name: product.creator.name })}</span> : null}
        <span className="text-fg mt-auto pt-1 text-sm font-semibold">{price ? format(t.card.from, { price }) : t.card.priceSoon}</span>
      </span>
    </Link>
  );
}
