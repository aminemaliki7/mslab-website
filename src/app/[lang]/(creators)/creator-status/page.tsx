import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { CreatorStatusForm } from "@/components/creators/status-form";
import { ChecklistIllustration } from "@/components/illustrations";
import { PageHeader } from "@/components/layout/page-header";
import { Container, Section } from "@/components/ui/layout";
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
    route: { route: "creator-status" },
    title: dict.creators.meta.statusTitle,
    description: dict.creators.meta.statusDescription,
    index: false,
  });
}

/** Creator application status: reference + e-mail (throttled lookup, no account). */
export default async function CreatorStatusPage() {
  if (!CREATORS_ENABLED) notFound();
  const locale = await getLocale();
  const dict = await getDictionary(locale);
  return (
    <>
      <PageHeader title={dict.creators.status.title} lead={dict.creators.status.lead} illustration={<ChecklistIllustration />} />
      <Section>
        <Container className="max-w-3xl">
          <CreatorStatusForm
            locale={locale}
            t={{ forms: dict.forms, creators: dict.creators }}
            signInHref={localizedPath(locale, { route: "creator-sign-in" })}
            applyHref={`${localizedPath(locale, { route: "creator-apply" })}#candidature`}
          />
        </Container>
      </Section>
    </>
  );
}
