import Link from "next/link";
import { notFound } from "next/navigation";
import { AdminPageHeader, EmptyState, FilterBar, Notice, StatusBadge, Table, Td } from "@/components/admin/ui";
import { CREATORS_ENABLED } from "@/config/features";
import { formatAdminDateTime } from "@/features/admin/dictionary";
import { getAdminT } from "@/features/admin/lang";
import { safeSearchTerm } from "@/features/admin/search";
import { requirePermission } from "@/features/business/permissions";
import { designStatusLabels } from "@/features/creators/admin-labels";
import { asCreatorsClient } from "@/features/creators/db-types";
import { designAdminDict } from "@/features/creators/design-admin-dictionary";
import { getDictionary } from "@/i18n/dictionaries";
import { createSessionClient } from "@/lib/supabase/server";

export async function generateMetadata() {
  const { lang } = await getAdminT();
  return { title: designAdminDict(lang).title };
}

export default async function CreatorDesignsPage({ searchParams }: PageProps<"/admin/creators/designs">) {
  if (!CREATORS_ENABLED) notFound();
  await requirePermission("creators.products.review");
  const { lang, t } = await getAdminT();
  const d = designAdminDict(lang);
  const statuses = designStatusLabels(lang);
  const productNames = (await getDictionary(lang)).printOnDemand.studio.products;
  const params = await searchParams;
  const db = asCreatorsClient(await createSessionClient());

  const q = safeSearchTerm(params.q);
  const status = typeof params.status === "string" && params.status in statuses ? (params.status as keyof typeof statuses) : undefined;
  let query = db.from("creator_designs").select("id, creator_id, title, status, created_at").order("created_at", { ascending: false }).limit(100);
  if (status) query = query.eq("status", status);
  if (q) query = query.ilike("title", `%${q}%`);
  const { data, error } = await query;
  const designs = data ?? [];

  const [creators, requests] = designs.length
    ? await Promise.all([
        db.from("creators").select("id, display_name").in("id", [...new Set(designs.map((x) => x.creator_id))]),
        db.from("creator_design_requests").select("design_id, product_key, product_id").in("design_id", designs.map((x) => x.id)),
      ])
    : [{ data: [] }, { data: [] }];
  const creatorName = (id: string) => creators.data?.find((c) => c.id === id)?.display_name ?? "—";
  const productsOf = (id: string) => (requests.data ?? []).filter((r) => r.design_id === id);

  return (
    <>
      <AdminPageHeader title={d.title} description={d.description} />
      <FilterBar
        action="/admin/creators/designs"
        q={q}
        status={status}
        statuses={statuses}
        labels={{ search: t.common.search, placeholder: d.searchPlaceholder, status: t.common.status, allStatuses: t.common.allStatuses, submit: t.common.filter }}
      />
      {error ? <Notice tone="danger">{t.common.loadError}</Notice> : null}
      {designs.length > 0 ? (
        <Table head={[d.colDesign, d.colCreator, d.colProducts, t.common.status, d.colSent]}>
          {designs.map((design) => (
            <tr key={design.id}>
              <Td>
                <Link href={`/admin/creators/designs/${design.id}`} className="hover:text-accent text-base font-medium underline-offset-4 hover:underline md:text-sm" dir="auto">
                  {design.title}
                </Link>
              </Td>
              <Td label={d.colCreator}>{creatorName(design.creator_id)}</Td>
              <Td label={d.colProducts}>
                {productsOf(design.id)
                  .map((r) => `${productNames[r.product_key as keyof typeof productNames] ?? r.product_key}${r.product_id ? " ✓" : ""}`)
                  .join(", ")}
              </Td>
              <Td label={t.common.status}>
                <StatusBadge status={statuses[design.status]} />
              </Td>
              <Td label={d.colSent} className="text-fg-muted whitespace-nowrap">
                {formatAdminDateTime(design.created_at, lang)}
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
