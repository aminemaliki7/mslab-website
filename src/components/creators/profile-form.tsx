"use client";

import { startTransition, useActionState } from "react";
import { ErrorSummary } from "@/components/forms/form-parts";
import { Button } from "@/components/ui/button";
import { Field, Input, Textarea } from "@/components/ui/form";
import { updateCreatorProfile, type ProfileState } from "@/features/creators/account-actions";
import type { Dictionary } from "@/i18n/dictionaries";
import { creatorErrorText, SocialLinkRows } from "./link-rows";

type T = { forms: Dictionary["forms"]; creators: Dictionary["creators"] };

export type ProfileValues = { displayName: string; slug: string; bio: string; socialLinks: Array<{ network: string; url: string }> };

const initial: ProfileState = { status: "idle" };

/** Store profile of an active creator (the store address is reserved now, the store opens in a later phase). */
export function CreatorProfileForm({ t, profile }: { t: T; profile: ProfileValues }) {
  const [state, formAction, pending] = useActionState(updateCreatorProfile, initial);
  const w = t.creators.workspace;

  const saved: Record<string, string> = { displayName: profile.displayName, slug: profile.slug, bio: profile.bio };
  profile.socialLinks.forEach((link, i) => {
    saved[`socialLinks.${i}.network`] = link.network;
    saved[`socialLinks.${i}.url`] = link.url;
  });
  const values = state.status === "error" ? state.values : saved;
  const errors = state.status === "error" ? state.fieldErrors : {};
  const message = (key: string) => creatorErrorText(t, errors[key]);
  const formError = state.status === "error" ? (state.formError ? w.errors[state.formError] : t.forms.errorSummary) : null;

  return (
    <form
      action={formAction}
      onSubmit={(event) => {
        event.preventDefault();
        const data = new FormData(event.currentTarget);
        startTransition(() => formAction(data));
      }}
      noValidate
      className="space-y-6">
      {formError ? <ErrorSummary message={formError} /> : null}
      <div className="grid gap-5 sm:grid-cols-2">
        <Field id="displayName" label={w.displayName} required error={message("displayName")}>
          {(p) => <Input {...p} name="displayName" maxLength={80} dir="auto" defaultValue={values.displayName} />}
        </Field>
        <Field id="slug" label={`${w.slug} (${t.forms.optional})`} hint={w.slugHint} error={message("slug")}>
          {(p) => (
            <Input
              {...p}
              name="slug"
              dir="ltr"
              autoCapitalize="none"
              autoComplete="off"
              spellCheck={false}
              maxLength={40}
              defaultValue={values.slug}
            />
          )}
        </Field>
      </div>
      <Field id="bio" label={`${w.bio} (${t.forms.optional})`} error={message("bio")}>
        {(p) => <Textarea {...p} name="bio" rows={4} maxLength={1000} dir="auto" defaultValue={values.bio} />}
      </Field>
      <SocialLinkRows t={t.creators} values={values} errors={message} />
      <div className="flex flex-wrap items-center gap-4">
        <Button type="submit" size="lg" disabled={pending} aria-disabled={pending} className="w-full sm:w-auto">
          {pending ? t.forms.sending : w.save}
        </Button>
        {state.status === "saved" ? (
          <p role="status" className="text-success text-sm font-medium">
            {w.saved}
          </p>
        ) : null}
      </div>
    </form>
  );
}
