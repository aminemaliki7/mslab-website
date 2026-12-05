import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { CreatorTermsForm } from "@/components/creators/terms-form";
import { StateNotice, WorkspaceShell, WorkspaceSkeleton } from "@/components/creators/workspace-shell";
import { CREATORS_ENABLED } from "@/config/features";
import { CREATOR_TERMS, CREATOR_TERMS_VERSION } from "@/content/creator-terms";
import { getCreatorAccess } from "@/features/creators/access";
import type { Locale } from "@/i18n/config";
import { getDictionary, getLocale, type Dictionary } from "@/i18n/dictionaries";
import { format } from "@/i18n/format";
import { localizedPath } from "@/i18n/routes";
import { buildPageMetadata } from "@/lib/seo";

export async function generateMetadata(): Promise<Metadata> {
  const locale = await getLocale();
  const dict = await getDictionary(locale);
  if (!CREATORS_ENABLED) return { robots: { index: false, follow: false } };
  return buildPageMetadata({
    locale,
    route: { route: "creator-terms" },
    title: dict.creators.meta.termsTitle,
    description: dict.creators.terms.lead,
    index: false,
  });
}

/** Programme terms: read-only for creators who accepted them, acceptance form otherwise. */
export default async function CreatorTermsPage() {
  if (!CREATORS_ENABLED) notFound();
  const locale = await getLocale();
  const dict = await getDictionary(locale);
  return (
    <Suspense fallback={<WorkspaceSkeleton />}>
      <TermsBody locale={locale} dict={dict} />
    </Suspense>
  );
}

async function TermsBody({ locale, dict }: { locale: Locale; dict: Dictionary }) {
  const access = await getCreatorAccess();
  if (access.state === "signed_out") redirect(localizedPath(locale, { route: "creator-sign-in" }));
  if (access.state !== "needs_terms" && access.state !== "active") redirect(localizedPath(locale, { route: "creator-workspace" }));

  const w = dict.creators.workspace;
  const tt = dict.creators.terms;
  const terms = CREATOR_TERMS[locale];
  // The published version must be the text in this build; otherwise nothing can be accepted.
  const inForce = access.currentTerms === CREATOR_TERMS_VERSION;

  return (
    <WorkspaceShell locale={locale} t={w} title={tt.title} current="terms" nav={access.state === "active"}>
      {access.state === "needs_terms" ? <p className="text-fg-muted mb-6">{tt.lead}</p> : null}
      <article className="border-line rounded-[var(--radius-card)] border p-5 sm:p-6">
        <h2 className="text-fg text-xl font-semibold">{terms.title}</h2>
        <p className="text-fg-muted mt-1 text-sm">
          {format(tt.version, { version: CREATOR_TERMS_VERSION })} · {terms.draftNotice}
        </p>
        <div className="mt-6 space-y-5">
          {terms.sections.map((section) => (
            <section key={section.title}>
              <h3 className="text-fg font-semibold">{section.title}</h3>
              <p className="text-fg mt-1.5 leading-relaxed">{section.body}</p>
            </section>
          ))}
        </div>
      </article>
      {access.state === "needs_terms" ? (
        <div className="mt-6">
          {inForce ? (
            <CreatorTermsForm locale={locale} version={CREATOR_TERMS_VERSION} t={tt} />
          ) : (
            <StateNotice title={w.states.terms_unavailable.title} body={tt.errors.terms_outdated} />
          )}
        </div>
      ) : null}
    </WorkspaceShell>
  );
}
