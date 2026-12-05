import "server-only";
import { z } from "zod";
import { createSessionClient } from "@/lib/supabase/server";
import { asCreatorsClient } from "./db-types";
import { CREATOR_FILES_BUCKET } from "./designs";

/**
 * What production prints for each shop line of an order (sale_print_files, staff only): the
 * product, colour, size, quantity and the design's file in the private bucket creator-files,
 * with short-lived download / preview links. Migration 20261209100000_order_print_files.sql.
 */

const RASTER = new Set(["image/png", "image/jpeg", "image/webp"]);
/** Below this longest side a file is flagged: fine for a chest print, soft for a large print. */
export const PRINT_MIN_PIXELS = 2000;

const lineSchema = z.object({
  itemId: z.uuid(),
  position: z.number().int(),
  quantity: z.union([z.number(), z.string()]).transform(Number),
  productId: z.uuid(),
  productKey: z.string(),
  productSlug: z.string(),
  title: z.string(),
  creator: z.object({ name: z.string(), slug: z.string().nullable(), isHouse: z.boolean() }),
  color: z.object({ name: z.string(), hex: z.string().nullable() }).nullable(),
  size: z.string().nullable(),
  mockups: z.array(z.object({ view: z.string().optional(), path: z.string() }).loose()).catch([]),
  design: z
    .object({
      id: z.uuid(),
      title: z.string(),
      filePath: z.string(),
      fileName: z.string(),
      mimeType: z.string(),
      sizeBytes: z.number(),
      width: z.number().nullable(),
      height: z.number().nullable(),
    })
    .nullable(),
});

export type PrintLine = z.infer<typeof lineSchema> & { downloadUrl: string | null; previewUrl: string | null };

function extension(name: string, mime: string): string {
  const fromName = /\.([a-z0-9]{2,5})$/i.exec(name)?.[1];
  if (fromName) return fromName.toLowerCase();
  return { "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp", "image/svg+xml": "svg", "application/pdf": "pdf" }[mime] ?? "bin";
}

/** Print lines of a sale; [] for a sale without shop items (or when the caller may not read sales). */
export async function getSalePrintFiles(saleId: string, saleNumber: string): Promise<PrintLine[]> {
  const db = asCreatorsClient(await createSessionClient());
  const { data, error } = await db.rpc("sale_print_files", { p_sale: saleId });
  if (error) {
    console.error("[print-files] sale_print_files failed", error.code);
    return [];
  }
  const parsed = z.array(lineSchema).safeParse(data ?? []);
  if (!parsed.success) {
    console.error("[print-files] unexpected sale_print_files payload");
    return [];
  }
  const files = db.storage.from(CREATOR_FILES_BUCKET);
  return Promise.all(
    parsed.data.map(async (line) => {
      if (!line.design) return { ...line, downloadUrl: null, previewUrl: null };
      const { design } = line;
      const downloadName = `${saleNumber}-${line.position}-${line.productSlug}.${extension(design.fileName, design.mimeType)}`;
      const [download, preview] = await Promise.all([
        files.createSignedUrl(design.filePath, 60 * 30, { download: downloadName }),
        RASTER.has(design.mimeType) ? files.createSignedUrl(design.filePath, 60 * 30) : Promise.resolve({ data: null }),
      ]);
      return { ...line, downloadUrl: download.data?.signedUrl ?? null, previewUrl: preview.data?.signedUrl ?? null };
    }),
  );
}

export type ProductPrintFile = {
  id: string;
  slug: string;
  productKey: string;
  title: string;
  status: string;
  creator: { name: string | null; slug: string | null; isHouse: boolean };
  photoPath: string | null;
  design: { id: string; title: string; fileName: string; mimeType: string; width: number | null; height: number | null } | null;
  downloadUrl: string | null;
  previewUrl: string | null;
};

/**
 * Every product on sale (published or paused) with its photo and its design file for the admin
 * products page (staff with creators.products.review; RLS limits the rows otherwise).
 */
export async function listProductPrintFiles(): Promise<{ products: ProductPrintFile[]; error: boolean }> {
  const db = asCreatorsClient(await createSessionClient());
  const { data, error } = await db
    .from("creator_products")
    .select("id, slug, product_key, title_fr, status, creator_id, design_id, published_revision_id, published_at")
    .in("status", ["published", "paused"])
    .order("published_at", { ascending: false })
    .limit(200);
  if (error || !data) {
    if (error) console.error("[print-files] creator_products failed", error.code);
    return { products: [], error: Boolean(error) };
  }
  const ids = <T,>(values: (T | null)[]) => [...new Set(values.filter((v): v is T => v !== null))];
  const [creators, revisions, designs] = await Promise.all([
    db.from("creators").select("id, display_name, slug, is_house").in("id", ids(data.map((p) => p.creator_id))),
    db.from("creator_product_revisions").select("id, mockups").in("id", ids(data.map((p) => p.published_revision_id))),
    db.from("creator_designs").select("id, title, file_path, file_name, mime_type, width, height").in("id", ids(data.map((p) => p.design_id))),
  ]);
  const files = db.storage.from(CREATOR_FILES_BUCKET);
  const products = await Promise.all(
    data.map(async (p): Promise<ProductPrintFile> => {
      const creator = creators.data?.find((c) => c.id === p.creator_id);
      const mockups = z
        .array(z.object({ view: z.string().optional(), path: z.string() }).loose())
        .catch([])
        .parse(revisions.data?.find((r) => r.id === p.published_revision_id)?.mockups ?? []);
      const photo = mockups.find((m) => (m.view ?? "front") === "front") ?? mockups.find((m) => m.view !== "design") ?? null;
      const design = designs.data?.find((d) => d.id === p.design_id) ?? null;
      let downloadUrl: string | null = null;
      let previewUrl: string | null = null;
      if (design) {
        const [download, preview] = await Promise.all([
          files.createSignedUrl(design.file_path, 60 * 30, { download: `${p.slug}.${extension(design.file_name, design.mime_type)}` }),
          RASTER.has(design.mime_type) ? files.createSignedUrl(design.file_path, 60 * 30) : Promise.resolve({ data: null }),
        ]);
        downloadUrl = download.data?.signedUrl ?? null;
        previewUrl = preview.data?.signedUrl ?? null;
      }
      return {
        id: p.id,
        slug: p.slug,
        productKey: p.product_key,
        title: p.title_fr,
        status: p.status,
        creator: { name: creator?.display_name ?? null, slug: creator?.slug ?? null, isHouse: creator?.is_house ?? false },
        photoPath: photo?.path ?? null,
        design: design
          ? { id: design.id, title: design.title, fileName: design.file_name, mimeType: design.mime_type, width: design.width, height: design.height }
          : null,
        downloadUrl,
        previewUrl,
      };
    }),
  );
  return { products, error: false };
}
