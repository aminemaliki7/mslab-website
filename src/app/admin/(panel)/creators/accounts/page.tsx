import Link from "next/link";
import { notFound } from "next/navigation";
import { PublishCreatorTermsButton } from "@/components/admin/creator-forms";
import { AdminPageHeader, EmptyState, Notice, Panel, StatusBadge, Table, Td } from "@/components/admin/ui";
import { CREATORS_ENABLED } from "@/config/features";
import { CREATOR_TERMS_VERSION } from "@/content/creator-terms";
import { formatAdminDateTime } from "@/features/admin/dictionary";
import { getAdminT } from "@/features/admin/lang";
import { requirePermission } from "@/features/business/permissions";
import { creatorsAdminDict } from "@/features/creators/admin-dictionary";
import { accountStatusLabels } from "@/features/creators/admin-labels";
import { asCreatorsClient } from "@/features/creators/db-types";
import { format } from "@/i18n/format";
import { createSessionClient } from "@/lib/supabase/server";

export async function generateMetadata() {
  const { lang } = await getAdminT();
  return { title: creatorsAdminDict(lang).accounts.title };
}

export default async function CreatorAccountsPage() {
  if (!CREATORS_ENABLED) notFound();
  await requirePermission("creators.manage");
  const { lang, t } = await getAdminT();
  const dict = creatorsAdminDict(lang);
  const d = dict.accounts;
  const statuses = accountStatusLabels(lang);
  const db = asCreatorsClient(await createSessionClient());

  const [{ data, error }, { data: current }] = await Promise.all([
    db.from("creators").select("id, display_name, slug, status, created_at").order("created_at", { ascending: false }).limit(200),
    db.from("creator_terms_versions").select("version, published_at").eq("is_current", true).maybeSingle(),
  ]);
  const upToDate = current?.version === CREATOR_TERMS_VERSION;

  return (
    <>
      <AdminPageHeader title={d.title} description={d.description} />
      <Panel title={dict.termsPanel.title} description={format(dict.termsPanel.description, { version: CREATOR_TERMS_VERSION })} className="mb-6">
        <p className="text-fg text-sm">{current ? format(dict.termsPanel.current, { version: current.version }) : dict.termsPanel.none}</p>
        <div className="mt-4">
          {upToDate ? <p className="text-success text-sm font-medium">{dict.termsPanel.upToDate}</p> : <PublishCreatorTermsButton version={CREATOR_TERMS_VERSION} />}
        </div>
      </Panel>
      {error ? <Notice tone="danger">{t.common.loadError}</Notice> : null}
      {data && data.length > 0 ? (
        <Table head={[d.colCreator, d.colStore, t.common.status, d.colSince]}>
          {data.map((c) => (
            <tr key={c.id}>
              <Td>
                <Link href={`/admin/creators/accounts/${c.id}`} className="hover:text-accent text-base font-medium underline-offset-4 hover:underline md:text-sm">
                  {c.display_name}
                </Link>
              </Td>
              <Td label={d.colStore}>
                <span dir="ltr" className="font-[family-name:var(--font-geist-mono)] text-xs">
                  {c.slug ?? "—"}
                </span>
              </Td>
              <Td label={t.common.status}>
                <StatusBadge status={statuses[c.status]} />
              </Td>
              <Td label={d.colSince} className="text-fg-muted whitespace-nowrap">
                {formatAdminDateTime(c.created_at, lang)}
              </Td>
            </tr>
          ))}
        </Table>
      ) : (
        <EmptyState>{d.empty}</EmptyState>
      )}
    </>
  );
}
