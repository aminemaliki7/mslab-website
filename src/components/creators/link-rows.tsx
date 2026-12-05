"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Field, Input, Select } from "@/components/ui/form";
import { MAX_PORTFOLIO_URLS, MAX_SOCIAL_LINKS, SOCIAL_NETWORKS } from "@/features/creators/schema";
import type { Dictionary } from "@/i18n/dictionaries";
import { format } from "@/i18n/format";

type T = Dictionary["creators"];

/** Rows already filled (after a validation error or from the saved profile). */
function initialRows(values: Record<string, string>, prefix: string, max: number): number {
  let count = 0;
  for (let i = 0; i < max; i++) if (Object.keys(values).some((k) => k.startsWith(`${prefix}.${i}`))) count = i + 1;
  return Math.max(1, count);
}

/**
 * Social accounts: `socialLinks.<i>.network|url` (read by readSocialLinks on the server).
 * Without JavaScript the rows rendered first are still submitted; "add" needs JavaScript.
 */
export function SocialLinkRows({ t, values, errors }: { t: T; values: Record<string, string>; errors: (key: string) => string | undefined }) {
  const [rows, setRows] = useState(() => initialRows(values, "socialLinks", MAX_SOCIAL_LINKS));
  return (
    <fieldset className="space-y-4">
      <legend className="text-fg text-base font-semibold">{t.apply.socialTitle}</legend>
      <p className="text-fg-muted -mt-2 text-sm">{t.apply.socialHint}</p>
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="grid gap-3 sm:grid-cols-[12rem_minmax(0,1fr)]">
          <Field id={`socialLinks.${i}.network`} label={t.apply.network} error={errors(`socialLinks.${i}.network`)}>
            {(p) => (
              <Select {...p} name={`socialLinks.${i}.network`} defaultValue={values[`socialLinks.${i}.network`] ?? "instagram"}>
                {SOCIAL_NETWORKS.map((network) => (
                  <option key={network} value={network}>
                    {t.networks[network]}
                  </option>
                ))}
              </Select>
            )}
          </Field>
          <Field id={`socialLinks.${i}.url`} label={t.apply.url} error={errors(`socialLinks.${i}.url`)}>
            {(p) => (
              <Input {...p} name={`socialLinks.${i}.url`} type="url" inputMode="url" dir="ltr" maxLength={300} placeholder="https://" defaultValue={values[`socialLinks.${i}.url`]} />
            )}
          </Field>
        </div>
      ))}
      {rows < MAX_SOCIAL_LINKS ? (
        <Button type="button" variant="secondary" size="sm" onClick={() => setRows((n) => n + 1)}>
          {t.apply.addRow}
        </Button>
      ) : null}
    </fieldset>
  );
}

export function PortfolioRows({ t, values, errors }: { t: T; values: Record<string, string>; errors: (key: string) => string | undefined }) {
  const [rows, setRows] = useState(() => initialRows(values, "portfolioUrls", MAX_PORTFOLIO_URLS));
  return (
    <fieldset className="space-y-4">
      <legend className="text-fg text-base font-semibold">{t.apply.portfolioTitle}</legend>
      <p className="text-fg-muted -mt-2 text-sm">{t.apply.portfolioHint}</p>
      {Array.from({ length: rows }, (_, i) => (
        <Field key={i} id={`portfolioUrls.${i}`} label={format(t.apply.portfolioUrl, { n: String(i + 1) })} error={errors(`portfolioUrls.${i}`)}>
          {(p) => <Input {...p} name={`portfolioUrls.${i}`} type="url" inputMode="url" dir="ltr" maxLength={300} placeholder="https://" defaultValue={values[`portfolioUrls.${i}`]} />}
        </Field>
      ))}
      {errors("portfolioUrls") ? (
        <p id="portfolioUrls-error" className="text-danger text-sm font-medium">
          {errors("portfolioUrls")}
        </p>
      ) : null}
      {rows < MAX_PORTFOLIO_URLS ? (
        <Button type="button" variant="secondary" size="sm" onClick={() => setRows((n) => n + 1)}>
          {t.apply.addRow}
        </Button>
      ) : null}
    </fieldset>
  );
}

/** Error text for a code: creator codes first, then the shared form codes. */
export function creatorErrorText(t: { creators: T; forms: Dictionary["forms"] }, code: string | undefined): string | undefined {
  if (!code) return undefined;
  const own = (t.creators.errors as Record<string, string>)[code];
  if (own) return own;
  const shared = (t.forms.errors as Record<string, string>)[code];
  return shared ?? t.forms.errors.required;
}
