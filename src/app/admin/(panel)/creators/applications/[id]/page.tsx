import Link from "next/link";
import { notFound } from "next/navigation";
import { CreatorReviewForms } from "@/components/admin/creator-forms";
import { AdminPageHeader, Dl, Panel, StatusBadge } from "@/components/admin/ui";
import { CREATORS_ENABLED } from "@/config/features";
import { formatAdminDateTime } from "@/features/admin/dictionary";
import { getAdminT } from "@/features/admin/lang";
import { requirePermission } from "@/features/business/permissions";
import { creatorsAdminDict } from "@/features/creators/admin-dictionary";
import { applicationStatusLabels } from "@/features/creators/admin-labels";
import { asCreatorsClient } from "@/features/creators/db-types";
import { format } from "@/i18n/format";
import { createSessionClient } from "@/lib/supabase/server";

export async function generateMetadata() {
  const { lang } = await getAdminT();
  return { title: creatorsAdminDict(lang).applications.title };
}

function links(value: unknown): Array<{ network: string; url: string }> {
  if (!Array.isArray(value)) return [];
  return value.flatMap((item) =>
    item && typeof item === "object" && typeof item.network === "string" && typeof item.url === "string" ? [{ network: item.network, url: item.url }] : [],
  );
}

/** Only https links are rendered as links (the database already enforces it; defence in depth). */
function SafeLink({ url, label }: { url: string; label?: string }) {
  if (!/^https:\/\//i.test(url)) return <span dir="ltr">{url}</span>;
  return (
    <a href={url} target="_blank" rel="noopener noreferrer nofollow" className="text-accent break-all" dir="ltr">
      {label ? `${label} — ` : ""}
      {url}
    </a>
  );
}

export default async function CreatorApplicationPage({ params }: PageProps<"/admin/creators/applications/[id]">) {
  if (!CREATORS_ENABLED) notFound();
  const { can } = await requirePermission("creators.applications.review");
  const { lang, t } = await getAdminT();
  const dict = creatorsAdminDict(lang);
  const d = dict.applications;
  const statuses = applicationStatusLabels(lang);
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();

  const db = asCreatorsClient(await createSessionClient());
  const [{ data: app }, { data: events }, { data: creator }] = await Promise.all([
    db.from("creator_applications").select("*").eq("id", id).maybeSingle(),
    db.from("creator_application_events").select("*").eq("application_id", id).order("created_at", { ascending: false }),
    db.from("creators").select("id").eq("application_id", id).maybeSingle(),
  ]);
  if (!app) notFound();

  return (
    <>
      <AdminPageHeader
        title={app.full_name}
        description={format(d.received, { ref: app.reference, date: formatAdminDateTime(app.created_at, lang) })}
        back={{ href: "/admin/creators/applications", label: d.title }}
        actions={<StatusBadge status={statuses[app.status]} />}
      />
      <div className="grid gap-4 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <div className="space-y-6">
          <Panel title={d.presentation}>
            <p className="leading-relaxed whitespace-pre-line" dir="auto">
              {app.description}
            </p>
          </Panel>
          <Panel title={d.links}>
            <ul className="space-y-2 text-sm">
              {links(app.social_links).map((link, index) => (
                <li key={`s-${index}`}>
                  <SafeLink url={link.url} label={link.network} />
                </li>
              ))}
              {app.portfolio_urls.map((url, index) => (
                <li key={`p-${index}`}>
                  <SafeLink url={url} />
                </li>
              ))}
            </ul>
          </Panel>
          <Panel title={d.contact}>
            <Dl
              items={[
                { label: d.email, value: <a href={`mailto:${app.email}`} className="text-accent break-all">{app.email}</a> },
                { label: d.phone, value: <a href={`tel:${app.phone}`} className="text-accent" dir="ltr">{app.phone}</a> },
                { label: d.city, value: app.city ?? "—" },
                { label: d.language, value: t.locales[app.locale as "fr" | "ar" | "en"] ?? app.locale },
              ]}
            />
          </Panel>
        </div>
        <div className="space-y-6">
          <Panel title={d.decision}>
            {app.reviewed_at ? <p className="text-fg-muted mb-4 text-sm">{format(d.reviewedOn, { date: formatAdminDateTime(app.reviewed_at, lang) })}</p> : null}
            {app.status === "rejected" && app.rejection_reason ? (
              <div className="mb-4">
                <p className="text-fg-muted text-xs font-semibold">{d.rejectionReason}</p>
                <p className="mt-1 text-sm whitespace-pre-line" dir="auto">
                  {app.rejection_reason}
                </p>
              </div>
            ) : null}
            <CreatorReviewForms id={app.id} status={app.status} />
          </Panel>
          {app.status === "approved" ? (
            <Panel title={d.account}>
              {creator && can("creators.manage") ? (
                <Link href={`/admin/creators/accounts/${creator.id}`} className="text-accent text-sm font-semibold underline-offset-4 hover:underline">
                  {d.accountOpen}
                </Link>
              ) : (
                <p className="text-fg-muted text-sm">{creator ? dict.accounts.title : d.noAccount}</p>
              )}
            </Panel>
          ) : null}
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
