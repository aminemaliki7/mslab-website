"use client";

import { startTransition, useActionState, useEffect, useRef, useState } from "react";
import { ErrorSummary } from "@/components/forms/form-parts";
import { Button } from "@/components/ui/button";
import { Checkbox, Field, Input, Textarea } from "@/components/ui/form";
import { submitCreatorDesign, type DesignState } from "@/features/creators/design-actions";
import { DESIGN_FILE_ACCEPT, DESIGN_PRODUCTS, type DesignProduct } from "@/features/creators/design-schema";
import type { DesignProductOptions } from "@/features/creators/designs";
import type { Dictionary } from "@/i18n/dictionaries";
import { format } from "@/i18n/format";
import { CopyLink } from "./shop/copy-link";

type T = {
  forms: Dictionary["forms"];
  studio: Dictionary["creators"]["studio"];
  productNames: Record<DesignProduct, string>;
  copy: string;
  copied: string;
};

const initial: DesignState = { status: "idle" };

/**
 * "Envoyer un design": title, file, the products it should go on and, per product, the colours
 * the creator wants among MSLAB's (none configured → MSLAB chooses). MSLAB makes the products.
 */
export function DesignForm({ t, options, linkBase }: { t: T; options: DesignProductOptions; linkBase: string }) {
  const [state, formAction, pending] = useActionState(submitCreatorDesign, initial);
  const [chosen, setChosen] = useState<DesignProduct[]>([]);
  const formRef = useRef<HTMLFormElement>(null);
  const s = t.studio;

  // A design was sent: start a blank form (product ticks are state, the inputs are the DOM's).
  const [seen, setSeen] = useState(state);
  if (state !== seen) {
    setSeen(state);
    if (state.status === "sent") setChosen([]);
  }
  useEffect(() => {
    if (state.status === "sent") formRef.current?.reset();
  }, [state]);

  const errors = state.status === "error" ? state.fieldErrors : {};
  const values = state.status === "error" ? state.values : { title: "", description: "" };
  const message = (key: string) => {
    const code = errors[key];
    if (!code) return undefined;
    return (s.errors as Record<string, string>)[code] ?? t.forms.errorSummary;
  };
  const formError = state.status === "error" ? (state.formError ? s.errors[state.formError] : t.forms.errorSummary) : null;

  return (
    <form
      ref={formRef}
      action={formAction}
      onSubmit={(event) => {
        event.preventDefault();
        const data = new FormData(event.currentTarget);
        startTransition(() => formAction(data));
      }}
      noValidate
      className="space-y-6"
    >
      {formError ? <ErrorSummary message={formError} /> : null}
      {state.status === "sent" ? (
        <div role="status" className="border-success/40 bg-success/5 rounded-[var(--radius-card)] border p-4">
          <p className="text-fg font-medium">{format(s.sent, { title: state.title })}</p>
          {state.code ? (
            <div className="mt-3">
              <p className="text-fg-muted mb-2 text-sm">{s.sentLink}</p>
              <CopyLink url={`${linkBase}/c/${state.code}`} label={t.copy} copiedLabel={t.copied} inputLabel={s.link} />
            </div>
          ) : null}
        </div>
      ) : null}

      <Field id="design-title" label={s.titleLabel} hint={s.titleHint} required error={message("title")}>
        {(p) => <Input {...p} name="title" maxLength={120} dir="auto" defaultValue={values.title} />}
      </Field>

      <Field id="design-file" label={s.file} hint={s.fileHint} required error={message("file")}>
        {(p) => (
          <input
            {...p}
            type="file"
            name="file"
            accept={DESIGN_FILE_ACCEPT}
            className="text-fg file:border-line-strong file:bg-surface file:text-fg min-h-12 text-sm file:me-3 file:min-h-11 file:rounded-[var(--radius-control)] file:border file:px-4 file:font-semibold"
          />
        )}
      </Field>

      <fieldset aria-describedby={`products-hint${message("products") ? " products-error" : ""}`} className="space-y-3">
        <legend className="text-fg text-sm font-medium">
          {s.products}
          <span className="text-danger ms-0.5" aria-hidden="true">
            *
          </span>
        </legend>
        <p id="products-hint" className="text-fg-muted text-sm">
          {s.productsHint}
        </p>
        <ul className="grid gap-3 sm:grid-cols-2">
          {DESIGN_PRODUCTS.map((key) => {
            const checked = chosen.includes(key);
            const colors = options[key].colors;
            return (
              <li key={key} className="border-line rounded-[var(--radius-card)] border p-4">
                <label className="flex min-h-11 items-start gap-3">
                  <Checkbox
                    name="product"
                    value={key}
                    checked={checked}
                    onChange={(event) => setChosen((list) => (event.target.checked ? [...list, key] : list.filter((k) => k !== key)))}
                  />
                  <span className="text-fg pt-1 font-semibold">{t.productNames[key]}</span>
                </label>
                {checked ? (
                  colors.length > 0 ? (
                    <fieldset className="mt-3">
                      <legend className="text-fg text-sm font-medium">{s.colors}</legend>
                      <p className="text-fg-muted text-xs">{s.colorsHint}</p>
                      <ul className="mt-2 flex flex-wrap gap-2">
                        {colors.map((color) => (
                          <li key={color.id}>
                            <label className="border-line-strong has-[:checked]:border-accent has-[:checked]:bg-accent/5 flex min-h-11 items-center gap-2 rounded-[var(--radius-control)] border px-3 text-sm">
                              <input type="checkbox" name={`color.${key}`} value={color.id} className="accent-accent size-4" />
                              {color.hex ? <span aria-hidden="true" className="border-line size-4 rounded-full border" style={{ backgroundColor: color.hex }} /> : null}
                              {color.name}
                            </label>
                          </li>
                        ))}
                      </ul>
                    </fieldset>
                  ) : (
                    <p className="text-fg-muted mt-2 text-sm">{s.colorsNone}</p>
                  )
                ) : null}
              </li>
            );
          })}
        </ul>
        {message("products") ? (
          <p id="products-error" className="text-danger text-sm">
            {message("products")}
          </p>
        ) : null}
      </fieldset>

      <Field id="design-description" label={`${s.description} (${t.forms.optional})`} error={message("description")}>
        {(p) => <Textarea {...p} name="description" rows={3} maxLength={2000} dir="auto" defaultValue={values.description} />}
      </Field>

      <div>
        <label className="flex items-start gap-3">
          <Checkbox name="rights" aria-describedby={message("rights") ? "rights-error" : undefined} aria-invalid={message("rights") ? true : undefined} />
          <span className="text-fg text-sm leading-relaxed">{s.rights}</span>
        </label>
        {message("rights") ? (
          <p id="rights-error" className="text-danger mt-1 text-sm">
            {message("rights")}
          </p>
        ) : null}
      </div>

      <Button type="submit" size="lg" disabled={pending} aria-disabled={pending} className="w-full sm:w-auto">
        {pending ? s.sending : s.submit}
      </Button>
    </form>
  );
}
