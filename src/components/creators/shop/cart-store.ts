"use client";

import { useSyncExternalStore } from "react";
import { cartItemsSchema, MAX_CART_LINES, MAX_LINE_QUANTITY, type CartItem } from "@/features/creators/shop-schema";

/**
 * MSLAB Creators cart, kept in the visitor's browser (docs/CREATOR_SHOP_PROPOSAL.md §4.1):
 * variant ids and quantities only — no price, no personal data. Prices and availability always
 * come from the server (shop_cart_quote). Shared between tabs through the storage event.
 */
const KEY = "mslab-creators-cart-v1";
const EVENT = "mslab-cart-change";
const EMPTY: CartItem[] = [];

let snapshot: { raw: string | null; items: CartItem[] } = { raw: null, items: EMPTY };

function read(): CartItem[] {
  let raw: string | null = null;
  try {
    raw = window.localStorage.getItem(KEY);
  } catch {
    return EMPTY;
  }
  if (raw === snapshot.raw) return snapshot.items;
  let items: CartItem[] = EMPTY;
  try {
    const parsed = cartItemsSchema.safeParse(raw ? JSON.parse(raw) : []);
    items = parsed.success ? parsed.data : EMPTY;
  } catch {
    items = EMPTY;
  }
  snapshot = { raw, items };
  return items;
}

function write(items: CartItem[]) {
  try {
    window.localStorage.setItem(KEY, JSON.stringify(items.slice(0, MAX_CART_LINES)));
  } catch {
    // Storage full or disabled: the cart simply does not persist.
  }
  window.dispatchEvent(new Event(EVENT));
}

function subscribe(onChange: () => void) {
  const onStorage = (event: StorageEvent) => {
    if (event.key === KEY) onChange();
  };
  window.addEventListener("storage", onStorage);
  window.addEventListener(EVENT, onChange);
  return () => {
    window.removeEventListener("storage", onStorage);
    window.removeEventListener(EVENT, onChange);
  };
}

/** Cart items (empty during server rendering and before hydration). */
export function useCart(): CartItem[] {
  return useSyncExternalStore(subscribe, read, () => EMPTY);
}

export function cartCount(items: CartItem[]): number {
  return items.reduce((sum, item) => sum + item.quantity, 0);
}

const clamp = (quantity: number) => Math.min(Math.max(Math.trunc(quantity), 1), MAX_LINE_QUANTITY);

export function addToCart(variantId: string, quantity: number) {
  const items = read();
  const existing = items.find((item) => item.variantId === variantId);
  if (existing) {
    write(items.map((item) => (item.variantId === variantId ? { ...item, quantity: clamp(item.quantity + quantity) } : item)));
  } else if (items.length < MAX_CART_LINES) {
    write([...items, { variantId, quantity: clamp(quantity) }]);
  }
}

export function setCartQuantity(variantId: string, quantity: number) {
  write(read().map((item) => (item.variantId === variantId ? { ...item, quantity: clamp(quantity) } : item)));
}

export function removeFromCart(variantId: string) {
  write(read().filter((item) => item.variantId !== variantId));
}

/** Empty the cart (after an order is recorded). */
export function clearCart() {
  write([]);
}
