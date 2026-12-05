import type { AdminLang } from "@/features/admin/dictionary";
import type { StatusLabel, Tone } from "@/features/admin/labels";
import { creatorsAdminDict } from "./admin-dictionary";
import type { CreatorAccountStatus, CreatorApplicationStatus, CreatorDesignStatus } from "./db-types";
import { designAdminDict } from "./design-admin-dictionary";

/** Badge text + colour for creator statuses in the back office. Pure module. */
const APPLICATION_TONES: Record<CreatorApplicationStatus, Tone> = { pending: "accent", under_review: "warning", approved: "success", rejected: "danger" };
const ACCOUNT_TONES: Record<CreatorAccountStatus, Tone> = { active: "success", suspended: "warning", blocked: "danger" };

export function applicationStatusLabels(lang: AdminLang): Record<CreatorApplicationStatus, StatusLabel> {
  const labels = creatorsAdminDict(lang).status.application;
  return {
    pending: { label: labels.pending, tone: APPLICATION_TONES.pending },
    under_review: { label: labels.under_review, tone: APPLICATION_TONES.under_review },
    approved: { label: labels.approved, tone: APPLICATION_TONES.approved },
    rejected: { label: labels.rejected, tone: APPLICATION_TONES.rejected },
  };
}

export function accountStatusLabels(lang: AdminLang): Record<CreatorAccountStatus, StatusLabel> {
  const labels = creatorsAdminDict(lang).status.account;
  return {
    active: { label: labels.active, tone: ACCOUNT_TONES.active },
    suspended: { label: labels.suspended, tone: ACCOUNT_TONES.suspended },
    blocked: { label: labels.blocked, tone: ACCOUNT_TONES.blocked },
  };
}

const DESIGN_TONES: Record<CreatorDesignStatus, Tone> = { submitted: "accent", under_review: "warning", approved: "success", rejected: "danger" };

export function designStatusLabels(lang: AdminLang): Record<CreatorDesignStatus, StatusLabel> {
  const labels = designAdminDict(lang).statuses;
  return {
    submitted: { label: labels.submitted, tone: DESIGN_TONES.submitted },
    under_review: { label: labels.under_review, tone: DESIGN_TONES.under_review },
    approved: { label: labels.approved, tone: DESIGN_TONES.approved },
    rejected: { label: labels.rejected, tone: DESIGN_TONES.rejected },
  };
}
