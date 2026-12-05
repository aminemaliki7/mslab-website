"use client";

import { ActionButton, AdminForm } from "@/components/admin/admin-form";
import { Checkbox, Field, Input, Textarea } from "@/components/ui/form";
import { publishDesignProduct, reviewCreatorDesign, setCreatorProductStatus, setProductPrintFile } from "@/features/creators/design-admin-actions";
import { designAdminDict } from "@/features/creators/design-admin-dictionary";
import type { CreatorDesignStatus } from "@/features/creators/db-types";
import { useAdminT } from "./admin-i18n";

/** Decision on a creator design: review → accept (confirm) or decline (reason shown to the creator). */
export function DesignReviewForms({ id, status }: { id: string; status: CreatorDesignStatus }) {
  const { lang } = useAdminT();
  const d = designAdminDict(lang);
  if (status === "approved" || status === "rejected") return null;
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap gap-3">
        {status === "submitted" ? <ActionButton action={reviewCreatorDesign} label={d.startReview} hidden={{ id, action: "start_review" }} /> : null}
        <ActionButton action={reviewCreatorDesign} label={d.approve} variant="primary" confirm={d.approveConfirm} hidden={{ id, action: "approve" }} />
      </div>
      <AdminForm action={reviewCreatorDesign} submitLabel={d.reject} submitVariant="secondary">
        {(state) => (
          <>
            <input type="hidden" name="id" value={id} />
            <input type="hidden" name="action" value="reject" />
            <Field id={`reason-${id}`} label={d.reason} hint={d.reasonHint} error={state.fieldErrors.reason}>
              {(p) => <Textarea {...p} name="reason" rows={4} maxLength={1000} dir="auto" />}
            </Field>
          </>
        )}
      </AdminForm>
    </div>
  );
}

type Option = { id: string; name: string; hex: string | null };

export type PublishDefaults = {
  titleFr: string;
  titleAr: string;
  titleEn: string;
  descriptionFr: string;
  descriptionAr: string;
  descriptionEn: string;
  colorIds: string[];
  sizeIds: string[];
};

/** Make (or update) one requested product: photos, titles, colours and sizes sold, then publish. */
export function PublishProductForm({
  requestId,
  existing,
  colors,
  sizes,
  defaults,
}: {
  requestId: string;
  existing: boolean;
  colors: Option[];
  sizes: Option[];
  defaults: PublishDefaults;
}) {
  const { lang } = useAdminT();
  const d = designAdminDict(lang);
  const id = (name: string) => `${name}-${requestId}`;
  return (
    <AdminForm action={publishDesignProduct} submitLabel={existing ? d.update : d.make}>
      {(state) => (
        <div className="space-y-5">
          <input type="hidden" name="requestId" value={requestId} />
          <fieldset className="space-y-3">
            <legend className="text-fg text-sm font-semibold">{d.photos}</legend>
            <p className="text-fg-muted text-sm">{d.photosHint}</p>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {(
                [
                  ["front", d.photoFront],
                  ["back", d.photoBack],
                  ["detail", d.photoDetail],
                  ["design", d.photoDesign],
                ] as const
              ).map(([view, label]) => (
                <Field key={view} id={id(`photo-${view}`)} label={label} required={view === "front" && !existing} error={state.fieldErrors[`photo_${view}`]}>
                  {(p) => <input {...p} type="file" name={`photo_${view}`} accept="image/jpeg,image/png,image/webp,image/avif" className="text-fg min-h-11 text-sm" />}
                </Field>
              ))}
            </div>
          </fieldset>

          <div className="grid gap-4 sm:grid-cols-3">
            <Field id={id("titleFr")} label={d.titleFr} required error={state.fieldErrors.titleFr}>
              {(p) => <Input {...p} name="titleFr" maxLength={120} defaultValue={defaults.titleFr} dir="auto" />}
            </Field>
            <Field id={id("titleAr")} label={d.titleAr}>
              {(p) => <Input {...p} name="titleAr" maxLength={120} defaultValue={defaults.titleAr} dir="rtl" />}
            </Field>
            <Field id={id("titleEn")} label={d.titleEn}>
              {(p) => <Input {...p} name="titleEn" maxLength={120} defaultValue={defaults.titleEn} dir="ltr" />}
            </Field>
          </div>
          <div className="grid gap-4 sm:grid-cols-3">
            <Field id={id("descriptionFr")} label={d.descFr}>
              {(p) => <Textarea {...p} name="descriptionFr" rows={3} maxLength={2000} defaultValue={defaults.descriptionFr} dir="auto" />}
            </Field>
            <Field id={id("descriptionAr")} label={d.descAr}>
              {(p) => <Textarea {...p} name="descriptionAr" rows={3} maxLength={2000} defaultValue={defaults.descriptionAr} dir="rtl" />}
            </Field>
            <Field id={id("descriptionEn")} label={d.descEn}>
              {(p) => <Textarea {...p} name="descriptionEn" rows={3} maxLength={2000} defaultValue={defaults.descriptionEn} dir="ltr" />}
            </Field>
          </div>

          <OptionGroup legend={d.colors} hint={colors.length ? d.colorsHint : d.noColorOptions} name="colorIds" options={colors} checked={defaults.colorIds} />
          <OptionGroup legend={d.sizes} hint={sizes.length ? undefined : d.noSizeOptions} name="sizeIds" options={sizes} checked={defaults.sizeIds} />
          <p className="text-fg-muted text-sm">{d.priceNote}</p>
        </div>
      )}
    </AdminForm>
  );
}

function OptionGroup({ legend, hint, name, options, checked }: { legend: string; hint?: string; name: string; options: Option[]; checked: string[] }) {
  return (
    <fieldset>
      <legend className="text-fg text-sm font-semibold">{legend}</legend>
      {hint ? <p className="text-fg-muted text-sm">{hint}</p> : null}
      {options.length > 0 ? (
        <ul className="mt-2 flex flex-wrap gap-2">
          {options.map((option) => (
            <li key={option.id}>
              <label className="border-line-strong flex min-h-11 items-center gap-2 rounded-[var(--radius-control)] border px-3 text-sm">
                <Checkbox name={name} value={option.id} defaultChecked={checked.includes(option.id)} className="mt-0 size-4" />
                {option.hex ? <span aria-hidden="true" className="border-line size-4 rounded-full border" style={{ backgroundColor: option.hex }} /> : null}
                {option.name}
              </label>
            </li>
          ))}
        </ul>
      ) : null}
    </fieldset>
  );
}

/** Pause, resume or remove a published creator product. */
export function ProductStatusButtons({ productId, designId, status }: { productId: string; designId: string; status: string }) {
  const { lang } = useAdminT();
  const d = designAdminDict(lang);
  return (
    <div className="flex flex-wrap gap-3">
      {status === "published" ? <ActionButton action={setCreatorProductStatus} label={d.pause} hidden={{ id: productId, designId, status: "paused" }} /> : null}
      {status === "paused" || status === "removed" ? (
        <ActionButton action={setCreatorProductStatus} label={d.resume} hidden={{ id: productId, designId, status: "published" }} />
      ) : null}
      {status !== "removed" ? (
        <ActionButton action={setCreatorProductStatus} label={d.remove} confirm={d.removeConfirm} hidden={{ id: productId, designId, status: "removed" }} />
      ) : null}
    </div>
  );
}

/**
 * Attach or replace the print file of a creator product (order page, "Fichiers à imprimer").
 * The replacement applies to every order of the product.
 */
export function PrintFileForm({ productId, saleId, hasFile }: { productId: string; saleId?: string; hasFile: boolean }) {
  const { lang } = useAdminT();
  const p = designAdminDict(lang).print;
  return (
    <AdminForm action={setProductPrintFile} submitLabel={hasFile ? p.replace : p.add} submitVariant={hasFile ? "secondary" : "primary"}>
      {(state) => (
        <>
          <input type="hidden" name="productId" value={productId} />
          {saleId ? <input type="hidden" name="saleId" value={saleId} /> : null}
          <Field id={`print-${productId}`} label={p.fileLabel} hint={p.fileHint} error={state.fieldErrors.file}>
            {(f) => (
              <Input
                {...f}
                name="file"
                type="file"
                required
                accept="image/png,image/jpeg,image/webp,image/svg+xml,application/pdf"
                className="h-auto py-2"
              />
            )}
          </Field>
        </>
      )}
    </AdminForm>
  );
}
