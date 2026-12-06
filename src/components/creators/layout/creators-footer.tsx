import Link from "next/link";
import { CookieSettingsButton } from "@/components/consent/cookie-settings-button";
import { whatsappHref } from "@/components/layout/whatsapp-button";
import { Container } from "@/components/ui/layout";
import { orderedLegalDocuments } from "@/content/legal";
import { getSiteSettings } from "@/features/settings/queries";
import { getDictionary, getLocale } from "@/i18n/dictionaries";
import { localizedPath } from "@/i18n/routes";
import { CREATOR_SIGN_IN_ENABLED } from "@/config/features";
import { formatPhone, telHref } from "@/lib/phone";
import { CreatorsLockup } from "./creators-header";

const socialNames = { instagram: "Instagram", facebook: "Facebook", linkedin: "LinkedIn", youtube: "YouTube" } as const;

/**
 * MSLAB Creators footer ("Édition", DESIGN_SYSTEM §13): compact, ivory, hairline rules.
 * Acheter · Pour les créateurs · Aide (every legal page + cookie settings) beside the MSLAB
 * identity. Contact details and social links come from site settings and are hidden when empty.
 */
export async function CreatorsFooter() {
  const locale = await getLocale();
  const [dict, settings] = await Promise.all([getDictionary(locale), getSiteSettings()]);
  const t = dict.creatorShop;
  const a = dict.creators.apply;

  const columns = [
    {
      id: "creators-footer-shop",
      title: t.layout.shopColumn,
      links: [
        { href: localizedPath(locale, { route: "shop" }), label: t.nav.shop },
        { href: localizedPath(locale, { route: "creators" }), label: t.nav.home },
        { href: localizedPath(locale, { route: "cart" }), label: t.nav.cart },
      ],
    },
    {
      id: "creators-footer-creators",
      title: t.layout.creatorsColumn,
      links: [
        { href: localizedPath(locale, { route: "creator-apply" }), label: t.nav.apply },
        { href: localizedPath(locale, { route: "creator-status" }), label: a.statusLink },
        ...(CREATOR_SIGN_IN_ENABLED
          ? [{ href: localizedPath(locale, { route: "creator-sign-in" }), label: dict.creators.meta.workspaceTitle }]
          : []),
      ],
    },
  ];
  const legalLinks = orderedLegalDocuments.map((doc) => ({ href: localizedPath(locale, { route: doc.key }), label: doc.text[locale].shortTitle }));
  const social = (Object.keys(socialNames) as (keyof typeof socialNames)[]).flatMap((key) => {
    const url = settings.social[key];
    return url ? [{ key, url, label: socialNames[key] }] : [];
  });
  const contact = [
    settings.whatsappNumber ? { key: "whatsapp", href: whatsappHref(settings.whatsappNumber, dict.whatsapp.prefill), label: "WhatsApp", external: true } : null,
    settings.phone ? { key: "phone", href: telHref(settings.phone), label: formatPhone(settings.phone), external: false, ltr: true } : null,
    settings.email ? { key: "email", href: `mailto:${settings.email}`, label: settings.email, external: false, ltr: true } : null,
  ].filter((item) => item !== null);

  const headingClass = "text-ink-900/60 text-xs tracking-[0.08em] uppercase";
  const linkClass = "text-ink-900 inline-flex min-h-11 items-center text-sm underline-offset-4 hover:underline lg:min-h-9";

  return (
    <footer className="bg-ivory border-ink-900/15 text-ink-900 mt-auto border-t">
      <Container className="grid gap-x-8 gap-y-10 py-12 sm:grid-cols-2 lg:grid-cols-12 lg:py-14">
        <div className="sm:col-span-2 lg:col-span-4">
          <Link href={localizedPath(locale, { route: "creators" })} aria-label={t.layout.homeLabel} className="inline-flex min-h-11 items-center">
            <CreatorsLockup />
          </Link>
          <p className="text-ink-900/75 mt-3 max-w-sm text-sm leading-relaxed">{t.layout.about}</p>
          {contact.length ? (
            <ul aria-label={dict.footer.contact} className="mt-4 text-sm">
              {contact.map((item) => (
                <li key={item.key}>
                  <a href={item.href} {...(item.external ? { target: "_blank", rel: "noopener noreferrer" } : {})} className={linkClass}>
                    {"ltr" in item ? <bdi dir="ltr">{item.label}</bdi> : item.label}
                  </a>
                </li>
              ))}
            </ul>
          ) : null}
          {social.length ? (
            <ul aria-label={t.layout.socialLabel} className="mt-2 flex flex-wrap gap-x-5 text-sm">
              {social.map((item) => (
                <li key={item.key}>
                  <a href={item.url} target="_blank" rel="noopener noreferrer" className={linkClass}>
                    {item.label}
                  </a>
                </li>
              ))}
            </ul>
          ) : null}
        </div>

        {columns.map((column) => (
          <nav key={column.id} aria-labelledby={column.id} className="lg:col-span-2">
            <h2 id={column.id} className={headingClass}>
              {column.title}
            </h2>
            <ul className="mt-3">
              {column.links.map((link) => (
                <li key={link.href}>
                  <Link href={link.href} className={linkClass}>
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        ))}

        <nav aria-labelledby="creators-footer-help" className="sm:col-span-2 lg:col-span-4">
          <h2 id="creators-footer-help" className={headingClass}>
            {t.layout.helpColumn}
          </h2>
          <ul className="mt-3 grid grid-cols-1 gap-x-6 min-[420px]:grid-cols-2">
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
        </nav>
      </Container>

      {/* The way back to the B2B site (MSLAB Creators is a separate area, D11). */}
      <div className="border-ink-900/15 border-t">
        <Container className="text-ink-900/70 flex flex-col gap-2 pt-4 pb-[max(1rem,env(safe-area-inset-bottom))] text-xs sm:flex-row sm:items-center sm:justify-between">
          <p>© MSLAB. {dict.footer.rights}</p>
          <p className="flex flex-wrap items-center gap-x-2">
            <span>{t.layout.mainSiteBody}</span>
            <Link href={localizedPath(locale, { route: "home" })} className="text-ink-900 inline-flex min-h-11 items-center underline underline-offset-4 sm:min-h-0">
              {t.layout.mainSite}
            </Link>
          </p>
        </Container>
      </div>
    </footer>
  );
}
