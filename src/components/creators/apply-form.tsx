"use client";

import Link from "next/link";
import { useActionState, useRef } from "react";
import { ConsentField, ErrorSummary, Honeypot, SuccessPanel } from "@/components/forms/form-parts";
import { ReferenceNotice } from "@/components/forms/reference-notice";
import { useEnhancedForm, useFocusFirstError } from "@/components/forms/use-enhanced-form";
import { Button } from "@/components/ui/button";
import { Field, Input, Textarea } from "@/components/ui/form";
import { submitCreatorApplication, type ApplyState } from "@/features/creators/actions";
import type { Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/dictionaries";
import { creatorErrorText, PortfolioRows, SocialLinkRows } from "./link-rows";

type Props = {
  locale: Locale;
  sourcePath: string;
  privacyHref: string;
  statusHref: string;
  t: { forms: Dictionary["forms"]; creators: Dictionary["creators"] };
};

const initial: ApplyState = { status: "idle" };

/** Creator application (public, no account). One open application per e-mail address. */
export function CreatorApplyForm({ locale, sourcePath, privacyHref, statusHref, t }: Props) {
  const [state, formAction, pending] = useActionState(submitCreatorApplication, initial);
  const { onSubmit } = useEnhancedForm(formAction);
  const ref = useRef<HTMLFormElement>(null);
  useFocusFirstError(state.status === "error" ? state : null, ref);
  const a = t.creators.apply;

  if (state.status === "success") {
    return (
      <SuccessPanel title={a.successTitle}>
        <p>{a.successBody}</p>
        {state.reference ? <ReferenceNotice reference={state.reference} label={a.successReference} t={t.forms} /> : null}
        <Link href={statusHref} className="text-accent inline-flex min-h-11 items-center font-semibold underline-offset-4 hover:underline">
          {a.statusLink}
        </Link>
      </SuccessPanel>
    );
  }

  const errors = state.status === "error" ? state.fieldErrors : {};
  const values = state.status === "error" ? state.values : {};
  const message = (key: string) => creatorErrorText(t, errors[key]);
  const formError =
    state.status === "error" ? (state.formError ? creatorErrorText(t, state.formError) : t.forms.errorSummary) : null;

  return (
    <form ref={ref} action={formAction} onSubmit={onSubmit} noValidate className="relative space-y-6">
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="sourcePath" value={sourcePath} />
      <Honeypot label={t.forms.honeypot} />

      {formError ? <ErrorSummary message={formError} /> : null}

      <div className="grid gap-5 sm:grid-cols-2">
        <Field id="fullName" label={t.forms.fullName} required error={message("fullName")}>
          {(p) => <Input {...p} name="fullName" autoComplete="name" maxLength={120} defaultValue={values.fullName} />}
        </Field>
        <Field id="email" label={t.forms.email} required error={message("email")}>
          {(p) => <Input {...p} name="email" type="email" autoComplete="email" dir="ltr" maxLength={254} defaultValue={values.email} />}
        </Field>
        <Field id="phone" label={t.forms.phone} required hint={t.forms.phoneHint} error={message("phone")}>
          {(p) => <Input {...p} name="phone" type="tel" autoComplete="tel" dir="ltr" maxLength={32} defaultValue={values.phone} />}
        </Field>
        <Field id="city" label={`${a.city} (${t.forms.optional})`} error={message("city")}>
          {(p) => <Input {...p} name="city" autoComplete="address-level2" maxLength={80} defaultValue={values.city} />}
        </Field>
      </div>

      <Field id="description" label={a.description} required hint={a.descriptionHint} error={message("description")}>
        {(p) => <Textarea {...p} name="description" rows={6} maxLength={2000} dir="auto" defaultValue={values.description} />}
      </Field>

      <SocialLinkRows t={t.creators} values={values} errors={message} />
      <PortfolioRows t={t.creators} values={values} errors={message} />

      <ConsentField label={a.consent} privacyHref={privacyHref} privacyLabel={t.forms.privacyLink} error={message("consent")} />

      <Button type="submit" size="lg" disabled={pending} aria-disabled={pending} className="w-full sm:w-auto">
        {pending ? t.forms.sending : a.submit}
      </Button>
    </form>
  );
}
