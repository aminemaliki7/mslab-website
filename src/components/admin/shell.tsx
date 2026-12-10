"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { LogoMark, Wordmark } from "@/components/layout/wordmark";
import { locate, mobileShortcuts, QUICK_CREATE, SIDEBAR_COOKIE, tabActive, visibleEntries, type NavEntry } from "@/features/admin/navigation";
import { shellDict, type AdminShellDict } from "@/features/admin/shell-dictionary";
import { signOut } from "@/features/admin/session-actions";
import { cn } from "@/lib/utils";
import { AdminLangSwitcher, useAdminT } from "./admin-i18n";
import { ChevronIcon, CloseIcon, ExternalIcon, GuideIcon, LogoutIcon, MenuIcon, NavIconGlyph, PanelIcon, PlusIcon, SearchIcon } from "./icons";

type Props = {
  permissions: string[];
  counts: { requests: number; messages: number; unread: number };
  user: { name: string; initials: string; role: string };
  initialCollapsed: boolean;
  children: ReactNode;
};

function useShellT(): { s: AdminShellDict; lang: ReturnType<typeof useAdminT>["lang"] } {
  const { lang } = useAdminT();
  return { s: shellDict(lang), lang };
}

/**
 * Application shell of the back office (ADR-029, simplified): a short menu of daily entries (+ a
 * folded "More" group), the entry's pages as tabs above the content, a top bar (language, search,
 * quick create, notifications), and on phones a bottom bar + full-screen menu.
 * Navigation is filtered by permissions for convenience only — pages and RLS enforce access.
 */
export function AdminShell({ permissions, counts, user, initialCollapsed, children }: Props) {
  const { s } = useShellT();
  const [collapsed, setCollapsed] = useState(initialCollapsed);
  const set = new Set(permissions);

  function toggle() {
    const next = !collapsed;
    setCollapsed(next);
    document.cookie = `${SIDEBAR_COOKIE}=${next ? "1" : "0"}; path=/admin; max-age=31536000; samesite=lax`;
  }

  return (
    <div data-collapsed={collapsed} className={cn("min-h-dvh lg:grid print:block", collapsed ? "lg:grid-cols-[4.25rem_minmax(0,1fr)]" : "lg:grid-cols-[15.5rem_minmax(0,1fr)]")}>
      {/* Desktop sidebar */}
      <aside className="border-line bg-bg sticky top-0 hidden h-dvh flex-col border-e lg:flex print:hidden">
        <div className={cn("border-line flex h-14 shrink-0 items-center border-b", collapsed ? "justify-center px-2" : "justify-between px-4")}>
          {collapsed ? null : (
            <Link href="/admin" aria-label={s.entries.today} className="flex items-center">
              <Wordmark className="h-8" />
            </Link>
          )}
          <button
            type="button"
            onClick={toggle}
            aria-label={collapsed ? s.ui.expand : s.ui.collapse}
            aria-expanded={!collapsed}
            title={collapsed ? s.ui.expand : s.ui.collapse}
            className="text-fg-muted hover:bg-surface-strong hover:text-fg inline-flex size-8 items-center justify-center rounded-[var(--radius-control)]"
          >
            {collapsed ? <LogoMark className="h-5" /> : <PanelIcon />}
          </button>
        </div>
        <div className={cn("min-h-0 flex-1 overflow-y-auto py-4", collapsed ? "px-2" : "px-3")}>
          <SidebarNav permissions={set} counts={counts} collapsed={collapsed} />
        </div>
        <div className="border-line shrink-0 border-t p-2">
          <AccountMenu user={user} collapsed={collapsed} placement="up" />
        </div>
      </aside>

      <div className="flex min-w-0 flex-col">
        <TopBar permissions={set} counts={counts} user={user} />
        <main className="min-w-0 flex-1 px-4 pt-4 pb-28 sm:px-6 lg:px-8 lg:pt-5 lg:pb-12 print:p-0">
          <SectionTabs permissions={set} />
          {children}
        </main>
      </div>

      <MobileBar permissions={set} counts={counts} user={user} />
    </div>
  );
}

// ─── Sidebar navigation ─────────────────────────────────────────────────────

function SidebarNav({ permissions, counts, collapsed, flat, onNavigate }: { permissions: ReadonlySet<string>; counts: Props["counts"]; collapsed?: boolean; flat?: boolean; onNavigate?: () => void }) {
  const pathname = usePathname();
  const { s } = useShellT();
  const entries = visibleEntries(permissions);
  const main = entries.filter((e) => !e.more);
  const more = entries.filter((e) => e.more);
  const inMore = more.some((e) => e.tabs.some((t) => tabActive(t, pathname)));
  const link = (e: NavEntry) => (
    <li key={e.key}>
      <NavLink entry={e} label={s.entries[e.key]} active={e.tabs.some((t) => tabActive(t, pathname))} badge={e.badge ? counts.requests + counts.messages : 0} collapsed={collapsed} onNavigate={onNavigate} newLabel={s.ui.newRecord} />
    </li>
  );
  return (
    <nav aria-label={s.ui.menu}>
      <ul className="space-y-1">{main.map(link)}</ul>
      {more.length > 0 ? (
        // Icon-only sidebar and the phone menu (already "More") list them openly after a divider.
        collapsed || flat ? (
          <ul className="border-line mt-3 space-y-1 border-t pt-3">{more.map(link)}</ul>
        ) : (
          <details open={inMore} className="group border-line mt-3 border-t pt-3">
            <summary className="text-fg-muted hover:bg-surface hover:text-fg flex min-h-10 cursor-pointer list-none items-center gap-3 rounded-[var(--radius-control)] px-3 text-sm font-medium transition-colors pointer-coarse:min-h-11 [&::-webkit-details-marker]:hidden">
              <span className="shrink-0">
                <MenuIcon size={20} />
              </span>
              <span className="min-w-0 flex-1 truncate">{s.ui.more}</span>
              <ChevronIcon size={16} className="text-fg-subtle shrink-0 transition-transform group-open:rotate-90 rtl:-scale-x-100 rtl:group-open:rotate-90" />
            </summary>
            <ul className="mt-1 space-y-1">{more.map(link)}</ul>
          </details>
        )
      ) : null}
    </nav>
  );
}

function NavLink({ entry, label, active, badge, collapsed, onNavigate, newLabel }: { entry: NavEntry; label: string; active: boolean; badge: number; collapsed?: boolean; onNavigate?: () => void; newLabel: string }) {
  return (
    <Link
      href={entry.tabs[0].href}
      onClick={onNavigate}
      aria-current={active ? "page" : undefined}
      title={collapsed ? label : undefined}
      className={cn(
        "relative flex min-h-10 items-center gap-3 rounded-[var(--radius-control)] px-3 text-sm font-medium transition-colors pointer-coarse:min-h-11",
        collapsed && "justify-center px-0",
        active ? "bg-accent-soft text-fg" : "text-fg-muted hover:bg-surface hover:text-fg",
      )}
    >
      {active ? <span aria-hidden="true" className="bg-primary absolute inset-y-2 start-0 w-[3px] rounded-full" /> : null}
      <span className={cn("shrink-0", active ? "text-primary" : "")}>
        <NavIconGlyph name={entry.icon} size={20} />
      </span>
      <span className={collapsed ? "sr-only" : "min-w-0 flex-1 truncate"}>{label}</span>
      {badge > 0 ? (
        <span className={cn("bg-primary text-on-primary rounded-full px-1.5 text-[0.6875rem] leading-5 font-semibold tabular-nums", collapsed && "absolute -top-0.5 end-0.5 px-1 leading-4")}>
          <span aria-hidden="true">{badge > 99 ? "99+" : badge}</span>
          <span className="sr-only">
            {badge} {newLabel}
          </span>
        </span>
      ) : null}
    </Link>
  );
}

const FADE_LTR = {
  both: "max-md:[mask-image:linear-gradient(to_right,transparent,#000_2rem,#000_calc(100%-2rem),transparent)]",
  end: "max-md:[mask-image:linear-gradient(to_right,#000_calc(100%-2rem),transparent)]",
  start: "max-md:[mask-image:linear-gradient(to_right,transparent,#000_2rem)]",
} as const;
const FADE_RTL = {
  both: "max-md:[mask-image:linear-gradient(to_left,transparent,#000_2rem,#000_calc(100%-2rem),transparent)]",
  end: "max-md:[mask-image:linear-gradient(to_left,#000_calc(100%-2rem),transparent)]",
  start: "max-md:[mask-image:linear-gradient(to_left,transparent,#000_2rem)]",
} as const;

/**
 * The current entry's pages as tabs (only when it has more than one page the member can open).
 * Phones: the row scrolls sideways — the current tab is scrolled into view and the edges fade
 * when more tabs are hidden — and record pages (an order, a product…) drop the row: their back
 * link already leads to the list, and the screen space goes to the record.
 */
function SectionTabs({ permissions }: { permissions: ReadonlySet<string> }) {
  const pathname = usePathname();
  const { s } = useShellT();
  const ref = useRef<HTMLElement>(null);
  const [edges, setEdges] = useState({ start: false, end: false, rtl: false });
  const found = locate(pathname, visibleEntries(permissions));
  const onRecord = Boolean(found && pathname !== found.tab.href && !(found.tab.also ?? []).some((p) => pathname === p));

  useEffect(() => {
    const nav = ref.current;
    if (!nav) return;
    const update = () => {
      const max = nav.scrollWidth - nav.clientWidth;
      const pos = Math.abs(nav.scrollLeft); // negative in right-to-left
      setEdges({ start: pos > 2, end: max - pos > 2, rtl: getComputedStyle(nav).direction === "rtl" });
    };
    nav.querySelector('[aria-current="page"]')?.scrollIntoView({ block: "nearest", inline: "center" });
    update();
    nav.addEventListener("scroll", update, { passive: true });
    window.addEventListener("resize", update);
    return () => {
      nav.removeEventListener("scroll", update);
      window.removeEventListener("resize", update);
    };
  }, [pathname]);

  if (!found || found.entry.tabs.length < 2) return null;
  // Literal class names (Tailwind only generates what it finds in the source). "Before" is the
  // reading start: the left edge in French/English, the right edge in Arabic.
  const fade = !edges.end && !edges.start ? "" : edges.rtl ? FADE_RTL[edges.start && edges.end ? "both" : edges.end ? "end" : "start"] : FADE_LTR[edges.start && edges.end ? "both" : edges.end ? "end" : "start"];
  return (
    <nav
      ref={ref}
      aria-label={s.entries[found.entry.key]}
      className={cn(
        "border-line -mx-4 -mt-1 mb-5 overflow-x-auto overflow-y-hidden border-b px-4 [scrollbar-width:none] sm:mx-0 sm:px-0 print:hidden [&::-webkit-scrollbar]:hidden",
        fade,
        onRecord && "max-md:hidden",
      )}
    >
      <ul className="flex min-w-max gap-1">
        {found.entry.tabs.map((t) => {
          const current = t === found.tab;
          return (
            <li key={t.href}>
              <Link
                href={t.href}
                aria-current={current ? "page" : undefined}
                className={cn(
                  "-mb-px inline-flex min-h-10 items-center border-b-2 px-3 text-sm font-medium whitespace-nowrap pointer-coarse:min-h-11",
                  current ? "border-primary text-fg" : "text-fg-muted hover:text-fg border-transparent",
                )}
              >
                {s.tabs[t.key]}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

// ─── Top bar ────────────────────────────────────────────────────────────────

function TopBar({ permissions, counts, user }: { permissions: ReadonlySet<string>; counts: Props["counts"]; user: Props["user"] }) {
  const { s, lang } = useShellT();
  const quick = QUICK_CREATE.filter((q) => permissions.has(q.permission));
  return (
    <header className="border-line bg-bg/95 sticky top-0 z-30 flex h-14 shrink-0 items-center gap-2 border-b px-3 backdrop-blur sm:px-4 lg:px-6 print:hidden">
      <Link href="/admin" aria-label={s.entries.today} className="me-1 flex items-center lg:hidden">
        <Wordmark className="h-6" />
      </Link>
      <Breadcrumbs />
      <div className="ms-auto flex items-center gap-2">
        {/* Interface language in sight on desktop; phones and tablets have it in the account menu. */}
        <AdminLangSwitcher current={lang} label={s.ui.language} className="hidden lg:block" />
        <form action="/admin/search" method="get" role="search" className="relative hidden md:block">
          <label htmlFor="admin-search" className="sr-only">
            {s.ui.search}
          </label>
          <span className="text-fg-subtle pointer-events-none absolute inset-y-0 start-2.5 flex items-center">
            <SearchIcon size={16} />
          </span>
          <input
            id="admin-search"
            name="q"
            type="search"
            minLength={2}
            placeholder={s.ui.searchPlaceholder}
            className="border-line-strong bg-surface focus:bg-bg h-9 w-56 rounded-[var(--radius-control)] border ps-8 pe-3 text-[0.8125rem] xl:w-72"
          />
        </form>
        <Link href="/admin/search" aria-label={s.ui.search} className="text-fg-muted hover:bg-surface-strong hover:text-fg inline-flex size-9 items-center justify-center rounded-[var(--radius-control)] md:hidden pointer-coarse:size-11">
          <SearchIcon />
        </Link>
        {quick.length > 0 ? (
          <Popover
            label={s.ui.quickCreateLabel}
            summary={
              <span className="bg-primary text-on-primary hover:bg-primary-hover inline-flex h-9 items-center justify-center gap-1.5 rounded-[var(--radius-control)] text-[0.8125rem] font-medium max-sm:w-9 sm:px-3 pointer-coarse:h-11 max-sm:pointer-coarse:w-11">
                <PlusIcon size={16} />
                <span className="max-sm:sr-only">{s.ui.quickCreate}</span>
              </span>
            }
          >
            <ul className="py-1">
              {quick.map((q) => (
                <li key={q.href}>
                  <Link href={q.href} className="hover:bg-surface flex min-h-9 items-center px-3 text-[0.8125rem] pointer-coarse:min-h-11">
                    {s.quick[q.key]}
                  </Link>
                </li>
              ))}
            </ul>
          </Popover>
        ) : null}
        <Link
          href="/admin/notifications"
          aria-label={counts.unread > 0 ? `${s.items.notifications} (${counts.unread})` : s.items.notifications}
          className="text-fg-muted hover:bg-surface-strong hover:text-fg relative inline-flex size-9 items-center justify-center rounded-[var(--radius-control)] pointer-coarse:size-11"
        >
          <NavIconGlyph name="bell" size={20} />
          {counts.unread > 0 ? (
            <span aria-hidden="true" className="bg-danger absolute top-1 end-1 min-w-4 rounded-full px-1 text-center text-[0.625rem] leading-4 font-semibold text-white tabular-nums">
              {counts.unread > 99 ? "99+" : counts.unread}
            </span>
          ) : null}
        </Link>
        <div className="lg:hidden">
          <AccountMenu user={user} compact placement="down" />
        </div>
      </div>
    </header>
  );
}

function Breadcrumbs() {
  const pathname = usePathname();
  const { s } = useShellT();
  const found = locate(pathname);
  if (!found) return null;
  const { entry, tab } = found;
  const deeper = pathname !== tab.href && !(tab.also ?? []).some((p) => pathname === p);
  const tail = deeper ? (pathname.endsWith("/new") ? s.ui.newRecord : s.ui.record) : null;
  const chevron = (
    <li aria-hidden="true" className="shrink-0">
      <ChevronIcon size={14} className="rtl:-scale-x-100" />
    </li>
  );
  return (
    <nav aria-label={s.ui.breadcrumb} className="hidden min-w-0 md:block">
      <ol className="text-fg-muted flex min-w-0 items-center gap-1.5 text-[0.8125rem]">
        <li className={cn("min-w-0 truncate", !tail && "text-fg font-medium")}>{s.entries[entry.key]}</li>
        {tail ? (
          <>
            {chevron}
            <li className="shrink-0">
              <Link href={tab.href} className="hover:text-fg">
                {s.tabs[tab.key]}
              </Link>
            </li>
            {chevron}
            <li aria-current="page" className="text-fg shrink-0 font-medium">
              {tail}
            </li>
          </>
        ) : null}
      </ol>
    </nav>
  );
}

// ─── Account menu ───────────────────────────────────────────────────────────

function AccountMenu({ user, collapsed, compact, placement }: { user: Props["user"]; collapsed?: boolean; compact?: boolean; placement: "up" | "down" }) {
  const { s, lang } = useShellT();
  const avatar = (
    <span aria-hidden="true" className="bg-surface-strong text-fg grid size-8 shrink-0 place-items-center rounded-full text-xs font-semibold">
      {user.initials}
    </span>
  );
  return (
    <Popover
      label={s.ui.account}
      placement={placement}
      align={compact ? "end" : "start"}
      summary={
        compact ? (
          <span className="inline-flex size-9 items-center justify-center pointer-coarse:size-11">{avatar}</span>
        ) : (
          <span className={cn("hover:bg-surface flex w-full items-center gap-2.5 rounded-[var(--radius-control)] p-1.5 text-start", collapsed && "justify-center")}>
            {avatar}
            {collapsed ? (
              <span className="sr-only">{user.name}</span>
            ) : (
              <span className="min-w-0 flex-1">
                <span dir="auto" className="text-fg block truncate text-[0.8125rem] font-medium">{user.name}</span>
                <span className="text-fg-muted block truncate text-xs">{user.role}</span>
              </span>
            )}
          </span>
        )
      }
      width="w-64"
    >
      <div className="border-line border-b px-3 py-2.5">
        <p dir="auto" className="text-fg truncate text-[0.8125rem] font-medium">{user.name}</p>
        <p className="text-fg-muted text-xs">{user.role}</p>
      </div>
      <div className="border-line border-b px-3 py-2.5">
        <p className="text-fg-muted mb-1.5 text-xs">{s.ui.language}</p>
        <AdminLangSwitcher current={lang} label={s.ui.language} />
      </div>
      <ul className="py-1">
        <li>
          <Link href="/admin/guide" className="hover:bg-surface flex min-h-9 items-center gap-2 px-3 text-[0.8125rem] pointer-coarse:min-h-11">
            <GuideIcon size={16} />
            {s.ui.guide}
          </Link>
        </li>
        <li>
          <a href="/fr" target="_blank" rel="noopener" className="hover:bg-surface flex min-h-9 items-center gap-2 px-3 text-[0.8125rem] pointer-coarse:min-h-11">
            <ExternalIcon size={16} />
            {s.ui.viewSite}
          </a>
        </li>
        <li>
          <form action={signOut}>
            <button type="submit" className="hover:bg-surface text-danger flex min-h-9 w-full items-center gap-2 px-3 text-start text-[0.8125rem] pointer-coarse:min-h-11">
              <LogoutIcon size={16} />
              {s.ui.signOut}
            </button>
          </form>
        </li>
      </ul>
    </Popover>
  );
}

// ─── Phone bottom bar + full menu ───────────────────────────────────────────

function MobileBar({ permissions, counts, user }: { permissions: ReadonlySet<string>; counts: Props["counts"]; user: Props["user"] }) {
  const pathname = usePathname();
  const { s, lang } = useShellT();
  const dialog = useRef<HTMLDialogElement>(null);
  const entries = visibleEntries(permissions);
  const shortcuts = mobileShortcuts(permissions)
    .map((key) => entries.find((e) => e.key === key))
    .filter((e): e is NavEntry => Boolean(e));
  const close = () => dialog.current?.close();
  // Navigating closes the menu.
  useEffect(() => {
    dialog.current?.close();
  }, [pathname]);
  const tab = "relative flex min-h-14 min-w-0 flex-1 flex-col items-center justify-center gap-1 text-[0.6875rem] font-medium transition-colors";
  const label = (text: string) => <span className="max-w-full truncate px-1">{text}</span>;
  return (
    <>
      <nav aria-label={s.ui.menu} className="border-line bg-bg fixed inset-x-0 bottom-0 z-30 border-t pb-[env(safe-area-inset-bottom)] lg:hidden print:hidden">
        <ul className="flex">
          {shortcuts.map((e) => {
            const active = e.tabs.some((t) => tabActive(t, pathname));
            return (
              <li key={e.key} className="flex flex-1">
                <Link href={e.tabs[0].href} aria-current={active ? "page" : undefined} className={cn(tab, active ? "text-primary" : "text-fg-muted hover:text-fg")}>
                  {active ? <span aria-hidden="true" className="bg-primary absolute inset-x-1/4 top-0 h-0.5 rounded-b-full" /> : null}
                  <span className={cn("grid h-7 w-12 place-items-center rounded-full", active && "bg-accent-soft")}>
                    <NavIconGlyph name={e.icon} size={22} />
                  </span>
                  {label(s.entries[e.key])}
                </Link>
              </li>
            );
          })}
          <li className="flex flex-1">
            <button type="button" onClick={() => dialog.current?.showModal()} className={cn(tab, "text-fg-muted hover:text-fg")} aria-haspopup="dialog">
              <span className="grid h-7 w-12 place-items-center rounded-full">
                <MenuIcon size={22} />
              </span>
              {label(s.ui.more)}
            </button>
          </li>
        </ul>
      </nav>
      <dialog
        ref={dialog}
        aria-label={s.ui.menu}
        onClick={(e) => {
          if (e.target === e.currentTarget) close();
        }}
        // Full width on phones (no sliver of page), a side sheet from tablet width.
        className="bg-bg text-fg m-0 ms-auto h-dvh max-h-dvh w-full max-w-none p-0 backdrop:bg-black/40 sm:w-[22rem] sm:border-s sm:border-line lg:hidden"
      >
        <div className="flex h-full flex-col">
          <div className="border-line flex h-14 shrink-0 items-center justify-between gap-3 border-b ps-4 pe-2">
            <Wordmark className="h-7" />
            <button type="button" onClick={close} aria-label={s.ui.close} className="hover:bg-surface-strong inline-flex size-11 items-center justify-center rounded-[var(--radius-control)]">
              <CloseIcon />
            </button>
          </div>
          <div className="border-line flex items-center gap-3 border-b px-4 py-3">
            <span aria-hidden="true" className="bg-surface-strong text-fg grid size-10 shrink-0 place-items-center rounded-full text-sm font-semibold">
              {user.initials}
            </span>
            <span className="min-w-0 flex-1">
              <span dir="auto" className="block truncate text-sm font-medium">{user.name}</span>
              <span className="text-fg-muted block truncate text-xs">{user.role}</span>
            </span>
            <AdminLangSwitcher current={lang} label={s.ui.language} />
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto px-3 py-4">
            <SidebarNav permissions={permissions} counts={counts} flat onNavigate={close} />
          </div>
          <ul className="border-line shrink-0 border-t px-3 py-2 pb-[max(0.5rem,env(safe-area-inset-bottom))]">
            <li>
              <Link href="/admin/guide" onClick={close} className="text-fg-muted hover:bg-surface hover:text-fg flex min-h-11 items-center gap-3 rounded-[var(--radius-control)] px-3 text-sm font-medium">
                <GuideIcon size={20} />
                {s.ui.guide}
              </Link>
            </li>
            <li>
              <a href="/fr" target="_blank" rel="noopener" className="text-fg-muted hover:bg-surface hover:text-fg flex min-h-11 items-center gap-3 rounded-[var(--radius-control)] px-3 text-sm font-medium">
                <ExternalIcon size={20} />
                {s.ui.viewSite}
              </a>
            </li>
            <li>
              <form action={signOut}>
                <button type="submit" className="text-danger hover:bg-surface flex min-h-11 w-full items-center gap-3 rounded-[var(--radius-control)] px-3 text-start text-sm font-medium">
                  <LogoutIcon size={20} />
                  {s.ui.signOut}
                </button>
              </form>
            </li>
          </ul>
        </div>
      </dialog>
    </>
  );
}

// ─── Popover (details/summary, closes on outside click, Escape, navigation) ─

function Popover({ label, summary, children, placement = "down", align = "end", width = "w-56" }: { label: string; summary: ReactNode; children: ReactNode; placement?: "up" | "down"; align?: "start" | "end"; width?: string }) {
  const ref = useRef<HTMLDetailsElement>(null);
  const pathname = usePathname();
  useEffect(() => {
    if (ref.current) ref.current.open = false;
  }, [pathname]);
  useEffect(() => {
    const onDown = (e: PointerEvent) => {
      if (ref.current?.open && !ref.current.contains(e.target as Node)) ref.current.open = false;
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && ref.current?.open) {
        ref.current.open = false;
        ref.current.querySelector("summary")?.focus();
      }
    };
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, []);
  return (
    <details ref={ref} className="relative">
      <summary aria-label={label} className="flex cursor-pointer list-none rounded-[var(--radius-control)] [&::-webkit-details-marker]:hidden">
        {summary}
      </summary>
      <div
        className={cn(
          "border-line bg-bg absolute z-40 overflow-hidden rounded-[var(--radius-card)] border shadow-[0_8px_24px_-8px_rgb(16_24_40/0.18)]",
          width,
          placement === "up" ? "bottom-full mb-1.5" : "top-full mt-1.5",
          align === "end" ? "end-0" : "start-0",
        )}
      >
        {children}
      </div>
    </details>
  );
}

