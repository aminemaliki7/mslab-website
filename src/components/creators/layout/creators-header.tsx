import Link from "next/link";
import { Suspense } from "react";
import { LanguageLinks, LanguageSwitcher } from "@/components/layout/language-switcher";
import { LogoMark } from "@/components/layout/wordmark";
import { Container } from "@/components/ui/layout";
import { getSiteSettings } from "@/features/settings/queries";
import { getDictionary, getLocale } from "@/i18n/dictionaries";
import { localizedPath } from "@/i18n/routes";
import { CREATOR_SIGN_IN_ENABLED } from "@/config/features";
import { CartLink, CreatorsMenu, CreatorsMenuFallback, CreatorsNav, CreatorsNavList, type CreatorsNavLink } from "./creators-nav";

/** "ms | Creators": the MSLAB mark beside the section name in the serif (also used by the footer). */
export function CreatorsLockup({ className }: { className?: string }) {
  return (
    <span dir="ltr" className={`inline-flex items-center gap-2.5 ${className ?? ""}`}>
      <LogoMark className="h-[1.1rem] md:h-5" />
      <span aria-hidden="true" className="bg-ink-900/25 h-5 w-px" />
      <span aria-hidden="true" className="type-serif text-ink-900 text-[1.45rem] leading-none italic md:text-[1.6rem]">
        Creators
      </span>
    </span>
  );
}

/**
 * MSLAB Creators header (D11, "Édition" — DESIGN_SYSTEM §13): one ivory bar with a hairline.
 * Desktop: menu links at the start, the lockup centred, language and "Panier (n)" at the end.
 * Phones: menu button, lockup, cart; the menu opens as a full-height sheet.
 */
export async function CreatorsHeader() {
  const locale = await getLocale();
  const [dict, { enabledLocales }] = await Promise.all([getDictionary(locale), getSiteSettings()]);
  const t = dict.creatorShop;
  const links: CreatorsNavLink[] = [
    // `match`: the internal (folder) path, which statically rendered pages report as their pathname.
    { href: localizedPath(locale, { route: "shop" }), label: t.nav.shop, match: [`/${locale}/shop`] },
    { href: localizedPath(locale, { route: "creators" }), label: t.nav.home, match: [`/${locale}/creators`] },
    { href: localizedPath(locale, { route: "creator-apply" }), label: t.nav.apply, match: [`/${locale}/creator-apply`] },
  ];
  const secondary: CreatorsNavLink[] = [
    { href: localizedPath(locale, { route: "creator-status" }), label: dict.creators.apply.statusLink },
    ...(CREATOR_SIGN_IN_ENABLED
      ? [{ href: localizedPath(locale, { route: "creator-sign-in" }), label: dict.creators.meta.workspaceTitle }]
      : []),
    { href: localizedPath(locale, { route: "home" }), label: t.layout.mainSite },
  ];
  const language = (className?: string) => (
    <Suspense fallback={<LanguageLinks available={enabledLocales} current={locale} label={dict.common.language} pathname={null} tone="plain" className={className} />}>
      <LanguageSwitcher available={enabledLocales} current={locale} label={dict.common.language} tone="plain" className={className} />
    </Suspense>
  );
  const menuLabels = { open: dict.common.openMenu, close: dict.common.closeMenu, menu: t.layout.menuLabel };

  return (
    <>
      <a
        href="#main"
        className="bg-primary text-on-primary sr-only z-50 px-4 py-2 focus:not-sr-only focus:fixed focus:start-4 focus:top-4"
      >
        {dict.common.skipToContent}
      </a>
      <header className="bg-ivory border-ink-900/15 sticky top-0 z-40 border-b">
        <Container className="grid h-14 grid-cols-[1fr_auto_1fr] items-center gap-4 md:h-16">
          <div className="flex items-center">
            <div className="md:hidden">
              <Suspense fallback={<CreatorsMenuFallback label={menuLabels.open} />}>
                <CreatorsMenu links={links} secondary={secondary} labels={menuLabels}>
                  {language()}
                </CreatorsMenu>
              </Suspense>
            </div>
            <nav aria-label={t.layout.menuLabel} className="hidden md:block">
              <Suspense fallback={<CreatorsNavList links={links} pathname={null} />}>
                <CreatorsNav links={links} />
              </Suspense>
            </nav>
          </div>

          <Link href={localizedPath(locale, { route: "creators" })} aria-label={t.layout.homeLabel} className="inline-flex min-h-11 items-center">
            <CreatorsLockup />
          </Link>

          <div className="flex items-center justify-end gap-5">
            {language("hidden md:block")}
            <CartLink href={localizedPath(locale, { route: "cart" })} label={t.nav.cart} countLabel={t.nav.cartCount} />
          </div>
        </Container>
      </header>
    </>
  );
}
