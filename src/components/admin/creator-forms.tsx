"use client";

import { ActionButton, AdminForm } from "@/components/admin/admin-form";
import { Field, Select, Textarea } from "@/components/ui/form";
import { publishCreatorTerms, reviewCreatorApplication, setCreatorAccountStatus } from "@/features/creators/admin-actions";
import { creatorsAdminDict } from "@/features/creators/admin-dictionary";
import type { CreatorAccountStatus, CreatorApplicationStatus } from "@/features/creators/db-types";
import { format } from "@/i18n/format";
import { useAdminT } from "./admin-i18n";

/** Decision panel of a creator application: review → approve (confirm) or reject (reason). */
export function CreatorReviewForms({ id, status }: { id: string; status: CreatorApplicationStatus }) {
  const { lang } = useAdminT();
  const d = creatorsAdminDict(lang).applications;
  if (status === "approved" || status === "rejected") return null;
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap gap-3">
        {status === "pending" ? <ActionButton action={reviewCreatorApplication} label={d.startReview} hidden={{ id, action: "start_review" }} /> : null}
        <ActionButton action={reviewCreatorApplication} label={d.approve} variant="primary" confirm={d.approveConfirm} hidden={{ id, action: "approve" }} />
      </div>
      <AdminForm action={reviewCreatorApplication} submitLabel={d.reject} submitVariant="secondary">
        {(state) => (
          <>
            <input type="hidden" name="id" value={id} />
            <input type="hidden" name="action" value="reject" />
            <Field id="reason" label={d.reason} hint={d.reasonHint} error={state.fieldErrors.reason}>
              {(p) => <Textarea {...p} name="reason" rows={4} maxLength={1000} dir="auto" />}
            </Field>
          </>
        )}
      </AdminForm>
    </div>
  );
}

const ACCOUNT_STATUSES: CreatorAccountStatus[] = ["active", "suspended", "blocked"];

export function CreatorStatusForm({ id, status, reason }: { id: string; status: CreatorAccountStatus; reason: string | null }) {
  const { lang } = useAdminT();
  const dict = creatorsAdminDict(lang);
  const d = dict.accounts;
  return (
    <AdminForm action={setCreatorAccountStatus} submitLabel={d.saveStatus} submitVariant="secondary">
      {(state) => (
        <div className="space-y-4">
          <input type="hidden" name="id" value={id} />
          <Field id="status" label={d.newStatus} error={state.fieldErrors.status}>
            {(p) => (
              <Select {...p} name="status" defaultValue={status}>
                {ACCOUNT_STATUSES.map((value) => (
                  <option key={value} value={value}>
                    {dict.status.account[value]}
                  </option>
                ))}
              </Select>
            )}
          </Field>
          <Field id="reason" label={d.statusReason} hint={d.statusReasonHint} error={state.fieldErrors.reason}>
            {(p) => <Textarea {...p} name="reason" rows={3} maxLength={1000} dir="auto" defaultValue={reason ?? ""} />}
          </Field>
        </div>
      )}
    </AdminForm>
  );
}

export function PublishCreatorTermsButton({ version }: { version: string }) {
  const { lang } = useAdminT();
  const d = creatorsAdminDict(lang).termsPanel;
  return <ActionButton action={publishCreatorTerms} label={format(d.publish, { version })} variant="primary" confirm={d.publishConfirm} />;
}
