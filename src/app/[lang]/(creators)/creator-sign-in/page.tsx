import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CreatorSignInForm } from "@/components/creators/sign-in-form";
import { PageHeader } from "@/components/layout/page-header";
import { Container, Section } from "@/components/ui/layout";
import { CREATORS_ENABLED, CREATOR_SIGN_IN_ENABLED } from "@/config/features";
import { getDictionary, getLocale } from "@/i18n/dictionaries";
import { localizedPath } from "@/i18n/routes";
import { buildPageMetadata } from "@/lib/seo";

export async function generateMetadata(): Promise<Metadata> {
  const locale = await getLocale();
  const dict = await getDictionary(locale);
  if (!CREATORS_ENABLED || !CREATOR_SIGN_IN_ENABLED) return { robots: { index: false, follow: false } };
  return buildPageMetadata({
    locale,
    route: { route: "creator-sign-in" },
    title: dict.creators.meta.signInTitle,
    description: dict.creators.signIn.lead,
    index: false,
  });
}

/** Creator sign-in with a one-time e-mail code (approved creators only; same answer for any address). */
export default async function CreatorSignInPage() {
  if (!CREATORS_ENABLED || !CREATOR_SIGN_IN_ENABLED) notFound();
  const locale = await getLocale();
  const dict = await getDictionary(locale);
  const s = dict.creators.signIn;
  return (
    <>
      <PageHeader title={s.title} lead={s.lead} />
      <Section className="pt-0 sm:pt-0 lg:pt-0">
        <Container className="max-w-xl">
          <CreatorSignInForm locale={locale} t={{ forms: dict.forms, creators: dict.creators }} />
          <p className="text-fg-muted mt-8 text-sm">
            {s.notCreator}{" "}
            {/* Straight to the application form (#candidature on the apply page), not its intro. */}
            <Link href={`${localizedPath(locale, { route: "creator-apply" })}#candidature`} className="text-accent inline-flex min-h-11 items-center font-semibold underline-offset-4 hover:underline">
              {s.applyLink}
            </Link>
          </p>
        </Container>
      </Section>
    </>
  );
}
