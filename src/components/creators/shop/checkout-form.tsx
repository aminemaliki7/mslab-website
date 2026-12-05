"use client";

import Link from "next/link";
import { useActionState, useRef } from "react";
import { ConsentField, ErrorSummary, Honeypot } from "@/components/forms/form-parts";
import { useEnhancedForm, useFocusFirstError } from "@/components/forms/use-enhanced-form";
import { Button, ButtonLink } from "@/components/ui/button";
import { Field, Input, Textarea } from "@/components/ui/form";
import { submitShopCheckout, type CheckoutState } from "@/features/creators/shop-actions";
import { formatShopAmount, localizedValue } from "@/features/creators/shop-schema";
import type { Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/dictionaries";
import { format } from "@/i18n/format";
import { localizedPath } from "@/i18n/routes";
import { useCart } from "./cart-store";
import { useCartQuote } from "./cart-view";

const initial: CheckoutState = { status: "idle" };

/**
 * Guest checkout (D12: no customer account, cash on delivery). Phase 3 validates and re-quotes
 * the cart on the server, then answers "orders not open yet": nothing is stored until Phase 4 (D7).
 */
export function CheckoutForm({ locale, t, forms }: { locale: Locale; t: Dictionary["creatorShop"]; forms: Dictionary["forms"] }) {
  const items = useCart();
  const { quote, failed, loading } = useCartQuote(items);
  const [state, formAction, pending] = useActionState(submitShopCheckout, initial);
  const { onSubmit } = useEnhancedForm(formAction);
  const ref = useRef<HTMLFormElement>(null);
  useFocusFirstError(state.status === "error" ? state : null, ref);
  const k = t.checkout;
  const cartHref = localizedPath(locale, { route: "cart" });
  const money = (value: number) => format(t.price, { amount: formatShopAmount(value, locale) });

  if (items.length === 0) {
    return (
      <div className="border-line rounded-[var(--radius-card)] border p-8 text-center">
        <p className="text-fg">{k.emptyCart}</p>
        <ButtonLink href={localizedPath(locale, { route: "shop" })} className="mt-4">
          {t.cart.emptyCta}
        </ButtonLink>
      </div>
    );
  }

  if (state.status === "not_open") {
    return (
      <div role="status" className="rounded-[var(--radius-card)] border border-amber-300 bg-amber-50 p-6 text-amber-950">
        <h2 className="text-lg font-semibold">{k.notOpenTitle}</h2>
        <p className="mt-2">{k.notOpen}</p>
        <Link href={cartHref} className="mt-3 inline-flex min-h-11 items-center font-semibold underline underline-offset-4">
          {k.backToCart}
        </Link>
      </div>
    );
  }

  const errors = state.status === "error" ? state.fieldErrors : {};
  const values = state.status === "error" ? state.values : {};
  const message = (key: string) => (errors[key] ? k.errors[errors[key] as keyof typeof k.errors] : undefined);
  const formError = state.status === "error" ? k.errors[state.formError] : null;

  return (
    <div className="grid gap-10 lg:grid-cols-[1fr_20rem]">
      <form ref={ref} action={formAction} onSubmit={onSubmit} noValidate className="relative space-y-8">
        <input type="hidden" name="cart" value={JSON.stringify(items)} />
        <Honeypot label={forms.honeypot} />
        {formError ? <ErrorSummary message={formError} /> : null}

        <fieldset className="space-y-5">
          <legend className="text-fg mb-4 text-lg font-semibold">{k.contactTitle}</legend>
          <div className="grid gap-5 sm:grid-cols-2">
            <Field id="fullName" label={k.fullName} required error={message("fullName")}>
              {(p) => <Input {...p} name="fullName" autoComplete="name" maxLength={120} defaultValue={values.fullName} />}
            </Field>
            <Field id="phone" label={k.phone} required hint={k.phoneHint} error={message("phone")}>
              {(p) => <Input {...p} name="phone" type="tel" autoComplete="tel" dir="ltr" maxLength={32} defaultValue={values.phone} />}
            </Field>
          </div>
          <Field id="email" label={k.email} hint={k.emailHint} error={message("email")}>
            {(p) => <Input {...p} name="email" type="email" autoComplete="email" dir="ltr" maxLength={254} defaultValue={values.email} />}
          </Field>
        </fieldset>

        <fieldset className="space-y-5">
          <legend className="text-fg mb-4 text-lg font-semibold">{k.deliveryTitle}</legend>
          <Field id="city" label={k.city} required error={message("city")}>
            {(p) => <Input {...p} name="city" autoComplete="address-level2" maxLength={80} defaultValue={values.city} />}
          </Field>
          <Field id="address" label={k.address} required hint={k.addressHint} error={message("address")}>
            {(p) => <Textarea {...p} name="address" rows={3} autoComplete="street-address" maxLength={300} dir="auto" defaultValue={values.address} />}
          </Field>
          <Field id="notes" label={k.notes} error={message("notes")}>
            {(p) => <Textarea {...p} name="notes" rows={3} maxLength={1000} dir="auto" defaultValue={values.notes} />}
          </Field>
        </fieldset>

        <section aria-labelledby="checkout-payment">
          <h2 id="checkout-payment" className="text-fg text-lg font-semibold">
            {k.paymentTitle}
          </h2>
          <p className="text-fg-muted mt-2 text-sm">{k.paymentCod}</p>
        </section>

        <ConsentField label={k.consent} privacyHref={localizedPath(locale, { route: "privacy" })} privacyLabel={k.privacyLink} error={message("consent")} />

        <Button type="submit" size="lg" disabled={pending || !quote} aria-disabled={pending || !quote} className="w-full sm:w-auto">
          {pending ? forms.sending : k.submit}
        </Button>
      </form>

      <aside aria-labelledby="checkout-summary" className="border-line h-fit rounded-[var(--radius-card)] border p-5 lg:order-last">
        <h2 id="checkout-summary" className="text-fg font-semibold">
          {t.cart.summary}
        </h2>
        {failed ? <p className="text-danger mt-3 text-sm">{t.cart.error}</p> : null}
        {loading ? <p className="text-fg-muted mt-3 text-sm">{t.cart.loading}</p> : null}
        {quote ? (
          <>
            <ul className="mt-4 space-y-3 text-sm">
              {quote.lines.map((line) =>
                line.available ? (
                  <li key={line.variantId} className="flex justify-between gap-4">
                    <span className="text-fg">
                      {line.quantity} × {localizedValue(line.title, locale)}
                      <span className="text-fg-muted block">
                        {[localizedValue(line.color?.name, locale), localizedValue(line.size?.name, locale)].filter(Boolean).join(" · ")}
                      </span>
                    </span>
                    <span className="text-fg shrink-0 tabular-nums">{money(line.lineTotal)}</span>
                  </li>
                ) : (
                  <li key={line.variantId} className="text-fg-muted">
                    {t.cart.unavailable}
                  </li>
                ),
              )}
            </ul>
            <dl className="border-line mt-4 space-y-2 border-t pt-4 text-sm">
              <div className="flex justify-between gap-4">
                <dt className="text-fg-muted">{t.cart.subtotal}</dt>
                <dd className="text-fg font-semibold tabular-nums">{money(quote.subtotal)}</dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-fg-muted">{t.cart.shipping}</dt>
                <dd className="text-fg-muted text-end">{t.cart.shippingLater}</dd>
              </div>
            </dl>
          </>
        ) : null}
        <Link href={cartHref} className="text-accent mt-3 inline-flex min-h-11 items-center text-sm font-semibold underline-offset-4 hover:underline">
          {k.backToCart}
        </Link>
      </aside>
    </div>
  );
}
