import type { MetadataRoute } from "next";
import { isLegalDocumentIndexable, orderedLegalDocuments } from "@/content/legal";
import { listSitemapEntities } from "@/features/catalog/queries";
import { listShopSlugs } from "@/features/creators/shop";
import { getSiteSettings } from "@/features/settings/queries";
import { defaultLocale, localeMeta, type Locale } from "@/i18n/config";
import { localizedPath, type RouteKey } from "@/i18n/routes";
import { siteUrl } from "@/lib/env";
import { CREATORS_ENABLED, STUDIO_ENABLED } from "@/config/features";

/**
 * sitemap.xml: every indexable public page in every ENABLED locale, with hreflang alternates.
 * Excluded on purpose: search/filter URLs, legal documents until validated, admin.
 */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const [settings, entities, shop] = await Promise.all([
    getSiteSettings(),
    listSitemapEntities(),
    CREATORS_ENABLED ? listShopSlugs() : Promise.resolve({ creators: [], products: [], designs: [] }),
  ]);
  const enabled = settings.enabledLocales;

  const entry = (routes: Partial<Record<Locale, RouteKey>>, lastModified?: string): MetadataRoute.Sitemap => {
    const languages = Object.fromEntries(
      enabled.filter((l) => routes[l]).map((l) => [localeMeta[l].hreflang, `${siteUrl}${localizedPath(l, routes[l]!)}`]),
    ) as Record<string, string>;
    if (routes[defaultLocale]) languages["x-default"] = `${siteUrl}${localizedPath(defaultLocale, routes[defaultLocale]!)}`;
    return enabled
      .filter((l) => routes[l])
      .map((l) => ({
        url: `${siteUrl}${localizedPath(l, routes[l]!)}`,
        ...(lastModified ? { lastModified } : {}),
        alternates: { languages },
      }));
  };

  const same = (key: RouteKey) => Object.fromEntries(enabled.map((l) => [l, key])) as Record<Locale, RouteKey>;
  const staticKeys: RouteKey[] = [
    { route: "home" },
    { route: "about" },
    { route: "services" },
    { route: "catalog" },
    { route: "contact" },
    { route: "quote" },
    { route: "track" },
    ...(STUDIO_ENABLED ? [{ route: "studio" } as const] : []),
    // Only the public application page: status, sign-in and workspace pages are never indexed.
    ...(CREATORS_ENABLED ? [{ route: "creator-apply" } as const] : []),
    // Shop home and index (D10); cart and checkout are noindex.
    ...(CREATORS_ENABLED ? ([{ route: "creators" }, { route: "shop" }] as const) : []),
  ];
  // Legal documents stay out of the sitemap while they are drafts (noindex until validated).
  for (const doc of orderedLegalDocuments) {
    if (isLegalDocumentIndexable(doc, settings, defaultLocale)) staticKeys.push({ route: doc.key });
  }

  const routeName = { category: "category", product: "product", service: "service" } as const;

  return [
    ...staticKeys.flatMap((key) => entry(same(key))),
    // Creator, product and design slugs are the same in every language.
    ...shop.creators.flatMap((slug) => entry(same({ route: "creator", slug }))),
    ...shop.products.flatMap(({ creator, product }) => entry(same({ route: "creator-product", creator, product }))),
    ...shop.designs.flatMap(({ creator, design }) => entry(same({ route: "creator-design", creator, design }))),
    ...entities.flatMap((entity) =>
      entry(
        Object.fromEntries(
          enabled.map((l) => [l, { route: routeName[entity.kind], slug: entity.slugs[l] ?? entity.slugs.fr }]),
        ) as Record<Locale, RouteKey>,
        entity.updatedAt,
      ),
    ),
  ];
}
