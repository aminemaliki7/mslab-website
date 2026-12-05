"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Container } from "@/components/ui/layout";
import { format } from "@/i18n/format";
import { cn } from "@/lib/utils";
import { cartCount, useCart } from "./cart-store";

type NavLink = { href: string; label: string };

/**
 * MSLAB Creators sub-navigation (D1: the shop is its own area; prices and the cart appear only
 * here, never in the B2B header). Shows the cart's item count from the browser cart.
 */
export function ShopNav({
  label,
  links,
  cart,
  apply,
}: {
  label: string;
  links: NavLink[];
  cart: { href: string; label: string; countLabel: string };
  apply: NavLink;
}) {
  const pathname = usePathname();
  const count = cartCount(useCart());
  const current = (href: string) => pathname === href || pathname.startsWith(`${href}/`);
  return (
    <nav aria-label={label} className="border-line bg-surface border-b">
      <Container className="flex items-center gap-2">
        {/* Links scroll sideways on phones; the cart stays visible outside the scrolling part. */}
        <div className="flex min-w-0 flex-1 items-center gap-1 overflow-x-auto">
        <span className="text-fg me-2 hidden shrink-0 py-3 text-sm font-semibold sm:inline">{label}</span>
        {links.map((link) => (
          <Link
            key={link.href}
            href={link.href}
            aria-current={current(link.href) ? "page" : undefined}
            className={cn(
              "inline-flex min-h-11 shrink-0 items-center rounded-full px-3 text-sm underline-offset-4 hover:underline",
              current(link.href) ? "text-fg font-semibold" : "text-fg-muted",
            )}
          >
            {link.label}
          </Link>
        ))}
        <Link href={apply.href} className="text-fg-muted inline-flex min-h-11 shrink-0 items-center rounded-full px-3 text-sm underline-offset-4 hover:underline">
          {apply.label}
        </Link>
        </div>
        <Link
          href={cart.href}
          aria-current={current(cart.href) ? "page" : undefined}
          aria-label={format(cart.countLabel, { count })}
          className="bg-primary text-on-primary hover:bg-primary-hover my-1.5 inline-flex min-h-11 shrink-0 items-center gap-2 rounded-full px-4 text-sm font-semibold"
        >
          <span aria-hidden="true">{cart.label}</span>
          <span aria-hidden="true" className="bg-on-primary/20 min-w-6 rounded-full px-1.5 text-center tabular-nums">
            {count}
          </span>
        </Link>
      </Container>
    </nav>
  );
}
