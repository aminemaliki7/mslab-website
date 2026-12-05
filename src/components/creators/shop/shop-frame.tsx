import type { ReactNode } from "react";
import { Container } from "@/components/ui/layout";
import type { Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/dictionaries";
import { localizedPath } from "@/i18n/routes";
import { ShopNav } from "./shop-nav";

/** Local demo build (fictional creators and prices): set NEXT_PUBLIC_SHOP_DEMO=true. */
export const SHOP_DEMO = process.env.NEXT_PUBLIC_SHOP_DEMO === "true";

/** Every MSLAB Creators shop page: the shop's own navigation, the demo notice, then the page. */
export function ShopFrame({ locale, t, children }: { locale: Locale; t: Dictionary["creatorShop"]; children: ReactNode }) {
  return (
    <>
      <ShopNav
        label={t.nav.label}
        links={[
          { href: localizedPath(locale, { route: "creators" }), label: t.nav.home },
          { href: localizedPath(locale, { route: "shop" }), label: t.nav.shop },
        ]}
        apply={{ href: localizedPath(locale, { route: "creator-apply" }), label: t.nav.apply }}
        cart={{ href: localizedPath(locale, { route: "cart" }), label: t.nav.cart, countLabel: t.nav.cartCount }}
      />
      {SHOP_DEMO ? (
        <div role="note" className="border-b border-amber-300 bg-amber-50 text-amber-950">
          <Container className="py-2.5 text-sm font-medium">{t.demo}</Container>
        </div>
      ) : null}
      {children}
    </>
  );
}
