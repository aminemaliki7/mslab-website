"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ButtonLink } from "@/components/ui/button";
import { quoteShopCart, type CartQuoteResult } from "@/features/creators/shop-actions";
import { formatShopAmount, localizedValue, MAX_LINE_QUANTITY, type CartItem, type CartQuote } from "@/features/creators/shop-schema";
import type { Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/dictionaries";
import { format } from "@/i18n/format";
import { localizedPath } from "@/i18n/routes";
import { removeFromCart, setCartQuantity, useCart } from "./cart-store";
import { ShopProductVisual } from "./product-visual";

/** Re-quote the browser cart whenever it changes; prices always come from the server. */
export function useCartQuote(items: CartItem[]): { quote: CartQuote | null; failed: boolean; loading: boolean } {
  const key = JSON.stringify(items);
  const [state, setState] = useState<{ key: string; result: CartQuoteResult } | null>(null);
  useEffect(() => {
    let active = true;
    quoteShopCart(JSON.parse(key) as CartItem[])
      .then((result) => active && setState({ key, result }))
      .catch(() => active && setState({ key, result: { ok: false } }));
    return () => {
      active = false;
    };
  }, [key]);
  const current = state?.key === key ? state.result : null;
  return { quote: current?.ok ? current.quote : null, failed: current?.ok === false, loading: current === null };
}

export function CartView({ locale, t }: { locale: Locale; t: Dictionary["creatorShop"] }) {
  const items = useCart();
  const { quote, failed, loading } = useCartQuote(items);
  const c = t.cart;
  const money = (value: number) => format(t.price, { amount: formatShopAmount(value, locale) });
  const removeLabel = format(c.remove, { title: "" }).replace(/\s+/g, " ").trim();

  if (items.length === 0) {
    return (
      <div className="border-line rounded-[var(--radius-card)] border p-8 text-center">
        <p className="text-fg">{c.empty}</p>
        <ButtonLink href={localizedPath(locale, { route: "shop" })} className="mt-4">
          {c.emptyCta}
        </ButtonLink>
      </div>
    );
  }

  if (failed) return <p role="alert" className="bg-danger-soft text-danger rounded-[var(--radius-control)] px-4 py-3 text-sm font-medium">{c.error}</p>;
  if (loading || !quote) return <p role="status" className="text-fg-muted text-sm">{c.loading}</p>;

  return (
    <div className="grid gap-10 lg:grid-cols-[1fr_20rem]">
      <ul className="divide-line border-line divide-y border-y">
        {quote.lines.map((line) => {
          if (!line.available) {
            return (
              <li key={line.variantId} className="flex items-center justify-between gap-4 py-4">
                <p className="text-fg-muted text-sm">{c.unavailable}</p>
                <button type="button" onClick={() => removeFromCart(line.variantId)} className="text-accent min-h-11 text-sm font-semibold underline underline-offset-4">
                  {removeLabel}
                </button>
              </li>
            );
          }
          const title = localizedValue(line.title, locale);
          const variant = [localizedValue(line.color?.name, locale), localizedValue(line.size?.name, locale)].filter(Boolean).join(" · ");
          return (
            <li key={line.variantId} className="flex gap-4 py-5">
              <Link href={localizedPath(locale, { route: "creator-product", creator: line.creator.slug, product: line.slug })} className="bg-paper-100 w-24 shrink-0 overflow-hidden rounded-[var(--radius-control)] sm:w-32">
                <ShopProductVisual productKey={line.productKey} mockups={line.mockups} preview={line.preview} label="" seed={line.slug} sizes="128px" />
              </Link>
              <div className="flex min-w-0 flex-1 flex-col gap-1">
                <p className="text-fg font-semibold">{title}</p>
                <p className="text-fg-muted text-sm">{format(t.card.by, { name: line.creator.name })}</p>
                {variant ? <p className="text-fg-muted text-sm">{variant}</p> : null}
                <p className="text-fg-muted text-sm">{format(c.unitPrice, { price: money(line.unitPrice) })}</p>
                <div className="mt-2 flex flex-wrap items-center gap-3">
                  <label className="text-fg text-sm" htmlFor={`qty-${line.variantId}`}>
                    {c.quantity}
                  </label>
                  <select
                    id={`qty-${line.variantId}`}
                    value={line.quantity}
                    onChange={(event) => setCartQuantity(line.variantId, Number(event.target.value))}
                    className="border-line bg-surface text-fg min-h-11 rounded-[var(--radius-control)] border px-3 text-sm"
                  >
                    {Array.from({ length: MAX_LINE_QUANTITY }, (_, i) => i + 1).map((n) => (
                      <option key={n} value={n}>
                        {n}
                      </option>
                    ))}
                  </select>
                  <button type="button" onClick={() => removeFromCart(line.variantId)} aria-label={format(c.remove, { title })} className="text-accent min-h-11 px-1 text-sm font-semibold underline underline-offset-4">
                    {removeLabel}
                  </button>
                </div>
              </div>
              <p className="text-fg shrink-0 font-semibold tabular-nums">{money(line.lineTotal)}</p>
            </li>
          );
        })}
      </ul>

      <aside aria-labelledby="cart-summary" className="border-line h-fit rounded-[var(--radius-card)] border p-5">
        <h2 id="cart-summary" className="text-fg font-semibold">
          {c.summary}
        </h2>
        <CartTotals quote={quote} c={c} money={money} className="mt-4" />
        <ButtonLink href={localizedPath(locale, { route: "checkout" })} size="lg" className="mt-6 w-full">
          {c.checkout}
        </ButtonLink>
        <Link href={localizedPath(locale, { route: "shop" })} className="text-accent mt-3 inline-flex min-h-11 items-center text-sm font-semibold underline-offset-4 hover:underline">
          {c.continue}
        </Link>
      </aside>
    </div>
  );
}

/** Subtotal, delivery (flat fee, or "given at checkout" when none is set) and total. */
export function CartTotals({
  quote,
  c,
  money,
  className,
}: {
  quote: CartQuote;
  c: Dictionary["creatorShop"]["cart"];
  money: (value: number) => string;
  className?: string;
}) {
  return (
    <dl className={`space-y-2 text-sm ${className ?? ""}`}>
      <div className="flex justify-between gap-4">
        <dt className="text-fg-muted">{c.subtotal}</dt>
        <dd className="text-fg tabular-nums">{money(quote.subtotal)}</dd>
      </div>
      <div className="flex justify-between gap-4">
        <dt className="text-fg-muted">{c.shipping}</dt>
        {quote.shipping !== null ? (
          <dd className="text-fg tabular-nums">{money(quote.shipping)}</dd>
        ) : (
          <dd className="text-fg-muted text-end">{c.shippingLater}</dd>
        )}
      </div>
      {quote.shipping !== null && quote.total !== null ? (
        <div className="border-line flex justify-between gap-4 border-t pt-2">
          <dt className="text-fg font-semibold">{c.total}</dt>
          <dd className="text-fg font-semibold tabular-nums">{money(quote.total)}</dd>
        </div>
      ) : null}
    </dl>
  );
}
