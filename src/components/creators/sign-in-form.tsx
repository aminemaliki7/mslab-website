"use client";

import { startTransition, useActionState, useState } from "react";
import { ErrorSummary } from "@/components/forms/form-parts";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/form";
import { sendCreatorSignInCode, verifyCreatorSignInCode, type SignInState } from "@/features/creators/account-actions";
import type { Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/dictionaries";
import { creatorErrorText } from "./link-rows";

type T = { forms: Dictionary["forms"]; creators: Dictionary["creators"] };

/**
 * Two steps: e-mail → one-time code. The "code sent" message is the same whether or not the
 * address belongs to an approved creator (no account enumeration).
 */
export function CreatorSignInForm({ locale, t }: { locale: Locale; t: T }) {
  const [round, setRound] = useState(0);
  const [sent, setSent] = useState<string | null>(null);
  return sent ? (
    <CodeStep
      key={`code-${round}`}
      locale={locale}
      t={t}
      email={sent}
      onChangeEmail={() => {
        setSent(null);
        setRound((n) => n + 1);
      }}
    />
  ) : (
    <EmailStep key={`email-${round}`} locale={locale} t={t} onSent={setSent} />
  );
}

const emailInitial: SignInState = { step: "email" };

function EmailStep({ locale, t, onSent }: { locale: Locale; t: T; onSent: (email: string) => void }) {
  const s = t.creators.signIn;
  const [state, formAction, pending] = useActionState(async (prev: SignInState, data: FormData) => {
    const next = await sendCreatorSignInCode(prev, data);
    if (next.step === "code") onSent(next.email);
    return next;
  }, emailInitial);
  const errors = state.step === "email" ? (state.fieldErrors ?? {}) : {};
  const values = state.step === "email" ? (state.values ?? {}) : {};

  return (
    <form
      action={formAction}
      onSubmit={(event) => {
        event.preventDefault();
        const data = new FormData(event.currentTarget);
        startTransition(() => formAction(data));
      }}
      noValidate
      className="border-line bg-surface space-y-5 rounded-[var(--radius-card)] border p-5 sm:p-6">
      <input type="hidden" name="locale" value={locale} />
      {state.step === "email" && state.error ? <ErrorSummary message={s.errors[state.error]} /> : null}
      <Field id="email" label={s.email} required error={creatorErrorText(t, errors.email)}>
        {(p) => <Input {...p} name="email" type="email" autoComplete="email" dir="ltr" maxLength={254} defaultValue={values.email} />}
      </Field>
      <Button type="submit" size="lg" disabled={pending} aria-disabled={pending} className="w-full sm:w-auto">
        {pending ? t.forms.sending : s.sendCode}
      </Button>
    </form>
  );
}

function CodeStep({ locale, t, email, onChangeEmail }: { locale: Locale; t: T; email: string; onChangeEmail: () => void }) {
  const s = t.creators.signIn;
  const [state, formAction, pending] = useActionState(verifyCreatorSignInCode, { step: "code", email } satisfies SignInState);
  const errors = state.step === "code" ? (state.fieldErrors ?? {}) : {};

  return (
    <form
      action={formAction}
      onSubmit={(event) => {
        event.preventDefault();
        const data = new FormData(event.currentTarget);
        startTransition(() => formAction(data));
      }}
      noValidate
      className="border-line bg-surface space-y-5 rounded-[var(--radius-card)] border p-5 sm:p-6">
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="email" value={email} />
      <div role="status" className="text-fg text-sm leading-relaxed">
        <p className="font-semibold break-all">
          <bdi dir="ltr">{email}</bdi>
        </p>
        <p className="mt-1">{s.codeSent}</p>
      </div>
      {state.step === "code" && state.error ? <ErrorSummary message={s.errors[state.error]} /> : null}
      <Field id="code" label={s.code} required hint={s.codeHint} error={creatorErrorText(t, errors.code)}>
        {(p) => (
          <Input {...p} name="code" inputMode="numeric" autoComplete="one-time-code" dir="ltr" maxLength={10} pattern="[0-9]*" className="tracking-[0.3em]" />
        )}
      </Field>
      <div className="flex flex-wrap items-center gap-4">
        <Button type="submit" size="lg" disabled={pending} aria-disabled={pending} className="w-full sm:w-auto">
          {pending ? t.forms.sending : s.verify}
        </Button>
        <Button type="button" variant="ghost" size="sm" onClick={onChangeEmail}>
          {s.changeEmail}
        </Button>
      </div>
    </form>
  );
}
