import Link from "next/link";
import { formatShopAmount, localizedValue, type ShopProductCard } from "@/features/creators/shop-schema";
import type { Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/dictionaries";
import { format } from "@/i18n/format";
import { localizedPath } from "@/i18n/routes";
import { cn } from "@/lib/utils";
import { ShopProductVisual } from "./product-visual";

export { SHOP_GRID_CLASS } from "./shop-grid-class";
const GRID_SIZES = "(min-width: 1024px) 25vw, (min-width: 768px) 33vw, 50vw";

/**
 * Product tile ("Édition", DESIGN_SYSTEM §13): the product on a white 4:5 tile, then title, creator
 * and the price set by MSLAB in plain text. Hover shows the back only when a back mockup exists.
 * No card, no shadow, no badge. The whole tile is one link.
 */
export function ShopProductCardView({
  product,
  locale,
  t,
  showCreator = true,
  sizes = GRID_SIZES,
  priority = false,
  className,
}: {
  product: ShopProductCard;
  locale: Locale;
  t: Dictionary["creatorShop"];
  showCreator?: boolean;
  sizes?: string;
  priority?: boolean;
  className?: string;
}) {
  const title = localizedValue(product.title, locale);
  const href = localizedPath(locale, { route: "creator-product", creator: product.creator.slug, product: product.slug });
  const price = product.priceFrom !== null ? format(t.price, { amount: formatShopAmount(product.priceFrom, locale) }) : null;
  const hasBack = product.mockups.some((m) => m.view === "back");
  const visual = { productKey: product.productKey, mockups: product.mockups, preview: product.preview, label: "", sizes, frame: "portrait" as const, seed: product.slug };
  return (
    <Link href={href} className={cn("group block", className)}>
      <span className="relative block">
        <ShopProductVisual {...visual} priority={priority} />
        {hasBack ? (
          <ShopProductVisual
            {...visual}
            view="back"
            className="absolute inset-0 opacity-0 transition-opacity duration-300 group-hover:opacity-100 group-focus-visible:opacity-100 motion-reduce:transition-none"
          />
        ) : null}
      </span>
      <span className="mt-3 flex items-baseline justify-between gap-3 text-sm">
        <span className="text-ink-900 min-w-0 underline-offset-4 group-hover:underline">{title}</span>
        <span className="text-ink-900 shrink-0 tabular-nums">{price ?? ""}</span>
      </span>
      {showCreator ? <span className="text-ink-900/60 mt-0.5 block text-[13px]">{product.creator.name}</span> : null}
      {price ? null : <span className="text-ink-900/60 mt-0.5 block text-[13px]">{t.card.priceSoon}</span>}
    </Link>
  );
}
