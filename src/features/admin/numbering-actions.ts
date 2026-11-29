"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import { fromDb, fromZod, success, type AdminActionState } from "@/features/admin/action-state";
import { notAllowed } from "@/features/business/errors";
import { authorize } from "@/features/business/permissions";
import { formFields } from "@/features/business/schemas";
import { createSessionClient } from "@/lib/supabase/server";

/**
 * Document numbering (ADR-029). Only the sale sequence is editable — it is the only document type
 * in use. Gapless numbering stays guaranteed by private.next_document_number(); the prefix and
 * padding only change the format of the next numbers. RLS: settings.company.manage.
 */
const numberingSchema = z.object({
  doc_type: z.literal("sale"),
  prefix: z
    .string()
    .trim()
    .transform((v) => v.toUpperCase())
    .pipe(z.string().regex(/^[A-Z0-9]{1,10}$/, "Lettres majuscules et chiffres, 10 caractères au plus.")),
  padding: z.coerce.number().int().min(3).max(8),
  yearly_reset: z.enum(["on"]).optional(),
});

export async function saveNumbering(_prev: AdminActionState, formData: FormData): Promise<AdminActionState> {
  if (!(await authorize("settings.company.manage"))) return notAllowed();
  const parsed = numberingSchema.safeParse(formFields(formData));
  if (!parsed.success) return fromZod(parsed.error);
  const { doc_type, prefix, padding, yearly_reset } = parsed.data;
  const db = await createSessionClient();
  const { error } = await db.from("document_sequences").update({ prefix, padding, yearly_reset: yearly_reset === "on" }).eq("doc_type", doc_type);
  if (error) return fromDb(error, "save numbering");
  refresh();
  return success("Numérotation enregistrée.");
}
