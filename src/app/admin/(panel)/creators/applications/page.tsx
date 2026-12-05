import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { AdminPageHeader, EmptyState, FilterBar, Notice, StatusBadge, Table, Td } from "@/components/admin/ui";
import { CREATORS_ENABLED } from "@/config/features";
import { formatAdminDateTime } from "@/features/admin/dictionary";
import { getAdminT } from "@/features/admin/lang";
import { safeSearchTerm } from "@/features/admin/search";
import { requirePermission } from "@/features/business/permissions";
import { creatorsAdminDict } from "@/features/creators/admin-dictionary";
import { applicationStatusLabels } from "@/features/creators/admin-labels";
import { asCreatorsClient } from "@/features/creators/db-types";
import { createSessionClient } from "@/lib/supabase/server";

export async function generateMetadata() {
  const { lang } = await getAdminT();
  return { title: creatorsAdminDict(lang).applications.title };
}

export default async function CreatorApplicationsPage({ searchParams }: PageProps<"/admin/creators/applications">) {
  if (!CREATORS_ENABLED) notFound();
  await requirePermission("creators.applications.review");
  const { lang, t } = await getAdminT();
  const d = creatorsAdminDict(lang).applications;
  const statuses = applicationStatusLabels(lang);
  const params = await searchParams;
  const db = asCreatorsClient(await createSessionClient());

  if (typeof params.ref === "string" && /^CRE-\d{4}-\d{6}$/.test(params.ref)) {
    const { data } = await db.from("creator_applications").select("id").eq("reference", params.ref).maybeSingle();
    if (data) redirect(`/admin/creators/applications/${data.id}`);
  }

  const q = safeSearchTerm(params.q);
  const status = typeof params.status === "string" && params.status in statuses ? (params.status as keyof typeof statuses) : undefined;
  let query = db
    .from("creator_applications")
    .select("id, reference, full_name, email, city, status, created_at")
    .order("created_at", { ascending: false })
    .limit(100);
  if (status) query = query.eq("status", status);
  if (q) query = query.or(`reference.ilike.%${q}%,full_name.ilike.%${q}%,email.ilike.%${q}%`);
  const { data, error } = await query;

  return (
    <>
      <AdminPageHeader title={d.title} description={d.description} />
      <FilterBar
        action="/admin/creators/applications"
        q={q}
        status={status}
        statuses={statuses}
        labels={{ search: t.common.search, placeholder: d.searchPlaceholder, status: t.common.status, allStatuses: t.common.allStatuses, submit: t.common.filter }}
      />
      {error ? <Notice tone="danger">{t.common.loadError}</Notice> : null}
      {data && data.length > 0 ? (
        <Table head={[d.colApplicant, t.common.status, d.colReceived]}>
          {data.map((a) => (
            <tr key={a.id}>
              <Td>
                <Link href={`/admin/creators/applications/${a.id}`} className="hover:text-accent text-base font-medium underline-offset-4 hover:underline md:text-sm">
                  {a.full_name}
                </Link>
                <p className="text-fg-muted text-xs break-all">{a.email}</p>
                <p className="text-fg-muted font-[family-name:var(--font-geist-mono)] text-xs" dir="ltr">
                  {a.reference}
                </p>
              </Td>
              <Td label={t.common.status}>
                <StatusBadge status={statuses[a.status]} />
              </Td>
              <Td label={d.colReceived} className="text-fg-muted whitespace-nowrap">
                {formatAdminDateTime(a.created_at, lang)}
              </Td>
            </tr>
          ))}
        </Table>
      ) : (
        <EmptyState>{q || status ? t.common.noMatch : d.empty}</EmptyState>
      )}
    </>
  );
}
