"use client";

import Link from "next/link";
import { useId, useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { formatShopAmount, localizedValue, MAX_LINE_QUANTITY, type ShopVariant } from "@/features/creators/shop-schema";
import type { Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/dictionaries";
import { format } from "@/i18n/format";
import { cn } from "@/lib/utils";
import { addToCart } from "./cart-store";

/**
 * Colour / size / quantity picker for a creator product. The price shown is the one the server
 * sent for the chosen size; the cart only stores the variant id and the quantity.
 */
export function AddToCart({
  variants,
  locale,
  cartHref,
  t,
}: {
  variants: ShopVariant[];
  locale: Locale;
  cartHref: string;
  t: Dictionary["creatorShop"];
}) {
  const id = useId();
  const sellable = useMemo(() => variants.filter((v) => v.price !== null), [variants]);
  const colors = useMemo(() => unique(sellable.map((v) => v.color)), [sellable]);
  const [colorId, setColorId] = useState<string | null>(colors[0]?.id ?? null);
  const sizes = useMemo(() => unique(sellable.filter((v) => (v.color?.id ?? null) === colorId).map((v) => v.size)), [sellable, colorId]);
  const [sizeId, setSizeId] = useState<string | null>(sizes.length === 1 ? sizes[0]!.id : null);
  const [quantity, setQuantity] = useState(1);
  const [status, setStatus] = useState<"idle" | "added" | "needSize">("idle");

  if (sellable.length === 0) return <p className="text-fg-muted border-line rounded-[var(--radius-card)] border p-4 text-sm">{t.product.unavailable}</p>;

  const needsSize = sizes.length > 0;
  const variant = sellable.find((v) => (v.color?.id ?? null) === colorId && (v.size?.id ?? null) === (needsSize ? sizeId : null));
  const shownPrice = variant?.price ?? Math.min(...sellable.filter((v) => (v.color?.id ?? null) === colorId).map((v) => v.price ?? Infinity));
  const p = t.product;

  function add() {
    if (!variant) {
      setStatus("needSize");
      return;
    }
    addToCart(variant.id, quantity);
    setStatus("added");
  }

  return (
    <div className="space-y-6">
      <p className="text-fg text-2xl font-semibold tabular-nums">
        {Number.isFinite(shownPrice) ? format(t.price, { amount: formatShopAmount(shownPrice, locale) }) : null}
      </p>

      {colors.length > 0 ? (
        <fieldset>
          <legend className="text-fg mb-2 text-sm font-semibold">
            {p.color} : <span className="font-normal">{localizedValue(colors.find((c) => c.id === colorId)?.name, locale)}</span>
          </legend>
          <div className="flex flex-wrap gap-2">
            {colors.map((c) => (
              <label key={c.id} className="cursor-pointer">
                <input
                  type="radio"
                  name={`${id}-color`}
                  value={c.id}
                  checked={colorId === c.id}
                  onChange={() => {
                    setColorId(c.id);
                    setSizeId(null);
                    setStatus("idle");
                  }}
                  className="peer sr-only"
                />
                <span className="border-line peer-checked:border-fg peer-focus-visible:ring-primary inline-flex min-h-11 items-center gap-2 rounded-full border-2 px-3 text-sm peer-focus-visible:ring-2">
                  <span aria-hidden="true" className="border-line size-5 rounded-full border" style={{ backgroundColor: c.hex ?? undefined }} />
                  {localizedValue(c.name, locale)}
                </span>
              </label>
            ))}
          </div>
        </fieldset>
      ) : null}

      {needsSize ? (
        <fieldset aria-describedby={status === "needSize" ? `${id}-size-error` : undefined}>
          <legend className="text-fg mb-2 text-sm font-semibold">{p.size}</legend>
          <div className="flex flex-wrap gap-2">
            {sizes.map((s) => (
              <label key={s.id} className="cursor-pointer">
                <input
                  type="radio"
                  name={`${id}-size`}
                  value={s.id}
                  checked={sizeId === s.id}
                  onChange={() => {
                    setSizeId(s.id);
                    setStatus("idle");
                  }}
                  className="peer sr-only"
                />
                <span className="border-line peer-checked:border-fg peer-checked:bg-fg peer-checked:text-paper-50 peer-focus-visible:ring-primary inline-flex min-h-11 min-w-12 items-center justify-center rounded-full border-2 px-3 text-sm font-semibold peer-focus-visible:ring-2">
                  {localizedValue(s.name, locale)}
                </span>
              </label>
            ))}
          </div>
          {status === "needSize" ? (
            <p id={`${id}-size-error`} role="alert" className="text-danger mt-2 text-sm font-medium">
              {p.chooseSize}
            </p>
          ) : null}
        </fieldset>
      ) : null}

      <div className="flex flex-wrap items-end gap-3">
        <div>
          <span id={`${id}-qty`} className="text-fg mb-2 block text-sm font-semibold">
            {p.quantity}
          </span>
          <div role="group" aria-labelledby={`${id}-qty`} className="border-line inline-flex items-center rounded-full border">
            <button type="button" aria-label={p.decrease} disabled={quantity <= 1} onClick={() => setQuantity((q) => Math.max(1, q - 1))} className="text-fg grid size-11 place-items-center rounded-full text-lg disabled:opacity-40">
              −
            </button>
            <output aria-live="polite" className="text-fg min-w-8 text-center font-semibold tabular-nums">
              {quantity}
            </output>
            <button type="button" aria-label={p.increase} disabled={quantity >= MAX_LINE_QUANTITY} onClick={() => setQuantity((q) => Math.min(MAX_LINE_QUANTITY, q + 1))} className="text-fg grid size-11 place-items-center rounded-full text-lg disabled:opacity-40">
              +
            </button>
          </div>
        </div>
        <Button size="lg" onClick={add} className="flex-1 sm:flex-none">
          {p.add}
        </Button>
      </div>

      <p role="status" className={cn("text-sm", status === "added" ? "text-fg" : "sr-only")}>
        {status === "added" ? (
          <>
            {p.added}{" "}
            <Link href={cartHref} className="text-accent inline-flex min-h-11 items-center font-semibold underline underline-offset-4">
              {p.viewCart}
            </Link>
          </>
        ) : null}
      </p>
    </div>
  );
}

function unique<T extends { id: string }>(items: Array<T | null>): T[] {
  const seen = new Map<string, T>();
  for (const item of items) if (item && !seen.has(item.id)) seen.set(item.id, item);
  return [...seen.values()];
}
