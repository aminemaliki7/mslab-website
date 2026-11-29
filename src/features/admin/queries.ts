import "server-only";
import { createSessionClient } from "@/lib/supabase/server";

/** Category options for selects, indented by depth ("Parent › Enfant"). */
export async function categoryOptions(excludeId?: string) {
  const db = await createSessionClient();
  const { data } = await db.from("categories").select("id, name_fr, parent_id").order("sort_order").order("name_fr");
  const rows = data ?? [];
  const byId = new Map(rows.map((r) => [r.id, r]));
  return rows
    .filter((r) => r.id !== excludeId)
    .map((r) => {
      const parent = r.parent_id ? byId.get(r.parent_id) : undefined;
      return { id: r.id, label: parent ? `${parent.name_fr} › ${r.name_fr}` : r.name_fr, parentId: r.parent_id };
    })
    .sort((a, b) => a.label.localeCompare(b.label, "fr"));
}

/** Unhandled website requests and messages (sidebar badges, dashboard). RLS limits what is counted. */
export async function newInboxCounts(): Promise<{ requests: number; messages: number }> {
  const db = await createSessionClient();
  const [requests, messages] = await Promise.all([
    db.from("quotation_requests").select("id", { count: "exact", head: true }).eq("status", "new"),
    db.from("inquiries").select("id", { count: "exact", head: true }).eq("status", "new"),
  ]);
  return { requests: requests.count ?? 0, messages: messages.count ?? 0 };
}

/** The signed-in member's main role key (administrator › gerant › associate › other). */
export async function myMainRole(staffId: string): Promise<"administrator" | "gerant" | "associate" | "member"> {
  const db = await createSessionClient();
  const { data } = await db.from("staff_roles").select("roles(key)").eq("staff_id", staffId);
  const keys = new Set((data ?? []).map((r) => r.roles?.key).filter((k): k is string => Boolean(k)));
  if (keys.has("administrator")) return "administrator";
  if (keys.has("gerant")) return "gerant";
  if (keys.has("associate")) return "associate";
  return "member";
}

/** Latest website requests and messages (dashboard panels). */
export async function recentInbox(limit = 5) {
  const db = await createSessionClient();
  const [requests, messages] = await Promise.all([
    db.from("quotation_requests").select("id, reference, full_name, company_name, status, created_at").order("created_at", { ascending: false }).limit(limit),
    db.from("inquiries").select("id, reference, full_name, subject, status, created_at").order("created_at", { ascending: false }).limit(limit),
  ]);
  return { requests: requests.data ?? [], messages: messages.data ?? [] };
}

/** Global search in website requests and messages (RLS limits rows to what the member may read). */
export async function searchInbox(term: string) {
  const db = await createSessionClient();
  const like = `%${term}%`;
  const [requests, messages] = await Promise.all([
    db.from("quotation_requests").select("id, reference, full_name, company_name, status, created_at").or(`reference.ilike.${like},full_name.ilike.${like},company_name.ilike.${like},email.ilike.${like}`).order("created_at", { ascending: false }).limit(8),
    db.from("inquiries").select("id, reference, full_name, subject, status, created_at").or(`reference.ilike.${like},full_name.ilike.${like},subject.ilike.${like},email.ilike.${like}`).order("created_at", { ascending: false }).limit(8),
  ]);
  return { requests: requests.data ?? [], messages: messages.data ?? [] };
}

/** Recent audit rows (Phase 0 recent_activity RPC: audit.read required, else an error). */
export async function recentActivityLog({ before, actor }: { before?: string; actor?: string }) {
  const db = await createSessionClient();
  const { data, error } = await db.rpc("recent_activity", { p_limit: 50, p_before: before, p_actor: actor });
  return { data: data ?? [], error };
}

/** Document numbering (document_sequences + last counter of the current year). */
export async function documentNumbering(docType: string, year: number) {
  const db = await createSessionClient();
  const [{ data: seq, error }, { data: counter }] = await Promise.all([
    db.from("document_sequences").select("*").eq("doc_type", docType).maybeSingle(),
    db.from("document_counters").select("last_value, period").eq("doc_type", docType).in("period", [year, 0]).order("period", { ascending: false }).limit(1).maybeSingle(),
  ]);
  return { seq, counter, error };
}
