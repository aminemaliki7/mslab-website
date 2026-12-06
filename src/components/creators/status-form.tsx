"use client";

import { startTransition, useActionState } from "react";
import { ErrorSummary } from "@/components/forms/form-parts";
import { Button, ButtonLink } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/form";
import { CREATOR_SIGN_IN_ENABLED } from "@/config/features";
import { trackCreatorApplication, type ApplicationTrackingState } from "@/features/creators/actions";
import type { Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/dictionaries";
import { format } from "@/i18n/format";
import { cn } from "@/lib/utils";
import { creatorErrorText } from "./link-rows";

type T = { forms: Dictionary["forms"]; creators: Dictionary["creators"] };

const initial: ApplicationTrackingState = { status: "idle" };
const LOCALE_TAG: Record<Locale, string> = { fr: "fr-MA", ar: "ar-MA", en: "en-GB" };

const TONE = {
  pending: "text-accent",
  under_review: "text-warning",
  approved: "text-success",
  rejected: "text-danger",
} as const;

/** Application status: reference + e-mail → status (and the reason when rejected). No account. */
export function CreatorStatusForm({ locale, t, signInHref, applyHref }: { locale: Locale; t: T; signInHref: string; applyHref: string }) {
  const [state, formAction, pending] = useActionState(trackCreatorApplication, initial);
  const s = t.creators.status;
  const values = state.status === "error" || state.status === "not_found" ? state.values : {};
  const errors = state.status === "error" ? state.fieldErrors : {};
  const message = (key: string) => creatorErrorText(t, errors[key]);
  const date = new Intl.DateTimeFormat(LOCALE_TAG[locale], { dateStyle: "long", timeZone: "Africa/Casablanca", numberingSystem: "latn" });

  return (
    <div className="space-y-10">
      <form
        action={formAction}
        // Keep what was typed after a lookup (a plain form action resets the fields).
        onSubmit={(event) => {
          event.preventDefault();
          const data = new FormData(event.currentTarget);
          startTransition(() => formAction(data));
        }}
        noValidate
        className="border-line bg-surface space-y-5 rounded-[var(--radius-card)] border p-5 sm:p-6">
        {state.status === "error" && state.formError ? <ErrorSummary message={creatorErrorText(t, state.formError) ?? t.forms.errorSummary} /> : null}
        <div className="grid gap-5 sm:grid-cols-2">
          <Field id="reference" label={s.reference} required hint={s.referenceHint} error={message("reference")}>
            {(p) => <Input {...p} name="reference" dir="ltr" autoComplete="off" autoCapitalize="characters" maxLength={40} defaultValue={values.reference} className="uppercase" />}
          </Field>
          <Field id="email" label={t.forms.email} required error={message("email")}>
            {(p) => <Input {...p} name="email" type="email" autoComplete="email" dir="ltr" maxLength={254} defaultValue={values.email} />}
          </Field>
        </div>
        <Button type="submit" size="lg" disabled={pending} aria-disabled={pending} className="w-full sm:w-auto">
          {pending ? t.forms.sending : s.submit}
        </Button>
      </form>

      <div aria-live="polite">
        {state.status === "not_found" ? (
          <p role="status" className="border-line text-fg rounded-[var(--radius-card)] border border-dashed p-5">
            {s.notFound}
          </p>
        ) : null}

        {state.status === "found" ? (
          <section aria-labelledby="application-result" className="border-line rounded-[var(--radius-card)] border p-5 sm:p-6">
            <div className="flex flex-wrap items-baseline justify-between gap-3">
              <h2 id="application-result" className="text-fg text-xl font-semibold">
                <bdi dir="ltr">{format(s.resultTitle, { reference: state.application.reference })}</bdi>
              </h2>
              <p className="text-fg-muted text-sm">{format(s.receivedOn, { date: date.format(new Date(state.application.createdAt)) })}</p>
            </div>
            <p className={cn("mt-2 text-lg font-semibold", TONE[state.application.status])}>{s.statuses[state.application.status]}</p>
            <p className="text-fg mt-2">{s.help[state.application.status]}</p>
            {state.application.reviewedAt ? (
              <p className="text-fg-muted mt-1 text-sm">{format(s.reviewedOn, { date: date.format(new Date(state.application.reviewedAt)) })}</p>
            ) : null}
            {state.application.status === "rejected" && state.application.rejectionReason ? (
              <div className="bg-surface mt-4 rounded-[var(--radius-control)] p-4">
                <h3 className="text-fg text-sm font-semibold">{s.reasonTitle}</h3>
                <p className="text-fg mt-1 text-sm whitespace-pre-line" dir="auto">
                  {state.application.rejectionReason}
                </p>
              </div>
            ) : null}
            {CREATOR_SIGN_IN_ENABLED && state.application.status === "approved" ? (
              <ButtonLink href={signInHref} className="mt-5 max-sm:w-full">
                {s.signInCta}
              </ButtonLink>
            ) : null}
            {state.application.status === "rejected" ? (
              <ButtonLink href={applyHref} variant="secondary" className="mt-5 max-sm:w-full">
                {s.applyAgain}
              </ButtonLink>
            ) : null}
          </section>
        ) : null}
      </div>
    </div>
  );
}
