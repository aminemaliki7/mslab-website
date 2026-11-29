"use client";

import { AdminForm } from "@/components/admin/admin-form";
import { CheckboxField, TextField } from "@/components/admin/fields";
import { saveNumbering } from "@/features/admin/numbering-actions";
import { shellDict } from "@/features/admin/shell-dictionary";
import { useAdminT } from "./admin-i18n";

/** Sale numbering form (prefix, digits, yearly reset). */
export function NumberingForm({ prefix, padding, yearlyReset }: { prefix: string; padding: number; yearlyReset: boolean }) {
  const { lang, t } = useAdminT();
  const n = shellDict(lang).numbering;
  const values = { prefix, padding: String(padding) };
  return (
    <AdminForm action={saveNumbering} submitLabel={t.common.save}>
      {(state) => (
        <>
          <input type="hidden" name="doc_type" value="sale" />
          <div className="grid gap-4 sm:grid-cols-2">
            <TextField name="prefix" label={n.prefix} hint={n.prefixHint} values={values} errors={state.fieldErrors} required maxLength={10} dir="ltr" />
            <TextField name="padding" label={n.padding} type="number" values={values} errors={state.fieldErrors} required dir="ltr" />
          </div>
          <CheckboxField name="yearly_reset" label={n.yearlyReset} checked={yearlyReset} />
        </>
      )}
    </AdminForm>
  );
}
