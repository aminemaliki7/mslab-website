import { permanentRedirect } from "next/navigation";
import { getLocale } from "@/i18n/dictionaries";
import { localizedPath } from "@/i18n/routes";

/**
 * The catalogue index was removed (owner, 2026-12-06: "no need for this one"): products are shown
 * only in the homepage hero. Old /catalogue links (all locales, any ?q=/?page=) land on the home.
 * Category pages (/catalogue/<category>, linked from the Production menu) and product pages stay.
 */
export default async function CatalogPage() {
  const locale = await getLocale();
  permanentRedirect(localizedPath(locale, { route: "home" }));
}
