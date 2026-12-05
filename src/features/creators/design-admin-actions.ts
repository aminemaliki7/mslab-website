"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath, updateTag } from "next/cache";
import { z } from "zod";
import { CREATORS_ENABLED } from "@/config/features";
import { failure, success, type AdminActionState } from "@/features/admin/action-state";
import { getAdminLang } from "@/features/admin/lang";
import { validateImage } from "@/features/admin/image-upload";
import { authorize } from "@/features/business/permissions";
import { createSessionClient } from "@/lib/supabase/server";
import { CATALOG_BUCKET } from "@/lib/supabase/storage";
import { creatorsAdminDict } from "./admin-dictionary";
import { asCreatorsClient } from "./db-types";
import { designAdminDict } from "./design-admin-dictionary";
import { checkDesignFile, dimensions } from "./design-file";
import { CREATOR_FILES_BUCKET } from "./designs";
import { SHOP_TAG } from "./shop";

/**
 * MSLAB Creators — staff actions on creator designs. Each checks the permission here (clear
 * message) and the SECURITY DEFINER RPC checks it again with private.can(): the RPC is the
 * boundary. Product photos go to the public catalog bucket under creators/<creator>/<design>/.
 */

const uuid = z.string().regex(/^[0-9a-f-]{36}$/i);
const reason = z.string().trim().max(1000).optional().transform((v) => (v ? v : null));

async function texts() {
  const lang = await getAdminLang();
  return { m: creatorsAdminDict(lang).messages, d: designAdminDict(lang).messages };
}

function fromRpc(error: { code?: string; message: string }, m: Awaited<ReturnType<typeof texts>>, context: string): AdminActionState {
  if (error.message.includes("reason_required")) return failure(m.m.reasonRequired, { reason: m.m.reasonRequired });
  if (error.message.includes("invalid_transition")) return failure(m.m.invalidTransition);
  if (error.message.includes("not_found")) return failure(m.m.notFound);
  if (error.code === "42501") return failure(m.m.notAllowed);
  console.error(`[creators-admin] ${context}`, error.code);
  return failure(m.m.failed);
}

function refresh(designId: string) {
  revalidatePath("/admin/creators/designs");
  revalidatePath(`/admin/creators/designs/${designId}`);
  revalidatePath("/admin/creators/products");
}

const reviewSchema = z.object({ id: uuid, action: z.enum(["start_review", "approve", "reject"]), reason });

export async function reviewCreatorDesign(_prev: AdminActionState, formData: FormData): Promise<AdminActionState> {
  const m = await texts();
  if (!CREATORS_ENABLED) return failure(m.m.disabled);
  if (!(await authorize("creators.products.review"))) return failure(m.m.notAllowed);
  const parsed = reviewSchema.safeParse({ id: formData.get("id"), action: formData.get("action"), reason: formData.get("reason") ?? undefined });
  if (!parsed.success) return failure(m.m.failed);
  const { id, action, reason: why } = parsed.data;
  if (action === "reject" && (!why || why.length < 5)) return failure(m.m.reasonRequired, { reason: m.m.reasonRequired });

  const db = asCreatorsClient(await createSessionClient());
  const { error } = await db.rpc("review_creator_design", { p_id: id, p_action: action, p_reason: why });
  if (error) return fromRpc(error, m, "review_creator_design");
  refresh(id);
  return success(action === "approve" ? m.d.approved : action === "reject" ? m.d.rejected : m.d.started);
}

const optionalText = (max: number) => z.string().trim().max(max).optional().transform((v) => (v ? v : null));
const publishSchema = z.object({
  requestId: uuid,
  titleFr: z.string().trim().min(2).max(120),
  titleAr: optionalText(120),
  titleEn: optionalText(120),
  descriptionFr: optionalText(2000),
  descriptionAr: optionalText(2000),
  descriptionEn: optionalText(2000),
  colorIds: z.array(uuid).max(20),
  sizeIds: z.array(uuid).max(20),
});

/** "design": the design alone (public preview beside the product photo, never the print file). */
const VIEWS = ["front", "back", "detail", "design"] as const;
type Mockup = { view: string; path: string; width?: number; height?: number };

function readMockups(value: unknown): Mockup[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((m) =>
    m && typeof m === "object" && typeof (m as Mockup).path === "string" && typeof (m as Mockup).view === "string" ? [m as Mockup] : [],
  );
}

/** Make (or update) the product a creator asked for: photos, titles, colours × sizes, then publish. */
export async function publishDesignProduct(_prev: AdminActionState, formData: FormData): Promise<AdminActionState> {
  const m = await texts();
  if (!CREATORS_ENABLED) return failure(m.m.disabled);
  if (!(await authorize("creators.products.review"))) return failure(m.m.notAllowed);
  const parsed = publishSchema.safeParse({
    requestId: formData.get("requestId"),
    titleFr: formData.get("titleFr"),
    titleAr: formData.get("titleAr") ?? undefined,
    titleEn: formData.get("titleEn") ?? undefined,
    descriptionFr: formData.get("descriptionFr") ?? undefined,
    descriptionAr: formData.get("descriptionAr") ?? undefined,
    descriptionEn: formData.get("descriptionEn") ?? undefined,
    colorIds: [...new Set(formData.getAll("colorIds").map(String))],
    sizeIds: [...new Set(formData.getAll("sizeIds").map(String))],
  });
  if (!parsed.success) {
    const titleIssue = parsed.error.issues.some((issue) => issue.path[0] === "titleFr");
    return titleIssue ? failure(m.d.titleRequired, { titleFr: m.d.titleRequired }) : failure(m.m.failed);
  }
  const input = parsed.data;

  const db = asCreatorsClient(await createSessionClient());
  const { data: request } = await db.from("creator_design_requests").select("id, design_id, product_key, product_id").eq("id", input.requestId).maybeSingle();
  if (!request) return failure(m.m.notFound);
  const { data: design } = await db.from("creator_designs").select("id, creator_id, status").eq("id", request.design_id).maybeSingle();
  if (!design) return failure(m.m.notFound);
  if (design.status !== "approved") return failure(m.d.approveFirst);

  // Photos already published (kept when no new photo is sent).
  let current: Mockup[] = [];
  if (request.product_id) {
    const { data: product } = await db.from("creator_products").select("published_revision_id").eq("id", request.product_id).maybeSingle();
    if (product?.published_revision_id) {
      const { data: revision } = await db.from("creator_product_revisions").select("mockups").eq("id", product.published_revision_id).maybeSingle();
      current = readMockups(revision?.mockups);
    }
  }

  const uploads: Array<{ mockup: Mockup; bytes: Uint8Array; type: string }> = [];
  for (const view of VIEWS) {
    const value = formData.get(`photo_${view}`);
    if (!(value instanceof File) || value.size === 0) continue;
    const image = await validateImage(value);
    if (typeof image === "string") return failure(m.d.badPhoto, { [`photo_${view}`]: m.d.badPhoto });
    const { width, height } = dimensions(image.bytes, image.type);
    const path = `creators/${design.creator_id}/${design.id}/${request.product_key}-${view}-${randomUUID().slice(0, 8)}.${image.extension}`;
    uploads.push({ mockup: { view, path, ...(width && height ? { width, height } : {}) }, bytes: image.bytes, type: image.type });
  }

  // New photos replace the published photo of the same view; the others are kept.
  const order = (view: string) => VIEWS.indexOf(view as (typeof VIEWS)[number]);
  const mockups = [...current.filter((c) => !uploads.some((u) => u.mockup.view === c.view)), ...uploads.map((u) => u.mockup)].sort(
    (a, b) => order(a.view) - order(b.view),
  );
  if (!mockups.some((mockup) => mockup.view === "front")) return failure(m.d.photoRequired, { photo_front: m.d.photoRequired });

  const uploaded: string[] = [];
  for (const { mockup, bytes, type } of uploads) {
    const { error } = await db.storage.from(CATALOG_BUCKET).upload(mockup.path, bytes, { contentType: type, upsert: false });
    if (error) {
      console.error("[creators-admin] photo upload failed", error.message);
      if (uploaded.length) await db.storage.from(CATALOG_BUCKET).remove(uploaded);
      return failure(m.m.failed);
    }
    uploaded.push(mockup.path);
  }

  const { error } = await db.rpc("publish_design_product", {
    p_request_id: input.requestId,
    p_title_fr: input.titleFr,
    p_title_ar: input.titleAr,
    p_title_en: input.titleEn,
    p_description_fr: input.descriptionFr,
    p_description_ar: input.descriptionAr,
    p_description_en: input.descriptionEn,
    p_mockups: mockups,
    p_color_ids: input.colorIds,
    p_size_ids: input.sizeIds,
  });
  if (error) {
    if (uploaded.length) await db.storage.from(CATALOG_BUCKET).remove(uploaded);
    return fromRpc(error, m, "publish_design_product");
  }

  updateTag(SHOP_TAG);
  refresh(design.id);
  return success(m.d.published);
}

const productStatusSchema = z.object({ id: uuid, designId: uuid, status: z.enum(["published", "paused", "removed"]) });

export async function setCreatorProductStatus(_prev: AdminActionState, formData: FormData): Promise<AdminActionState> {
  const m = await texts();
  if (!CREATORS_ENABLED) return failure(m.m.disabled);
  if (!(await authorize("creators.products.review"))) return failure(m.m.notAllowed);
  const parsed = productStatusSchema.safeParse({ id: formData.get("id"), designId: formData.get("designId"), status: formData.get("status") });
  if (!parsed.success) return failure(m.m.failed);

  const db = asCreatorsClient(await createSessionClient());
  const { error } = await db.rpc("set_creator_product_status", { p_product: parsed.data.id, p_status: parsed.data.status });
  if (error) return fromRpc(error, m, "set_creator_product_status");
  updateTag(SHOP_TAG);
  refresh(parsed.data.designId);
  return success(m.d.statusSaved);
}

const printFileSchema = z.object({ productId: uuid, saleId: uuid.optional() });

/**
 * Attach or replace the file MSLAB prints for a creator product (order page, "Fichiers à
 * imprimer"). The file is checked from its bytes, uploaded to <creator_id>/print/ in the private
 * bucket, then recorded by set_product_print_file (which creates the design of a house product).
 * The replaced file is removed when it was a staff upload (never a creator's original).
 */
export async function setProductPrintFile(_prev: AdminActionState, formData: FormData): Promise<AdminActionState> {
  const m = await texts();
  if (!CREATORS_ENABLED) return failure(m.m.disabled);
  if (!(await authorize("creators.products.review"))) return failure(m.m.notAllowed);
  const parsed = printFileSchema.safeParse({ productId: formData.get("productId"), saleId: formData.get("saleId") || undefined });
  if (!parsed.success) return failure(m.m.failed);
  const file = await checkDesignFile(formData.get("file"));
  if (typeof file === "string") return failure(m.d.badFile, { file: m.d.badFile });

  const db = asCreatorsClient(await createSessionClient());
  const { data: product } = await db.from("creator_products").select("id, creator_id, design_id").eq("id", parsed.data.productId).maybeSingle();
  if (!product) return failure(m.m.notFound);

  const path = `${product.creator_id}/print/${randomUUID()}.${file.extension}`;
  const files = db.storage.from(CREATOR_FILES_BUCKET);
  const upload = await files.upload(path, file.bytes, { contentType: file.mime, upsert: false });
  if (upload.error) {
    console.error("[creators-admin] print file upload failed", upload.error.message);
    return failure(m.m.failed);
  }
  const { data, error } = await db.rpc("set_product_print_file", {
    p_product: product.id,
    p_file_path: path,
    p_file_name: file.name,
    p_mime_type: file.mime,
    p_size_bytes: file.size,
    p_width: file.width,
    p_height: file.height,
  });
  if (error) {
    await files.remove([path]);
    return fromRpc(error, m, "set_product_print_file");
  }
  const result = z.object({ designId: uuid, previousPath: z.string().nullable() }).safeParse(data);
  const previous = result.success ? result.data.previousPath : null;
  if (previous && previous.startsWith(`${product.creator_id}/print/`)) await files.remove([previous]);

  if (result.success) refresh(result.data.designId);
  if (parsed.data.saleId) revalidatePath(`/admin/sales/orders/${parsed.data.saleId}`);
  return success(m.d.printSaved);
}
