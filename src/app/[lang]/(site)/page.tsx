import type { Metadata } from "next";
import Link from "next/link";
import { Fragment, type CSSProperties } from "react";
import { OrganizationJsonLd, WebSiteJsonLd } from "@/components/content/organization-json-ld";
import { CreatorsBand } from "@/components/home/creators-band";
import { DigitalBand } from "@/components/home/digital-band";
import { Print3dSection } from "@/components/home/print-3d";
import { CatalogueCollage, type HeroProduct } from "@/components/home/catalogue-collage";
import { ControlStrip } from "@/components/home/control-strip";
import { JOURNEY_BG, ProjectJourney } from "@/components/home/project-journey";
import { HeroScene } from "@/components/illustrations/scenes";
import { DIGITAL_SOLUTIONS_SLUG } from "@/components/illustrations/service-art";
import { whatsappHref } from "@/components/layout/whatsapp-button";
import { ArrowLink } from "@/components/ui/arrow-link";
import { ButtonLink } from "@/components/ui/button";
import { ArrowIcon, ChevronIcon, WhatsAppIcon } from "@/components/ui/icons";
import { Container, Heading, Section } from "@/components/ui/layout";
import { PHOTOS } from "@/config/photos";
import { listFeaturedProducts, listProducts } from "@/features/catalog/queries";
import { listServices } from "@/features/services/queries";
import { getSiteSettings } from "@/features/settings/queries";
import { getDictionary, getLocale, type Dictionary } from "@/i18n/dictionaries";
import { digitalQuoteHref, localizedPath, quoteFormHref } from "@/i18n/routes";
import { buildPageMetadata } from "@/lib/seo";
import { CREATORS_ENABLED } from "@/config/features";

export async function generateMetadata(): Promise<Metadata> {
  const locale = await getLocale();
  const dict = await getDictionary(locale);
  return {
    ...(await buildPageMetadata({
      locale,
      route: { route: "home" },
      title: dict.pages.home.title,
      description: dict.seo.homeDescription,
    })),
    title: { absolute: `MSLAB — ${dict.pages.home.title}` },
  };
}

/**
 * Homepage (owner, 2026-12-06): every section leads to one of MSLAB's three actions — request a
 * quote (production), become a creator (MSLAB Creators), digital solutions — and nothing is said
 * twice. Hero (the three paths) → how a quote works (quote) → 3D
 * printing (quote) → MSLAB Creators (become a creator) → Digital Solutions → FAQ → closing band
 * with the three actions. No prices, quantities or figures are invented.
 */
export default async function HomePage() {
  const locale = await getLocale();
  const [dict, settings, services, featured, firstPage] = await Promise.all([
    getDictionary(locale),
    getSiteSettings(),
    listServices(locale),
    listFeaturedProducts(locale, 8),
    listProducts({ locale }),
  ]);

  // Hero collage: featured products first, then the catalogue order; only products with a photo.
  const seen = new Set<string>();
  const heroProducts: HeroProduct[] = [];
  for (const product of [...featured, ...firstPage.items]) {
    if (!product.image || seen.has(product.id) || heroProducts.length >= 8) continue;
    seen.add(product.id);
    heroProducts.push({
      id: product.id,
      name: product.name,
      href: localizedPath(locale, { route: "product", slug: product.slug }),
      image: { url: product.image.url, alt: product.image.alt },
    });
  }

  const quoteHref = quoteFormHref(locale);
  const digital = services.find((s) => s.slugs.fr === DIGITAL_SOLUTIONS_SLUG);
  const digitalHref = digital ? localizedPath(locale, { route: "service", slug: digital.slug }) : digitalQuoteHref(locale);
  const creatorApplyHref = CREATORS_ENABLED ? localizedPath(locale, { route: "creator-apply" }) : null;
  const paths = {
    production: quoteHref,
    creators: creatorApplyHref,
    digital: digitalHref,
  };

  return (
    <>
      <OrganizationJsonLd locale={locale} />
      <WebSiteJsonLd locale={locale} />
      <Hero
        dict={dict}
        products={heroProducts}
        servicesHref={localizedPath(locale, { route: "services" })}
        trackingHref={localizedPath(locale, { route: "track" })}
        paths={paths}
      />

      {/* ─── 1. How a quote works → request a quote ───────────────────────── */}
      <section aria-labelledby="process-heading" className="text-white" style={{ backgroundColor: JOURNEY_BG }}>
        <Container className="py-12 sm:py-16 lg:py-24">
          <div className="reveal flex flex-wrap items-end justify-between gap-x-10 gap-y-5">
            <h2 id="process-heading" className="type-display max-w-xl text-2xl text-balance sm:text-3xl">
              {dict.cx.flow.title}
            </h2>
            <ButtonLink href={quoteHref} variant="accent" size="lg" className="w-full max-sm:hidden sm:w-auto">
              {dict.cx.flow.cta}
            </ButtonLink>
          </div>
          {/* Phones: the six steps as one short numbered list (titles only), then the action.
              The animated journey with its cards starts at sm. */}
          <ol className="mt-6 border-b border-white/10 sm:hidden">
            {dict.cx.flow.steps.map((step, index) => (
              <li key={step.title} className="flex items-baseline gap-4 border-t border-white/10 py-3">
                <span aria-hidden="true" className="w-6 shrink-0 text-sm font-semibold text-cyan-300 tabular-nums" dir="ltr">
                  {String(index + 1).padStart(2, "0")}
                </span>
                <span className="font-medium">{step.title}</span>
              </li>
            ))}
          </ol>
          <ButtonLink href={quoteHref} variant="accent" size="lg" className="mt-6 w-full sm:hidden">
            {dict.cx.flow.cta}
          </ButtonLink>
          <ProjectJourney steps={dict.cx.flow.steps} background={JOURNEY_BG} variant="home" className="mt-8 max-sm:hidden sm:mt-10 lg:mt-16" />
        </Container>
      </section>

      {/* ─── 2. 3D printing → request a quote ─────────────────────────────── */}
      <Print3dSection dict={dict} quoteHref={quoteHref} />

      {/* ─── 3. MSLAB Creators → become a creator ─────────────────────────── */}
      {creatorApplyHref ? (
        <CreatorsBand dict={dict} applyHref={creatorApplyHref} shopHref={localizedPath(locale, { route: "shop" })} />
      ) : null}

      {/* ─── 4. Digital Solutions → the Digital Solutions page ────────────── */}
      <DigitalBand dict={dict} pageHref={digitalHref} quoteHref={digitalQuoteHref(locale)} />

      {/* ─── FAQ (known facts only) ───────────────────────────────────────── */}
      <Section aria-labelledby="faq-heading" tone="surface">
        <Container className="grid gap-8 lg:grid-cols-12">
          <Heading as="h2" size="xl" id="faq-heading" className="type-display lg:col-span-4">
            {dict.cx.faq.title}
          </Heading>
          <div className="border-line bg-bg divide-y divide-[var(--color-line)] rounded-[var(--radius-card)] border lg:col-span-8">
            {dict.cx.faq.items.map((item) => (
              <details key={item.q} className="group px-5 sm:px-6">
                <summary className="text-fg flex min-h-14 cursor-pointer list-none items-center justify-between gap-4 py-4 font-semibold [&::-webkit-details-marker]:hidden">
                  {item.q}
                  <ChevronIcon width={18} height={18} aria-hidden="true" className="text-fg-muted shrink-0 rotate-90 transition-transform duration-200 group-open:-rotate-90" />
                </summary>
                <p className="text-fg-muted -mt-1 pb-5 leading-relaxed">{item.a}</p>
              </details>
            ))}
          </div>
        </Container>
      </Section>

      {/* ─── Closing: the three actions ───────────────────────────────────── */}
      {/* Brand teal: the one coloured band, distinct from the navy footer below it. */}
      <section aria-labelledby="closing-heading" className="bg-primary text-white">
        <Container className="grid gap-8 py-14 lg:grid-cols-12 lg:items-end lg:py-20">
          <div className="lg:col-span-6">
            <h2 id="closing-heading" className="type-display text-2xl text-balance sm:text-3xl">
              {dict.cx.closing.title}
            </h2>
            <p className="mt-4 max-w-xl text-white/90">{dict.cx.closing.body}</p>
          </div>
          <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center lg:col-span-6 lg:justify-end">
            <ButtonLink href={quoteHref} variant="accent" size="lg">
              {dict.cx.hero.paths.production.action}
            </ButtonLink>
            {creatorApplyHref ? (
              <ButtonLink href={creatorApplyHref} variant="inverse" size="lg" className="max-sm:hidden">
                {dict.cx.hero.paths.creators.action}
              </ButtonLink>
            ) : null}
            <ButtonLink href={digitalHref} variant="inverse" size="lg" className="max-sm:hidden">
              {dict.cx.hero.paths.digital.action}
            </ButtonLink>
            {settings.whatsappNumber ? (
              <a
                href={whatsappHref(settings.whatsappNumber, dict.whatsapp.prefill)}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-12 items-center justify-center gap-2 px-2 text-sm font-medium text-white underline-offset-4 hover:underline"
              >
                <WhatsAppIcon width={18} height={18} aria-hidden="true" />
                WhatsApp
              </a>
            ) : null}
          </div>
        </Container>
      </section>
    </>
  );
}

/**
 * Hero (docs/DESIGN_SYSTEM.md §0): the promise in Anton capitals, a lead, then the three paths —
 * one per audience, each with its action (quote / become a creator / digital solutions) — and a
 * quiet order-tracking link, beside the object collage: one large pageable tile of real catalogue
 * products (each opens its product page) above two fixed tiles, « Votre idée » (T-shirt tech
 * pack) and « Notre production » (heat-press illustration). On phones the paths come right after
 * the lead, then the collage, then the tracking link. Falls back to the activities scene when no
 * published product has a photo.
 */
function Hero({
  dict,
  products,
  servicesHref,
  trackingHref,
  paths,
}: {
  dict: Dictionary;
  products: HeroProduct[];
  servicesHref: string;
  trackingHref: string;
  paths: Paths;
}) {
  // "Votre idée. Votre design. Notre production." → one sentence per line.
  const lines = dict.printOnDemand.heroTitle.split(/(?<=\.)\s+/);
  // The small tiles stand for the first and last sentences: idea (tech pack), production.
  const stages = lines.map((line) => (line.endsWith(".") ? line.slice(0, -1) : line));

  return (
    <section className="overflow-hidden">
      <Container className="grid grid-cols-[minmax(0,1fr)] gap-x-12 gap-y-6 pt-7 pb-10 sm:pt-8 sm:pb-12 lg:grid-cols-12 lg:gap-y-8 lg:pt-10 lg:pb-14">
        <div className="order-1 lg:col-span-6 lg:row-start-1">
          <p className="text-accent anim-rise text-sm tracking-wide">{dict.cx.hero.tagline}</p>
          <h1 className="type-poster text-fg mt-3 text-[clamp(2.25rem,11vw,3.5rem)] [overflow-wrap:normal] lg:text-[clamp(2.75rem,4vw,3.75rem)]">
            {lines.map((line, index) => (
              <Fragment key={line}>
                {/* Word space between the sentences for assistive tech and copy/paste. */}
                {index > 0 ? " " : null}
                <span className="anim-line" style={{ "--d": index + 1 } as CSSProperties}>
                  <span>{line}</span>
                </span>
              </Fragment>
            ))}
          </h1>
          <p className="text-fg-muted anim-rise mt-5 max-w-lg text-base leading-relaxed text-pretty [--d:4] sm:text-[1.0625rem]">{dict.cx.hero.lead}</p>
          {/* Phones: one clear action and one way to see the offer — the three audience rows
              come after the picture. From sm the rows below carry the actions. */}
          <div className="anim-rise mt-6 flex flex-col items-start gap-2 [--d:5] sm:hidden">
            <ButtonLink href={paths.production} size="lg" className="w-full">
              {dict.common.requestQuote}
            </ButtonLink>
            <ArrowLink href={servicesHref}>{dict.sections.capabilitiesCta}</ArrowLink>
          </div>
        </div>

        <div className="anim-rise order-3 [--d:5] lg:order-none lg:col-span-6 lg:row-start-2">
          <PathList copy={dict.cx.hero.paths} paths={paths} />
        </div>

        {/* Tracking link and control strip: secondary — in the menu / decorative, so desktop and tablet only. */}
        <div className="anim-rise order-4 [--d:6] max-sm:hidden lg:order-none lg:col-span-6 lg:row-start-3">
          <ArrowLink href={trackingHref}>{dict.printOnDemand.trackCta}</ArrowLink>
          {/* Printer's control strip (docs/ART_DIRECTION.md): the four process inks, once per site. */}
          <ControlStrip variant="process" className="mt-7 lg:mt-9" barClassName="h-1.5 max-w-[10.5rem] gap-[3px] sm:h-2 [&>span]:rounded-[1px]" />
        </div>

        <div className="anim-rise order-2 [--d:2] [--rise:36px] lg:order-none lg:col-span-6 lg:col-start-7 lg:row-span-3 lg:row-start-1 lg:ms-auto lg:w-full lg:max-w-[27rem] lg:self-center">
          {products.length > 0 ? (
            <CatalogueCollage
              products={products}
              labels={{ stage: dict.nav.catalog, previous: dict.sections.proofPrev, next: dict.sections.proofNext }}
              photos={[
                { src: PHOTOS.tshirt, alt: dict.photos.tshirt, caption: stages[0], contain: true },
                { src: PHOTOS.heatPressArt, alt: dict.photos.heatPressArt, caption: stages[2], tint: "#9c0d29" },
              ]}
            />
          ) : (
            <HeroScene className="mx-auto w-full max-w-[19rem] sm:max-w-md lg:max-w-xl" />
          )}
        </div>
      </Container>
    </section>
  );
}

type Paths = { production: string; creators: string | null; digital: string };

/**
 * The three ways to start with MSLAB, one per audience: who it is for, what MSLAB does for them,
 * and the action. Each row is one link; its ink marker is the process ink of the section that
 * develops it further down (C production, M Creators, Y digital — docs/ART_DIRECTION.md).
 * The Creators row is left out while MSLAB Creators is switched off.
 */
function PathList({ copy, paths }: { copy: Dictionary["cx"]["hero"]["paths"]; paths: Paths }) {
  const rows = [
    { key: "production", ink: "var(--color-process-c)", href: paths.production, ...copy.production },
    ...(paths.creators ? [{ key: "creators", ink: "var(--color-process-m)", href: paths.creators, ...copy.creators }] : []),
    { key: "digital", ink: "var(--color-process-y)", href: paths.digital, ...copy.digital },
  ];
  return (
    <ul aria-label={copy.label} className="grid max-w-xl gap-2.5">
      {rows.map((row) => (
        <li key={row.key}>
          <Link
            href={row.href}
            className="lift group bg-bg grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1.5 rounded-[var(--radius-card)] px-4 py-3.5 ring-1 ring-[var(--color-line)] transition-shadow hover:ring-[var(--color-fg)] sm:px-5 sm:py-4"
          >
            <span aria-hidden="true" className="h-[3px] w-6 rounded-[1px]" style={{ backgroundColor: row.ink }} />
            <span className="min-w-0">
              <span className="text-fg block font-semibold leading-snug">{row.who}</span>
              <span className="text-fg-muted block text-sm leading-snug text-pretty">{row.what}</span>
            </span>
            {/* Phones: the whole row is the link, an arrow says so (the hero button above is the action). */}
            <ArrowIcon width={18} height={18} aria-hidden="true" className="text-fg-muted shrink-0 sm:hidden rtl:-scale-x-100" />
            <span className="text-accent inline-flex items-center gap-1.5 text-sm font-semibold max-sm:hidden">
              {row.action}
              <ArrowIcon
                width={16}
                height={16}
                aria-hidden="true"
                className="shrink-0 transition-transform group-hover:translate-x-0.5 rtl:-scale-x-100 rtl:group-hover:-translate-x-0.5"
              />
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
