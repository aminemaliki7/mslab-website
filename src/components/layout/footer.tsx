import Link from "next/link";
import { CookieSettingsButton } from "@/components/consent/cookie-settings-button";
import { Container } from "@/components/ui/layout";
import { orderedLegalDocuments } from "@/content/legal";
import { MailIcon, MapPinIcon, PhoneIcon } from "@/components/ui/icons";
import { CREATORS_ENABLED } from "@/config/features";
import { getSiteSettings } from "@/features/settings/queries";
import { getDictionary, getLocale } from "@/i18n/dictionaries";
import { localizedPath, quoteFormHref } from "@/i18n/routes";
import { formatPhone, telHref } from "@/lib/phone";
import { FooterGroup } from "./footer-group";
import { buildNavigation } from "./navigation";
import { Wordmark } from "./wordmark";

export async function Footer() {
  const locale = await getLocale();
  const dict = await getDictionary(locale);
  const [settings, { items }] = await Promise.all([getSiteSettings(), buildNavigation(locale, dict)]);
  const production = items.find((item) => item.key === "production");
  const digital = items.find((item) => item.key === "digital");

  const address = settings.address[locale] ?? settings.address.fr ?? null;
  const hasContact = Boolean(settings.email || settings.phone || address);

  const navLinks = [
    { href: localizedPath(locale, { route: "services" }), label: dict.nav.services },
    ...(digital ? [{ href: digital.href, label: dict.cx.menu.digital }] : []),
    { href: localizedPath(locale, { route: "about" }), label: dict.nav.about },
    { href: localizedPath(locale, { route: "contact" }), label: dict.nav.contact },
    { href: quoteFormHref(locale), label: dict.common.requestQuote },
    { href: localizedPath(locale, { route: "track" }), label: dict.footer.tracking },
  ];

  const legalLinks = orderedLegalDocuments.map((doc) => ({
    href: localizedPath(locale, { route: doc.key }),
    label: doc.text[locale].shortTitle,
  }));

  const headingClass = "text-sm font-semibold text-white";
  // Rows are 44 px tall on touch screens (padding, not font size); phones list links in two
  // columns so the footer stays about one screen tall.
  const linkClass = "inline-flex min-h-11 min-w-11 items-center py-1 leading-snug text-white/85 underline-offset-4 hover:text-white hover:underline lg:min-h-8";

  return (
    <footer className="mt-auto text-white" style={{ backgroundColor: "#0E1A2B" }}>
      {/* Same hairline as under the header, inside the page margins. */}
      <Container>
        <div aria-hidden="true" className="h-px bg-white/20" />
      </Container>
      <Container className="grid gap-x-8 py-10 sm:grid-cols-2 sm:gap-10 sm:py-14 lg:grid-cols-12 lg:gap-8">
        <div className="max-sm:pb-6 sm:col-span-2 lg:col-span-3">
          <Wordmark inverted />
          <p className="mt-4 max-w-sm text-sm leading-relaxed text-white/75">{dict.footer.about}</p>
        </div>

        {/* Production sur mesure: the six lines, each to its catalogue category (docs/POSITIONING.md). */}
        <FooterGroup
          className="lg:col-span-2"
          label={dict.footer.production}
          heading={
            production ? (
              <Link href={production.href} className="underline-offset-4 hover:underline">
                {dict.footer.production}
              </Link>
            ) : (
              dict.footer.production
            )
          }
        >
          <ul className="grid grid-cols-2 gap-x-4 text-sm sm:mt-2 sm:block">
            {(production?.children ?? []).map((link) => (
              <li key={link.href}>
                <Link href={link.href} className={linkClass}>
                  {link.label}
                </Link>
              </li>
            ))}
          </ul>
        </FooterGroup>

        <FooterGroup className="lg:col-span-2" label={dict.footer.navigation} heading={dict.footer.navigation}>
          <ul className="grid grid-cols-2 gap-x-4 text-sm sm:mt-2 sm:block">
            {navLinks.map((link) => (
              <li key={link.href}>
                <Link href={link.href} className={linkClass}>
                  {link.label}
                </Link>
              </li>
            ))}
          </ul>
        </FooterGroup>

        <FooterGroup as="nav" headingId="footer-legal" className="lg:col-span-3 max-sm:border-b" label={dict.footer.legalInfo} heading={dict.footer.legalInfo}>
          <ul className="grid grid-cols-2 gap-x-4 text-sm sm:mt-2 sm:block">
            {legalLinks.map((link) => (
              <li key={link.href}>
                <Link href={link.href} className={linkClass}>
                  {link.label}
                </Link>
              </li>
            ))}
            <li>
              <CookieSettingsButton className={`${linkClass} cursor-pointer text-start`}>{dict.footer.cookieSettings}</CookieSettingsButton>
            </li>
          </ul>
        </FooterGroup>

        {hasContact ? (
          <div className="min-w-0 max-sm:pt-8 lg:col-span-2">
            <h2 className={headingClass}>{dict.footer.contact}</h2>
            <ul className="mt-4 space-y-3 text-sm">
              {settings.phone ? (
                <li className="flex items-start gap-2.5">
                  <PhoneIcon width={18} height={18} className="mt-0.5 shrink-0 text-white/60" />
                  <a href={telHref(settings.phone)} className={linkClass}>
                    <bdi dir="ltr" className="whitespace-nowrap">{formatPhone(settings.phone)}</bdi>
                  </a>
                </li>
              ) : null}
              {settings.email ? (
                <li className="flex items-start gap-2.5">
                  <MailIcon width={18} height={18} className="mt-0.5 shrink-0 text-white/60" />
                  <a href={`mailto:${settings.email}`} className={linkClass}>
                    <bdi dir="ltr">{settings.email}</bdi>
                  </a>
                </li>
              ) : null}
              {address ? (
                <li className="flex items-start gap-2.5 text-white/85">
                  <MapPinIcon width={18} height={18} className="mt-0.5 shrink-0 text-white/60" />
                  <span>{address}</span>
                </li>
              ) : null}
            </ul>
          </div>
        ) : null}
      </Container>

      {/* MSLAB Creators: also in the header menu since 2026-12-06 (owner; replaces D11). Its own
          band so it is easy to find without mixing with the bulk-and-quote links. */}
      {CREATORS_ENABLED ? (
        <section aria-labelledby="footer-creators" className="border-t border-white/10">
          <Container className="flex flex-col gap-4 py-6 sm:flex-row sm:items-center sm:justify-between sm:gap-8">
            <div className="max-w-xl">
              <h2 id="footer-creators" className="text-base font-semibold text-white">
                <Link href={localizedPath(locale, { route: "creators" })} className="underline-offset-4 hover:underline">
                  {dict.creatorShop.nav.label}
                </Link>
              </h2>
              <p className="mt-1 text-sm leading-relaxed text-white/75">{dict.footer.creators}</p>
            </div>
            <div className="flex flex-wrap gap-3">
              <Link
                href={localizedPath(locale, { route: "shop" })}
                className="inline-flex min-h-11 items-center rounded-full bg-white px-5 text-sm font-semibold text-[#0E1A2B] hover:bg-white/90"
              >
                {dict.creatorShop.cart.emptyCta}
              </Link>
              <Link
                href={localizedPath(locale, { route: "creator-apply" })}
                className="inline-flex min-h-11 items-center rounded-full border border-white/40 px-5 text-sm font-semibold text-white hover:border-white"
              >
                {dict.creatorShop.nav.apply}
              </Link>
            </div>
          </Container>
        </section>
      ) : null}

      <div className="border-t border-white/10">
        <Container className="flex flex-col gap-1 pt-4 pb-[max(1rem,env(safe-area-inset-bottom))] text-xs text-white/60 sm:flex-row sm:items-center sm:justify-between">
          <p>
            © MSLAB. {dict.footer.rights}
          </p>
        </Container>
      </div>
    </footer>
  );
}
