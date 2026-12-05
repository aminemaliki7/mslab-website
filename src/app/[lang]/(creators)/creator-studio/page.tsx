import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { WorkspaceShell, WorkspaceSkeleton } from "@/components/creators/workspace-shell";
import { CREATORS_ENABLED } from "@/config/features";
import { requireActiveCreator } from "@/features/creators/access";
import type { Locale } from "@/i18n/config";
import { getDictionary, getLocale, type Dictionary } from "@/i18n/dictionaries";
import { buildPageMetadata } from "@/lib/seo";

export async function generateMetadata(): Promise<Metadata> {
  const locale = await getLocale();
  const dict = await getDictionary(locale);
  if (!CREATORS_ENABLED) return { robots: { index: false, follow: false } };
  return buildPageMetadata({
    locale,
    route: { route: "creator-studio" },
    title: dict.creators.meta.studioTitle,
    description: dict.creators.studio.lead,
    index: false,
  });
}

/** Creator studio gate (Phase 1): active creators only; product creation arrives in Phase 2. */
export default async function CreatorStudioPage() {
  if (!CREATORS_ENABLED) notFound();
  const locale = await getLocale();
  const dict = await getDictionary(locale);
  return (
    <Suspense fallback={<WorkspaceSkeleton />}>
      <StudioBody locale={locale} dict={dict} />
    </Suspense>
  );
}

async function StudioBody({ locale, dict }: { locale: Locale; dict: Dictionary }) {
  await requireActiveCreator(locale);
  const w = dict.creators.workspace;
  return (
    <WorkspaceShell locale={locale} t={w} title={dict.creators.studio.title} current="studio">
      <p className="border-line text-fg rounded-[var(--radius-card)] border border-dashed p-5 leading-relaxed">{dict.creators.studio.lead}</p>
    </WorkspaceShell>
  );
}
