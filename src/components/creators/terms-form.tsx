"use client";

import { useActionState } from "react";
import { ErrorSummary } from "@/components/forms/form-parts";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/form";
import { acceptCreatorTerms, type TermsState } from "@/features/creators/account-actions";
import type { Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/dictionaries";

const initial: TermsState = { error: null };

/** Acceptance of the terms shown above it (version + locale; the server stores the text hash). */
export function CreatorTermsForm({ locale, version, t }: { locale: Locale; version: string; t: Dictionary["creators"]["terms"] }) {
  const [state, formAction, pending] = useActionState(acceptCreatorTerms, initial);
  return (
    <form action={formAction} className="border-line bg-surface space-y-5 rounded-[var(--radius-card)] border p-5 sm:p-6">
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="version" value={version} />
      {state.error ? <ErrorSummary message={t.errors[state.error]} /> : null}
      <div className="flex items-start gap-3">
        <Checkbox id="accept" name="accept" required />
        <label htmlFor="accept" className="text-fg py-1 text-sm leading-relaxed font-medium">
          {t.accept}
        </label>
      </div>
      <Button type="submit" size="lg" disabled={pending} aria-disabled={pending} className="w-full sm:w-auto">
        {t.submit}
      </Button>
    </form>
  );
}
