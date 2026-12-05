import type { ReactNode } from "react";
import { Container } from "@/components/ui/layout";
import type { Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/dictionaries";

/** Local demo build (fictional creators and prices): set NEXT_PUBLIC_SHOP_DEMO=true. */
export const SHOP_DEMO = process.env.NEXT_PUBLIC_SHOP_DEMO === "true";

/**
 * Every MSLAB Creators shop page: the demo notice (local demo builds only), then the page. The
 * shop menu and cart live in the section's own header (components/creators/layout).
 */
export function ShopFrame({ t, children }: { locale?: Locale; t: Dictionary["creatorShop"]; children: ReactNode }) {
  return (
    <>
      {SHOP_DEMO ? (
        <div role="note" className="border-b border-amber-300 bg-amber-50 text-amber-950">
          <Container className="py-2.5 text-sm font-medium">{t.demo}</Container>
        </div>
      ) : null}
      {children}
    </>
  );
}
