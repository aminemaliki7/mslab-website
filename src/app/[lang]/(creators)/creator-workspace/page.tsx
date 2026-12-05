import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { CreatorProfileForm } from "@/components/creators/profile-form";
import { CopyLink } from "@/components/creators/shop/copy-link";
import { StateNotice, WorkspaceShell, WorkspaceSkeleton } from "@/components/creators/workspace-shell";
import { ButtonLink } from "@/components/ui/button";
import { CREATORS_ENABLED } from "@/config/features";
import { getCreatorAccess, getMyCreator, getMyShopOverview } from "@/features/creators/access";
import { localizedValue } from "@/features/creators/shop-schema";
import type { Locale } from "@/i18n/config";
import { getDictionary, getLocale, type Dictionary } from "@/i18n/dictionaries";
import { format } from "@/i18n/format";
import { localizedPath } from "@/i18n/routes";
import { siteUrl } from "@/lib/env";
import { buildPageMetadata } from "@/lib/seo";

export async function generateMetadata(): Promise<Metadata> {
  const locale = await getLocale();
  const dict = await getDictionary(locale);
  if (!CREATORS_ENABLED) return { robots: { index: false, follow: false } };
  return buildPageMetadata({
    locale,
    route: { route: "creator-workspace" },
    title: dict.creators.meta.workspaceTitle,
    description: dict.creators.workspace.nextBody,
    index: false,
  });
}

/**
 * Creator workspace home: status message when the account cannot be used, otherwise the store
 * profile and "Ma boutique". Designs are sent from "Mes designs" (creator-studio); sales and
 * commissions come in later phases.
 */
export default async function CreatorWorkspacePage() {
  if (!CREATORS_ENABLED) notFound();
  const locale = await getLocale();
  const dict = await getDictionary(locale);
  return (
    <Suspense fallback={<WorkspaceSkeleton />}>
      <WorkspaceBody locale={locale} dict={dict} />
    </Suspense>
  );
}

function socialLinks(value: unknown): Array<{ network: string; url: string }> {
  if (!Array.isArray(value)) return [];
  return value.flatMap((item) =>
    item && typeof item === "object" && typeof item.network === "string" && typeof item.url === "string" ? [{ network: item.network, url: item.url }] : [],
  );
}

async function WorkspaceBody({ locale, dict }: { locale: Locale; dict: Dictionary }) {
  const access = await getCreatorAccess();
  if (access.state === "signed_out") redirect(localizedPath(locale, { route: "creator-sign-in" }));
  if (access.state === "needs_terms") redirect(localizedPath(locale, { route: "creator-terms" }));

  const w = dict.creators.workspace;
  if (access.state !== "active") {
    const notice = w.states[access.state];
    return (
      <WorkspaceShell locale={locale} t={w} title={w.title} nav={false}>
        <StateNotice title={notice.title} body={notice.body} reason={access.statusReason ? format(w.reason, { reason: access.statusReason }) : null} />
        {access.state === "not_creator" ? (
          <ButtonLink href={localizedPath(locale, { route: "creator-status" })} variant="secondary" className="mt-6 max-sm:w-full">
            {dict.creators.apply.statusLink}
          </ButtonLink>
        ) : null}
      </WorkspaceShell>
    );
  }

  const [creator, shop] = await Promise.all([getMyCreator(), getMyShopOverview()]);
  if (!creator) redirect(localizedPath(locale, { route: "creator-sign-in" }));

  return (
    <WorkspaceShell locale={locale} t={w} title={format(w.greeting, { name: creator.display_name })} current="home">
      <section aria-labelledby="profile-title" className="border-line rounded-[var(--radius-card)] border p-5 sm:p-6">
        <h2 id="profile-title" className="text-fg text-lg font-semibold">
          {w.profileTitle}
        </h2>
        <p className="text-fg-muted mt-1 mb-6 text-sm">{w.profileLead}</p>
        <CreatorProfileForm
          t={{ forms: dict.forms, creators: dict.creators }}
          profile={{ displayName: creator.display_name, slug: creator.slug ?? "", bio: creator.bio ?? "", socialLinks: socialLinks(creator.social_links) }}
        />
      </section>
      <MyShop locale={locale} t={dict.creatorShop.workspace} shop={shop} />
      <section aria-labelledby="next-title" className="bg-surface mt-6 rounded-[var(--radius-card)] p-5 sm:p-6">
        <h2 id="next-title" className="text-fg text-lg font-semibold">
          {w.nextTitle}
        </h2>
        <p className="text-fg-muted mt-2 leading-relaxed">{w.nextBody}</p>
      </section>
    </WorkspaceShell>
  );
}

/** "Ma boutique": public store address, the main share link with its clicks, products and their status. */
function MyShop({ locale, t, shop }: { locale: Locale; t: Dictionary["creatorShop"]["workspace"]; shop: Awaited<ReturnType<typeof getMyShopOverview>> }) {
  const main = shop?.links.find((link) => link.productSlug === null && link.designSlug === null && link.isActive);
  return (
    <section aria-labelledby="shop-title" className="border-line mt-6 rounded-[var(--radius-card)] border p-5 sm:p-6">
      <h2 id="shop-title" className="text-fg text-lg font-semibold">
        {t.title}
      </h2>
      <p className="text-fg-muted mt-1 text-sm">{t.lead}</p>
      {!shop ? (
        <p role="alert" className="text-danger mt-4 text-sm">
          {t.error}
        </p>
      ) : (
        <div className="mt-6 space-y-6">
          <div>
            <h3 className="text-fg text-sm font-semibold">{t.storeUrl}</h3>
            {shop.storeSlug ? (
              <a
                href={localizedPath(locale, { route: "creator", slug: shop.storeSlug })}
                dir="ltr"
                className="text-accent mt-1 inline-flex min-h-11 items-center font-[family-name:var(--font-geist-mono)] text-sm break-all underline-offset-4 hover:underline"
              >
                {`${siteUrl}${localizedPath(locale, { route: "creator", slug: shop.storeSlug })}`}
              </a>
            ) : (
              <p className="text-fg-muted mt-1 text-sm">{t.noSlug}</p>
            )}
          </div>
          {main ? (
            <div>
              <h3 className="text-fg text-sm font-semibold">{t.mainLink}</h3>
              <p className="text-fg-muted mt-1 mb-2 text-sm">{t.mainLinkHint}</p>
              <CopyLink url={`${siteUrl}/c/${main.code}`} label={t.copy} copiedLabel={t.copied} inputLabel={t.mainLink} />
              <p className="text-fg-muted text-sm">{format(t.clicks, { recent: main.clicks30d, total: main.clicksTotal })}</p>
            </div>
          ) : null}
          <div>
            <h3 className="text-fg text-sm font-semibold">{t.productsTitle}</h3>
            {shop.products.length === 0 ? (
              <p className="text-fg-muted mt-1 text-sm">{t.productsEmpty}</p>
            ) : (
              <ul className="divide-line border-line mt-2 divide-y border-y">
                {shop.products.map((product) => (
                  <li key={product.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                    <span className="text-fg text-sm font-medium">{localizedValue(product.title, locale)}</span>
                    <span className="flex items-center gap-3">
                      <span className="bg-paper-100 text-fg rounded-full px-2.5 py-0.5 text-xs font-semibold">
                        {t.statuses[product.status as keyof typeof t.statuses] ?? product.status}
                      </span>
                      {product.status === "published" && shop.storeSlug ? (
                        <a
                          href={localizedPath(locale, { route: "creator-product", creator: shop.storeSlug, product: product.slug })}
                          className="text-accent inline-flex min-h-11 items-center text-sm font-semibold underline-offset-4 hover:underline"
                        >
                          {t.view}
                        </a>
                      ) : null}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
