"use server";

import { z } from "zod";
import { createSessionClient } from "@/lib/supabase/server";
import { requireAdmin } from "./auth";

/**
 * "Seen" side effects (owner request 2026-11-29): opening something clears its notifications, and
 * opening a new website request / message moves it forward on its own:
 *  - quote request "new" → "in_review" (en cours d'examen),
 *  - contact message "new" → "read".
 * Called from the browser once the page is actually displayed (<MarkSeen>), never during
 * rendering or link prefetching. Notifications: only the member's own unread ones, through the
 * mark_notifications_read RPC (recipient = auth.uid()). Status changes go through RLS like the
 * manual buttons; a member without the right simply sees no change.
 */

const KINDS = ["quotation_request", "inquiry", "sale", "task", "daily_report", "product"] as const;
export type SeenKind = (typeof KINDS)[number];

const seenSchema = z.object({ kind: z.enum(KINDS), id: z.uuid().nullable() });

/** Returns true when something changed (the page then refreshes its badge and counters). */
export async function markSeen(kind: SeenKind, id: string | null): Promise<boolean> {
  await requireAdmin();
  const parsed = seenSchema.safeParse({ kind, id });
  if (!parsed.success) return false;
  const db = await createSessionClient();
  let changed = false;

  // The member's unread notifications about this record (or, without an id, of this kind).
  let query = db.from("notifications").select("id").eq("entity_type", parsed.data.kind).is("read_at", null).limit(200);
  if (parsed.data.id) query = query.eq("entity_id", parsed.data.id);
  const { data: unread } = await query;
  if (unread && unread.length > 0) {
    const { data: count } = await db.rpc("mark_notifications_read", { p_ids: unread.map((n) => n.id) });
    changed = (count ?? 0) > 0;
  }

  if (parsed.data.id && parsed.data.kind === "quotation_request") {
    const { data } = await db.from("quotation_requests").update({ status: "in_review" }).eq("id", parsed.data.id).eq("status", "new").select("id");
    if (data && data.length > 0) changed = true;
  }
  if (parsed.data.id && parsed.data.kind === "inquiry") {
    const { data } = await db
      .from("inquiries")
      .update({ status: "read", read_at: new Date().toISOString() })
      .eq("id", parsed.data.id)
      .eq("status", "new")
      .select("id");
    if (data && data.length > 0) changed = true;
  }
  return changed;
}

/** One notification clicked in the list: it leaves the list (marked read). */
export async function markNotificationRead(id: string): Promise<boolean> {
  await requireAdmin();
  if (!z.uuid().safeParse(id).success) return false;
  const { data } = await (await createSessionClient()).rpc("mark_notifications_read", { p_ids: [id] });
  return (data ?? 0) > 0;
}
