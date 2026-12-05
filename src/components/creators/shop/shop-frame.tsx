import type { ReactNode } from "react";
import type { Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/dictionaries";

/**
 * Every MSLAB Creators shop page. The shop menu and cart live in the section's own header
 * (components/creators/layout).
 */
export function ShopFrame({ children }: { locale?: Locale; t?: Dictionary["creatorShop"]; children: ReactNode }) {
  return <>{children}</>;
}
