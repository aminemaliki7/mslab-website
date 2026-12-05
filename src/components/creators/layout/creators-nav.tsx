"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";
import { cartCount, useCart } from "@/components/creators/shop/cart-store";
import { CloseIcon, MenuIcon } from "@/components/ui/icons";
import { format } from "@/i18n/format";
import { cn } from "@/lib/utils";

/** `match`: other paths of the same page (the internal route path a static page may report). */
export type CreatorsNavLink = { href: string; label: string; match?: string[] };

const isCurrent = (pathname: string | null, link: CreatorsNavLink) =>
  pathname !== null && [link.href, ...(link.match ?? [])].some((path) => pathname === path || pathname.startsWith(`${path}/`));

/** Text link with a hairline underline on the current page (MSLAB Creators "Édition", DESIGN_SYSTEM §13). */
const linkClass = (current: boolean) =>
  cn(
    "inline-flex min-h-11 items-center text-[13px] tracking-wide text-ink-900 underline-offset-[6px] transition-colors",
    current ? "underline decoration-1" : "text-ink-900/70 hover:text-ink-900 hover:underline hover:decoration-ink-900/30",
  );

/** The MSLAB Creators menu links (no hooks: also the Suspense fallback, with nothing marked current). */
export function CreatorsNavList({ links, pathname, className }: { links: CreatorsNavLink[]; pathname: string | null; className?: string }) {
  return (
    <ul className={cn("flex items-center gap-6", className)}>
      {links.map((link) => {
        const current = isCurrent(pathname, link);
        return (
          <li key={link.href} className="shrink-0">
            <Link href={link.href} aria-current={current ? "page" : undefined} className={linkClass(current)}>
              {link.label}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

/** Menu links with the current page marked. */
export function CreatorsNav(props: { links: CreatorsNavLink[]; className?: string }) {
  const pathname = usePathname();
  return <CreatorsNavList {...props} pathname={pathname} />;
}

/** "Panier (n)": the number of items in the browser cart, in the owner red when it is not empty. */
export function CartLink({ href, label, countLabel }: { href: string; label: string; countLabel: string }) {
  const count = cartCount(useCart());
  return (
    <Link
      href={href}
      aria-label={format(countLabel, { count })}
      className="text-ink-900 inline-flex min-h-11 shrink-0 items-center gap-1 text-[13px] tracking-wide underline-offset-[6px] hover:underline"
    >
      <span aria-hidden="true">{label}</span>
      <span aria-hidden="true" className={cn("tabular-nums", count > 0 ? "text-crimson-800" : "text-ink-900/60")}>
        ({count})
      </span>
    </Link>
  );
}

const toggleClass = "text-ink-900 -ms-2.5 inline-flex size-11 items-center justify-center";

/** Static stand-in until the path-aware menu streams in. */
export function CreatorsMenuFallback({ label }: { label: string }) {
  return (
    <button type="button" aria-label={label} aria-haspopup="dialog" className={toggleClass}>
      <MenuIcon width={22} height={22} />
    </button>
  );
}

/**
 * Phones and small tablets: a full-height menu sheet in a native modal `<dialog>` (focus is
 * trapped, Escape closes it, focus returns to the toggle). Closes on navigation.
 */
export function CreatorsMenu({
  links,
  secondary,
  labels,
  children,
}: {
  links: CreatorsNavLink[];
  /** Smaller links under the main list (application status, sign-in, main site). */
  secondary: CreatorsNavLink[];
  labels: { open: string; close: string; menu: string };
  /** The language links, rendered by the server header. */
  children?: React.ReactNode;
}) {
  const pathname = usePathname();
  const [openedOn, setOpenedOn] = useState<string | null>(null);
  const open = openedOn === pathname;
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  useEffect(() => {
    if (!open) return;
    // Close if the screen grows to the desktop header (rotation, window resize).
    const desktop = window.matchMedia("(min-width: 48rem)");
    const onDesktop = () => desktop.matches && setOpenedOn(null);
    desktop.addEventListener("change", onDesktop);
    return () => desktop.removeEventListener("change", onDesktop);
  }, [open]);

  return (
    <>
      <button type="button" aria-label={labels.open} aria-haspopup="dialog" aria-expanded={open} onClick={() => setOpenedOn(pathname)} className={toggleClass}>
        <MenuIcon width={22} height={22} />
      </button>
      <dialog
        ref={dialogRef}
        aria-labelledby={titleId}
        onClose={() => setOpenedOn(null)}
        className="bg-ivory text-ink-900 fixed inset-0 m-0 h-dvh max-h-none w-full max-w-none p-0 backdrop:bg-transparent"
      >
        <div className="flex min-h-full flex-col ps-[max(1rem,env(safe-area-inset-left))] pe-[max(1rem,env(safe-area-inset-right))] pb-[max(1.5rem,env(safe-area-inset-bottom))] sm:px-6">
          <div className="border-ink-900/15 flex h-14 items-center justify-between border-b">
            <p id={titleId} className="text-ink-900/70 text-[13px] tracking-wide">
              {labels.menu}
            </p>
            <button type="button" aria-label={labels.close} onClick={() => setOpenedOn(null)} className="text-ink-900 -me-2.5 inline-flex size-11 items-center justify-center">
              <CloseIcon width={22} height={22} />
            </button>
          </div>
          <nav aria-label={labels.menu} className="flex flex-1 flex-col">
            <ul className="mt-6">
              {links.map((link) => {
                const current = isCurrent(pathname, link);
                return (
                  <li key={link.href} className="border-ink-900/15 border-b">
                    <Link
                      href={link.href}
                      aria-current={current ? "page" : undefined}
                      onClick={() => setOpenedOn(null)}
                      className={cn("type-serif flex min-h-16 items-center text-3xl", current ? "text-ink-900" : "text-ink-900/75")}
                    >
                      {link.label}
                      {current ? <span aria-hidden="true" className="bg-crimson-800 ms-3 size-1.5 rounded-full" /> : null}
                    </Link>
                  </li>
                );
              })}
            </ul>
            <ul className="mt-6 space-y-1">
              {secondary.map((link) => (
                <li key={link.href}>
                  <Link href={link.href} onClick={() => setOpenedOn(null)} className="text-ink-900/75 hover:text-ink-900 inline-flex min-h-11 items-center text-sm">
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>
            <div className="border-ink-900/15 mt-auto border-t pt-4">{children}</div>
          </nav>
        </div>
      </dialog>
    </>
  );
}
