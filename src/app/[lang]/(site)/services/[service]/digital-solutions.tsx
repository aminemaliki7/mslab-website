import { JsonLd } from "@/components/content/json-ld";
import { ORGANIZATION_ID } from "@/components/content/organization-json-ld";
import { JOURNEY_BG, ProjectJourney } from "@/components/home/project-journey";
import { DigitalIcon, DigitalScene } from "@/components/illustrations/digital-art";
import { DigitalRequestForm } from "@/components/digital/digital-request-form";
import { BriefOrForm } from "@/components/forms/brief-or-form";
import { briefProps, requestFlow } from "@/components/forms/request-flow";
import { DIGITAL_FORM_ID } from "@/features/digital/schema";
import { ButtonLink, buttonClasses } from "@/components/ui/button";
import { Breadcrumbs } from "@/components/ui/breadcrumbs";
import { Container, Eyebrow, Heading, Lead, Section } from "@/components/ui/layout";
import type { ServiceDetail } from "@/features/services/queries";
import type { Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/dictionaries";
import { localizedPath } from "@/i18n/routes";
import { siteUrl } from "@/lib/env";

/**
 * Digital Solutions landing page (DIGITAL_SOLUTIONS_SLUG): MSLAB's web division, kept visually
 * apart from the printing catalogue (tinted hero, browser drawing, line icons). Hero with quote
 * and contact CTAs, the six web services, how a web project works, the web-project request form.
 * Projects go through the dedicated web-project request form below (kind 'digital' in the
 * quotation inbox) or the contact form. Per service: what it is and for whom (compact cards,
 * owner 2026-12-06), then what development, deployment, hosting and maintenance each cover (one
 * box under the cards). No portfolio section (owner, 2026-12-06). No client names, testimonials, prices or delivery times (CLAUDE.md §1).
 */
export async function DigitalSolutionsPage({ locale, dict, service }: { locale: Locale; dict: Dictionary; service: ServiceDetail }) {
  const d = dict.digital;
  const cx = dict.cx.digital;
  const pagePath = localizedPath(locale, { route: "service", slug: service.slug });
  const contactHref = localizedPath(locale, { route: "contact" });
  const pageUrl = `${siteUrl}${pagePath}`;
  const flow = await requestFlow(locale, dict);

  return (
    <>
      {/* Verified fields only: what the service is and who provides it (no offers or ratings). */}
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "Service",
          name: service.name,
          description: service.summary ?? d.lead,
          serviceType: d.services.map((s) => s.title),
          provider: { "@type": "Organization", "@id": ORGANIZATION_ID, name: "MSLAB", url: siteUrl },
          url: pageUrl,
        }}
      />

      {/* ─── Hero ─────────────────────────────────────────────────────────── */}
      <div className="bg-cyan-50 overflow-hidden">
        <Container className="pt-6 pb-14 lg:pb-20">
          <Breadcrumbs
            label={dict.sections.breadcrumb}
            items={[
              { label: dict.nav.home, href: localizedPath(locale, { route: "home" }) },
              { label: dict.nav.services, href: localizedPath(locale, { route: "services" }) },
              { label: service.name },
            ]}
          />
          <div className="mt-8 grid items-center gap-10 lg:mt-12 lg:grid-cols-12 lg:gap-12">
            <div className="lg:col-span-6">
              <Eyebrow>{d.eyebrow}</Eyebrow>
              <Heading as="h1" size="display" className="mt-4">
                {service.summary ?? d.heroTitle}
              </Heading>
              <Lead className="mt-5 max-w-xl">{service.description ?? d.lead}</Lead>
              <div className="mt-8 flex flex-wrap gap-3">
                {/* In-page jump: plain <a> (works before hydration). */}
                <a href={`#${DIGITAL_FORM_ID}`} className={buttonClasses("primary", "lg")}>
                  {dict.common.requestQuote}
                </a>
                <ButtonLink href={contactHref} variant="secondary" size="lg">
                  {dict.sections.ctaDiscuss}
                </ButtonLink>
              </div>
              <p className="text-fg mt-5 flex max-w-xl items-start gap-2 text-sm font-medium">
                <span aria-hidden="true" className="bg-accent mt-1.5 size-2 shrink-0 rounded-full" />
                {d.quoteNote}
              </p>
            </div>
            <div className="order-first lg:order-none lg:col-span-6">
              <DigitalScene className="mx-auto w-full max-w-[17rem] sm:max-w-md lg:max-w-none" />
            </div>
          </div>
        </Container>
      </div>

      {/* ─── Services ─────────────────────────────────────────────────────── */}
      {/* Owner (2026-12-06): one compact card per service — what it is and for whom — then what
          every quote specifies, then one quote button. Phones: compact rows (icon beside the
          text). Anchors (#sites-web…) are the targets of the header menu. */}
      <Section aria-labelledby="digital-services-heading">
        <Container>
          <Heading as="h2" size="xl" id="digital-services-heading" className="type-display reveal">
            {d.servicesTitle}
          </Heading>
          <ul className="reveal-stagger mt-8 grid gap-3 sm:grid-cols-2 sm:gap-5 lg:mt-10 lg:grid-cols-3">
            {d.services.map((item, i) => {
              const detail = cx.details[i];
              return (
                <li
                  key={item.title}
                  id={detail?.id}
                  className="border-line flex scroll-mt-24 gap-4 rounded-[var(--radius-card)] border p-4 sm:flex-col sm:gap-0 sm:p-6"
                >
                  <span className="bg-cyan-50 text-accent grid size-11 shrink-0 place-items-center rounded-2xl sm:size-12">
                    <DigitalIcon index={i} className="size-5 sm:size-6" />
                  </span>
                  <div className="min-w-0 sm:mt-5">
                    <h3 className="text-fg text-base font-semibold sm:text-lg">{item.title}</h3>
                    <p className="text-fg-muted mt-1 text-sm leading-relaxed sm:mt-2 sm:text-[0.9375rem]">{item.body}</p>
                    {detail ? (
                      <p className="text-fg-muted mt-3 text-sm leading-relaxed">
                        <span className="text-fg block text-xs font-semibold">{cx.audience}</span>
                        {detail.audience}
                      </p>
                    ) : null}
                  </div>
                </li>
              );
            })}
          </ul>

          {/* What every quote specifies (development, deployment, hosting, maintenance). */}
          <div className="reveal bg-surface mt-8 rounded-[var(--radius-card)] p-5 sm:p-6 lg:mt-10">
            <h3 className="text-fg font-semibold">{cx.scopeTitle}</h3>
            <p className="text-fg-muted mt-1 text-sm">{cx.scopeLead}</p>
            <dl className="mt-5 grid gap-x-6 gap-y-4 sm:grid-cols-2 lg:grid-cols-4">
              {cx.scope.map((item, i) => (
                <div key={item.title}>
                  <dt className="text-fg flex items-baseline gap-2 text-sm font-semibold">
                    <span className="text-accent tabular-nums">{String(i + 1).padStart(2, "0")}</span>
                    {item.title}
                  </dt>
                  <dd className="text-fg-muted mt-1 text-sm leading-relaxed">{item.body}</dd>
                </div>
              ))}
            </dl>
          </div>

          {/* In-page jump: plain <a> (works before hydration). */}
          <a href={`#${DIGITAL_FORM_ID}`} className={buttonClasses("primary", "lg", "mt-8 max-sm:w-full lg:mt-10")}>
            {cx.quoteCta}
          </a>
        </Container>
      </Section>

      {/* ─── How a web project works: animated journey (same as the production one) ─── */}
      <section aria-labelledby="digital-process-heading" className="text-white" style={{ backgroundColor: JOURNEY_BG }}>
        <Container className="py-12 sm:py-16 lg:py-24">
          <h2 id="digital-process-heading" className="type-display max-w-xl text-2xl text-balance sm:text-3xl">
            {d.processTitle}
          </h2>
          <ProjectJourney steps={d.process} background={JOURNEY_BG} variant="web" className="mt-8 sm:mt-10 lg:mt-16" />
        </Container>
      </section>

      {/* ─── Web-project request form ─────────────────────────────────────── */}
      <Section id={DIGITAL_FORM_ID} aria-labelledby="digital-form-heading" className="scroll-mt-20">
        <Container className="max-w-3xl">
          <Heading as="h2" size="xl" id="digital-form-heading" className="type-display">
            {dict.digitalForm.title}
          </Heading>
          <p className="text-fg-muted mt-4 max-w-2xl leading-relaxed">{dict.digitalForm.lead}</p>
          <div className="border-line mt-10 rounded-2xl border p-5 sm:p-8">
            <BriefOrForm {...briefProps(locale, dict, "digital", pagePath, flow)}>
            <DigitalRequestForm
              locale={locale}
              sourcePath={pagePath}
              privacyHref={localizedPath(locale, { route: "privacy" })}
              trackingHref={localizedPath(locale, { route: "track" })}
              flow={flow}
              t={{ forms: dict.forms, form: dict.digitalForm, trackCta: dict.printOnDemand.trackCta }}
            />
            </BriefOrForm>
          </div>
        </Container>
      </Section>
    </>
  );
}
