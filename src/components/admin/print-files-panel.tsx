import { buttonClasses } from "@/components/admin/button";
import { PrintFileForm } from "@/components/admin/creator-design-forms";
import { Panel } from "@/components/admin/ui";
import type { AdminLang } from "@/features/admin/dictionary";
import { designAdminDict } from "@/features/creators/design-admin-dictionary";
import { PRINT_MIN_PIXELS, type PrintLine } from "@/features/creators/print-files";
import { format } from "@/i18n/format";
import { catalogImageUrl } from "@/lib/supabase/storage";

/**
 * "Fichiers à imprimer" on a shop order: for each line, what to make (product, colour, size,
 * quantity) and the exact file to print, downloadable under a name tied to the order line.
 * Staff who can manage designs attach or replace the file here.
 */
export function PrintFilesPanel({
  lines,
  saleId,
  lang,
  canUpload,
}: {
  lines: PrintLine[];
  saleId: string;
  lang: AdminLang;
  canUpload: boolean;
}) {
  if (lines.length === 0) return null;
  const p = designAdminDict(lang).print;
  return (
    <Panel title={p.title} description={p.hint} id="print-files">
      <ul className="divide-line divide-y">
        {lines.map((line) => {
          const mockup = (line.mockups.find((m) => (m.view ?? "front") === "front") ?? line.mockups.find((m) => m.view !== "design"))?.path;
          const { design } = line;
          const longest = design ? Math.max(design.width ?? 0, design.height ?? 0) : 0;
          const lowRes = design !== null && longest > 0 && longest < PRINT_MIN_PIXELS;
          return (
            <li key={line.itemId} className="grid gap-4 py-4 first:pt-0 last:pb-0 sm:grid-cols-[7rem_minmax(0,1fr)]">
              <div className="flex gap-2 sm:flex-col">
                {mockup ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={catalogImageUrl(mockup)} alt="" className="bg-surface aspect-square w-24 rounded-lg object-cover sm:w-full" />
                ) : null}
                {line.previewUrl ? (
                  <a href={line.previewUrl} target="_blank" rel="noreferrer" className="bg-surface block aspect-square w-24 overflow-hidden rounded-lg sm:w-full">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={line.previewUrl} alt={design?.title ?? ""} className="size-full object-contain" />
                  </a>
                ) : null}
              </div>
              <div className="min-w-0 space-y-3">
                <div>
                  <p className="font-semibold" dir="auto">
                    {line.position}. {line.title}
                  </p>
                  <p className="text-fg-muted text-xs" dir="auto">{line.creator.name}</p>
                </div>
                <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
                  <dt className="text-fg-muted">{p.color}</dt>
                  <dd className="flex items-center gap-2">
                    {line.color?.hex ? <span aria-hidden="true" className="border-line size-4 shrink-0 rounded-full border" style={{ backgroundColor: line.color.hex }} /> : null}
                    {line.color?.name ?? "—"}
                  </dd>
                  <dt className="text-fg-muted">{p.size}</dt>
                  <dd>{line.size ?? "—"}</dd>
                  <dt className="text-fg-muted">{p.quantity}</dt>
                  <dd className="font-semibold tabular-nums" dir="ltr">{line.quantity}</dd>
                </dl>
                {design && line.downloadUrl ? (
                  <div className="space-y-1">
                    <a href={line.downloadUrl} className={buttonClasses("primary", "md", "inline-flex items-center gap-2")}>
                      {p.download}
                    </a>
                    <p className="text-fg-muted text-xs" dir="ltr">
                      {design.fileName} · {design.mimeType}
                      {design.width && design.height ? ` · ${design.width} × ${design.height} px` : ""}
                    </p>
                    {lowRes ? <p className="text-warning text-xs font-medium">{format(p.lowRes, { w: String(design.width), h: String(design.height) })}</p> : null}
                  </div>
                ) : (
                  <p className="text-danger text-sm font-medium">{p.missing}</p>
                )}
                {canUpload ? (
                  <details open={!design} className="border-line rounded-[var(--radius-control)] border p-3">
                    <summary className="cursor-pointer text-sm font-medium">{design ? p.replace : p.add}</summary>
                    <div className="mt-3">
                      <PrintFileForm productId={line.productId} saleId={saleId} hasFile={Boolean(design)} />
                    </div>
                  </details>
                ) : !design ? (
                  <p className="text-fg-muted text-xs">{p.askReviewer}</p>
                ) : null}
              </div>
            </li>
          );
        })}
      </ul>
    </Panel>
  );
}
