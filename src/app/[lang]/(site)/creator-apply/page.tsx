import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CreatorApplyForm } from "@/components/creators/apply-form";
import { PageHeader } from "@/components/layout/page-header";
import { Container, Heading, Section } from "@/components/ui/layout";
import { CREATORS_ENABLED } from "@/config/features";
import { getDictionary, getLocale } from "@/i18n/dictionaries";
import { localizedPath } from "@/i18n/routes";
import { buildPageMetadata } from "@/lib/seo";

export async function generateMetadata(): Promise<Metadata> {
  const locale = await getLocale();
  const dict = await getDictionary(locale);
  if (!CREATORS_ENABLED) return { robots: { index: false, follow: false } };
  return buildPageMetadata({
    locale,
    route: { route: "creator-apply" },
    title: dict.creators.meta.applyTitle,
    description: dict.creators.meta.applyDescription,
  });
}

/**
 * MSLAB Creators — public application (docs/CREATOR_MARKETPLACE_AUDIT.md, Phase 1). Anyone may
 * apply; only approved creators get an account. No price or commission figure is shown here:
 * they come from MSLAB's published schedule in a later phase.
 */
export default async function CreatorApplyPage() {
  if (!CREATORS_ENABLED) notFound();
  const locale = await getLocale();
  const dict = await getDictionary(locale);
  const a = dict.creators.apply;
  const path = localizedPath(locale, { route: "creator-apply" });

  return (
    <>
      <PageHeader eyebrow={a.eyebrow} title={a.title} lead={a.lead} />
      <Section className="pt-0 sm:pt-0">
        <Container>
          <Heading as="h2" size="md">
            {a.howTitle}
          </Heading>
          <ol className="mt-6 grid gap-4 md:grid-cols-3">
            {a.steps.map((step, index) => (
              <li key={step.title} className="border-line rounded-[var(--radius-card)] border p-5">
                <span aria-hidden="true" className="text-accent font-[family-name:var(--font-geist-mono)] text-sm font-semibold">
                  {String(index + 1).padStart(2, "0")}
                </span>
                <h3 className="text-fg mt-2 font-semibold">{step.title}</h3>
                <p className="text-fg-muted mt-1.5 text-sm leading-relaxed">{step.body}</p>
              </li>
            ))}
          </ol>
        </Container>
      </Section>
      <Section tone="surface">
        <Container className="max-w-3xl">
          <Heading as="h2" size="md">
            {a.formTitle}
          </Heading>
          <p className="text-fg-muted mt-2 mb-8 text-sm">{a.formLead}</p>
          <CreatorApplyForm
            locale={locale}
            sourcePath={path}
            privacyHref={localizedPath(locale, { route: "privacy" })}
            statusHref={localizedPath(locale, { route: "creator-status" })}
            t={{ forms: dict.forms, creators: dict.creators }}
          />
          <p className="text-fg-muted mt-10 text-sm">
            {a.alreadyApproved}{" "}
            <Link href={localizedPath(locale, { route: "creator-sign-in" })} className="text-accent inline-flex min-h-11 items-center font-semibold underline-offset-4 hover:underline">
              {a.signInLink}
            </Link>
          </p>
        </Container>
      </Section>
    </>
  );
}
