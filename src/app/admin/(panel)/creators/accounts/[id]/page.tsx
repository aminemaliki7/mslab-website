import Link from "next/link";
import { notFound } from "next/navigation";
import { CreatorStatusForm } from "@/components/admin/creator-forms";
import { AdminPageHeader, Dl, Panel, StatusBadge } from "@/components/admin/ui";
import { CREATORS_ENABLED } from "@/config/features";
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

export default async function CreatorAccountPage({ params }: PageProps<"/admin/creators/accounts/[id]">) {
  if (!CREATORS_ENABLED) notFound();
  const { can } = await requirePermission("creators.manage");
  const { lang, t } = await getAdminT();
  const dict = creatorsAdminDict(lang);
  const d = dict.accounts;
  const statuses = accountStatusLabels(lang);
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();

  const db = asCreatorsClient(await createSessionClient());
  const [{ data: creator }, { data: events }, { data: acceptances }] = await Promise.all([
    db.from("creators").select("*").eq("id", id).maybeSingle(),
    db.from("creator_account_events").select("*").eq("creator_id", id).order("created_at", { ascending: false }),
    db.from("creator_terms_acceptances").select("version, locale, accepted_at").eq("creator_id", id).order("accepted_at", { ascending: false }),
  ]);
  if (!creator) notFound();
  // The house store (MSLAB Originals) has no application.
  const application = creator.application_id
    ? await db.from("creator_applications").select("id, reference, email").eq("id", creator.application_id).maybeSingle()
    : { data: null };

  return (
    <>
      <AdminPageHeader
        title={creator.display_name}
        description={format(d.since, { date: formatAdminDateTime(creator.created_at, lang) })}
        back={{ href: "/admin/creators/accounts", label: d.title }}
        actions={<StatusBadge status={statuses[creator.status]} />}
      />
      <div className="grid gap-4 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <div className="space-y-6">
          <Panel title={d.profile}>
            <Dl
              items={[
                { label: d.displayName, value: creator.display_name },
                { label: d.slug, value: <span dir="ltr">{creator.slug ?? "—"}</span> },
                { label: d.bio, value: creator.bio ? <span className="whitespace-pre-line" dir="auto">{creator.bio}</span> : "—" },
                {
                  label: d.application,
                  value: application.data ? (
                    can("creators.applications.review") ? (
                      <Link href={`/admin/creators/applications/${application.data.id}`} className="text-accent" dir="ltr">
                        {application.data.reference}
                      </Link>
                    ) : (
                      <span dir="ltr">{application.data.reference}</span>
                    )
                  ) : (
                    "—"
                  ),
                },
                { label: dict.applications.email, value: application.data ? <span className="break-all">{application.data.email}</span> : "—" },
              ]}
            />
          </Panel>
          <Panel title={d.terms}>
            {acceptances && acceptances.length > 0 ? (
              <ul className="space-y-2 text-sm">
                {acceptances.map((a) => (
                  <li key={a.version}>
                    <span dir="ltr" className="font-medium">
                      {a.version}
                    </span>{" "}
                    · {t.locales[a.locale as "fr" | "ar" | "en"] ?? a.locale} · <span className="text-fg-muted">{formatAdminDateTime(a.accepted_at, lang)}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-fg-muted text-sm">{d.noTerms}</p>
            )}
          </Panel>
        </div>
        <div className="space-y-6">
          <Panel title={d.status}>
            {creator.status_reason ? (
              <div className="mb-4">
                <p className="text-fg-muted text-xs font-semibold">{d.currentReason}</p>
                <p className="mt-1 text-sm whitespace-pre-line" dir="auto">
                  {creator.status_reason}
                </p>
              </div>
            ) : null}
            <CreatorStatusForm id={creator.id} status={creator.status} reason={creator.status_reason} />
          </Panel>
          <Panel title={d.history}>
            <ol className="space-y-3 text-sm">
              {(events ?? []).map((event) => (
                <li key={event.id}>
                  <StatusBadge status={statuses[event.to_status]} />
                  <span className="text-fg-muted ms-2 text-xs">{formatAdminDateTime(event.created_at, lang)}</span>
                  {event.note ? (
                    <p className="text-fg-muted mt-1 text-xs whitespace-pre-line" dir="auto">
                      {event.note}
                    </p>
                  ) : null}
                </li>
              ))}
            </ol>
          </Panel>
        </div>
      </div>
    </>
  );
}
