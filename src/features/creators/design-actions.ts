"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { CREATORS_ENABLED } from "@/config/features";
import { field } from "@/features/inquiries/form-guards";
import { creatorDb, getCreatorAccess, getMyCreator } from "./access";
import { checkDesignFile } from "./design-file";
import { designFormSchema, designSlug, isDesignProduct, type DesignChoice } from "./design-schema";
import { CREATOR_FILES_BUCKET } from "./designs";
import { notifyCreatorDesign } from "./notifications";

/**
 * MSLAB Creators — a creator sends a design (session client: Storage RLS and the RPC evaluate as
 * the creator). The file goes to the creator's own folder of the private bucket creator-files,
 * then creator_submit_design records the design, the products chosen and the design's link.
 * If recording fails, the uploaded file is removed again.
 */

export type DesignFormError = "not_allowed" | "server_error" | "rate_limited";
export type DesignState =
  | { status: "idle" }
  | { status: "sent"; title: string; code: string | null }
  | { status: "error"; fieldErrors: Record<string, string>; formError?: DesignFormError; values: { title: string; description: string } };

/** Products ticked in the form ("product" checkboxes) with their colours ("color.<product>" checkboxes). */
function readChoices(formData: FormData): DesignChoice[] {
  const keys = [...new Set(formData.getAll("product").map(String))].filter(isDesignProduct);
  return keys.map((productKey) => ({ productKey, colorIds: [...new Set(formData.getAll(`color.${productKey}`).map(String))] }));
}

export async function submitCreatorDesign(_prev: DesignState, formData: FormData): Promise<DesignState> {
  const values = { title: String(formData.get("title") ?? "").slice(0, 120), description: String(formData.get("description") ?? "").slice(0, 2000) };
  if (!CREATORS_ENABLED) return { status: "error", fieldErrors: {}, formError: "server_error", values };
  const access = await getCreatorAccess();
  if (access.state !== "active") return { status: "error", fieldErrors: {}, formError: "not_allowed", values };

  const parsed = designFormSchema.safeParse({
    title: field(formData, "title"),
    description: field(formData, "description"),
    products: readChoices(formData),
    rights: field(formData, "rights"),
  });
  const fieldErrors: Record<string, string> = {};
  if (!parsed.success) {
    for (const issue of parsed.error.issues) {
      const key = String(issue.path[0] ?? "");
      if (key && !fieldErrors[key]) fieldErrors[key] = issue.message;
    }
  }
  const file = await checkDesignFile(formData.get("file"));
  if (typeof file === "string") fieldErrors.file = file;
  if (!parsed.success || typeof file === "string") return { status: "error", fieldErrors, values };

  const creator = await getMyCreator();
  if (!creator) return { status: "error", fieldErrors: {}, formError: "not_allowed", values };

  const db = await creatorDb();
  const path = `${creator.id}/${randomUUID()}.${file.extension}`;
  const upload = await db.storage.from(CREATOR_FILES_BUCKET).upload(path, file.bytes, { contentType: file.mime, upsert: false });
  if (upload.error) {
    console.error("[creators] design upload failed", upload.error.message);
    return { status: "error", fieldErrors: {}, formError: "server_error", values };
  }

  const input = parsed.data;
  const { data, error } = await db.rpc("creator_submit_design", {
    p_title: input.title,
    p_description: input.description,
    p_slug: designSlug(input.title),
    p_file_path: path,
    p_file_name: file.name,
    p_mime_type: file.mime,
    p_size_bytes: file.size,
    p_width: file.width,
    p_height: file.height,
    p_products: input.products,
  });
  if (error) {
    await db.storage.from(CREATOR_FILES_BUCKET).remove([path]);
    if (error.message.includes("rate_limited")) return { status: "error", fieldErrors: {}, formError: "rate_limited", values };
    if (error.message.includes("invalid_color")) return { status: "error", fieldErrors: { products: "invalid_color" }, values };
    if (error.code === "42501") return { status: "error", fieldErrors: {}, formError: "not_allowed", values };
    console.error("[creators] creator_submit_design failed", error.code);
    return { status: "error", fieldErrors: {}, formError: "server_error", values };
  }

  const result = data && typeof data === "object" && !Array.isArray(data) ? (data as Record<string, unknown>) : {};
  const code = typeof result.code === "string" ? result.code : null;
  const designId = typeof result.id === "string" ? result.id : null;
  after(() => notifyCreatorDesign({ creator: creator.display_name, title: input.title, products: input.products.map((p) => p.productKey), designId }));
  revalidatePath("/[lang]/creator-studio", "page");
  revalidatePath("/[lang]/creator-workspace", "page");
  return { status: "sent", title: input.title, code };
}
