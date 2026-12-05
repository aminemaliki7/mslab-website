/**
 * Back-office navigation (ADR-029, simplified 2026-11-28 at the owner's request): a short menu of
 * six daily entries, each grouping its related pages as tabs, plus a folded "More" group for what
 * is rarely needed at the counter (website, team, settings). Pure module (client shell + server).
 *
 * Entries and tabs are filtered by the member's permissions. That is convenience only: every page
 * and action re-checks with requireAdmin()/requirePermission(), and RLS is the real boundary.
 * Modules without a backend yet (priced quotes, invoices, social media) are not listed.
 */
import { CREATORS_ENABLED } from "@/config/features";
import type { AdminShellDict } from "./shell-dictionary";

export type NavIcon =
  | "home" | "bell" | "users" | "inbox" | "mail" | "receipt" | "card" | "factory" | "box" | "folder" | "list" | "brush"
  | "stack" | "swap" | "truck" | "building" | "chart" | "wallet" | "trend" | "file" | "journal" | "check" | "lock"
  | "shield" | "activity" | "gear" | "tag" | "hash" | "globe";

export type NavTab = {
  href: string;
  key: keyof AdminShellDict["tabs"];
  /** Any one of these permissions shows the tab (none = every signed-in member). */
  permission?: string | string[];
  /** Active only on this exact path (plus `also` prefixes). */
  exact?: boolean;
  also?: string[];
};

export type NavEntry = {
  key: keyof AdminShellDict["entries"];
  icon: NavIcon;
  tabs: NavTab[];
  badge?: "inbox";
  /** Folded under "More" in the menu. */
  more?: boolean;
};

/** Cookie remembering a collapsed desktop sidebar ("1"). Not sensitive. */
export const SIDEBAR_COOKIE = "mslab-admin-sidebar";

const REQUESTS = ["requests.read", "requests.read.custom", "requests.read.digital"];
const BUSINESS = "business.read";
const SITE = "site.content.manage";

export const NAV: NavEntry[] = [
  { key: "today", icon: "home", tabs: [{ href: "/admin", key: "today", exact: true }] },
  {
    key: "sales",
    icon: "receipt",
    tabs: [
      // "Vendre" (scan screen) belongs to the sales list.
      { href: "/admin/sales/orders", key: "orders", permission: BUSINESS, also: ["/admin/sales/quick"] },
      { href: "/admin/sales/payments", key: "payments", permission: BUSINESS },
      { href: "/admin/production", key: "tracking", permission: BUSINESS },
    ],
  },
  {
    key: "customers",
    icon: "users",
    badge: "inbox",
    tabs: [
      { href: "/admin/sales/customers", key: "customers", permission: BUSINESS },
      { href: "/admin/sales/requests", key: "requests", permission: REQUESTS },
      { href: "/admin/sales/messages", key: "messages", permission: "messages.read" },
    ],
  },
  {
    key: "stock",
    icon: "stack",
    tabs: [
      // Adding items (scan / Excel) and printing labels are actions of the items list, not tabs.
      { href: "/admin/inventory", key: "items", permission: BUSINESS, exact: true, also: ["/admin/inventory/items", "/admin/inventory/import", "/admin/inventory/labels"] },
      { href: "/admin/inventory/movements", key: "movements", permission: BUSINESS },
      { href: "/admin/inventory/purchases", key: "purchases", permission: BUSINESS, also: ["/admin/inventory/receive"] },
      { href: "/admin/inventory/suppliers", key: "suppliers", permission: BUSINESS },
    ],
  },
  {
    key: "cash",
    icon: "wallet",
    tabs: [
      { href: "/admin/finance", key: "summary", permission: BUSINESS, exact: true },
      { href: "/admin/finance/expenses", key: "expenses", permission: BUSINESS },
      { href: "/admin/finance/analytics", key: "analytics", permission: BUSINESS },
    ],
  },
  {
    key: "journal",
    icon: "journal",
    tabs: [
      { href: "/admin/operations/tasks", key: "tasks", permission: BUSINESS },
      { href: "/admin/operations/closing", key: "closing", permission: BUSINESS },
      // Closing a day creates its report: both live in the same entry (URL kept for bookmarks).
      { href: "/admin/finance/reports", key: "reports", permission: BUSINESS },
    ],
  },
  {
    key: "website",
    icon: "globe",
    more: true,
    tabs: [
      { href: "/admin/catalog/products", key: "products", permission: SITE },
      { href: "/admin/catalog/categories", key: "categories", permission: SITE },
      { href: "/admin/catalog/services", key: "services", permission: SITE },
      { href: "/admin/catalog/studio", key: "studio", permission: SITE },
    ],
  },
  // MSLAB Creators (config/features.ts): hidden until the programme is switched on.
  ...(CREATORS_ENABLED
    ? [
        {
          key: "creators",
          icon: "brush",
          more: true,
          tabs: [
            { href: "/admin/creators/applications", key: "creatorApplications", permission: "creators.applications.review" },
            { href: "/admin/creators/accounts", key: "creatorAccounts", permission: "creators.manage" },
            { href: "/admin/creators/designs", key: "creatorDesigns", permission: "creators.products.review" },
            { href: "/admin/creators/products", key: "creatorProducts", permission: "creators.products.review" },
          ],
        } satisfies NavEntry,
      ]
    : []),
  {
    key: "team",
    icon: "shield",
    more: true,
    tabs: [
      { href: "/admin/team", key: "members", permission: "staff.read", exact: true },
      { href: "/admin/team/activity", key: "activity", permission: "audit.read" },
    ],
  },
  {
    key: "settings",
    icon: "gear",
    more: true,
    tabs: [
      { href: "/admin/settings/company", key: "company", permission: SITE },
      { href: "/admin/settings/business", key: "businessConfig", permission: BUSINESS },
      { href: "/admin/settings/numbering", key: "numbering", permission: "settings.company.read" },
    ],
  },
];

export function allowed(item: { permission?: string | string[] }, permissions: ReadonlySet<string>): boolean {
  if (!item.permission) return true;
  return (Array.isArray(item.permission) ? item.permission : [item.permission]).some((p) => permissions.has(p));
}

/** Entries with at least one allowed tab; each keeps only its allowed tabs (first = entry link). */
export function visibleEntries(permissions: ReadonlySet<string>): NavEntry[] {
  return NAV.map((e) => ({ ...e, tabs: e.tabs.filter((t) => allowed(t, permissions)) })).filter((e) => e.tabs.length > 0);
}

export function tabActive(tab: NavTab, pathname: string): boolean {
  const matches = (href: string) => pathname === href || pathname.startsWith(`${href}/`);
  if (tab.exact) return pathname === tab.href || (tab.also ?? []).some(matches);
  return matches(tab.href) || (tab.also ?? []).some(matches);
}

/** Entry + tab for the current path (longest matching tab wins). */
export function locate(pathname: string, entries: NavEntry[] = NAV): { entry: NavEntry; tab: NavTab } | null {
  let best: { entry: NavEntry; tab: NavTab; length: number } | null = null;
  for (const entry of entries) {
    for (const tab of entry.tabs) {
      if (!tabActive(tab, pathname)) continue;
      if (!best || tab.href.length > best.length) best = { entry, tab, length: tab.href.length };
    }
  }
  return best ? { entry: best.entry, tab: best.tab } : null;
}

/** Quick-create menu (top bar): the few things recorded at the counter. */
export const QUICK_CREATE: Array<{ href: string; key: keyof AdminShellDict["quick"]; permission: string }> = [
  { href: "/admin/sales/quick?scan=1", key: "scanSale", permission: "business.sales.manage" },
  { href: "/admin/finance/expenses#new", key: "expense", permission: "business.expenses.manage" },
  { href: "/admin/inventory/receive?scan=1", key: "scanDelivery", permission: "business.expenses.manage" },
  { href: "/admin/sales/customers/new", key: "customer", permission: "business.customers.manage" },
  { href: "/admin/operations/tasks#new", key: "task", permission: "business.tasks.assign" },
];

/** Phone bottom bar: four entries chosen by role, then "More" (full menu). */
export function mobileShortcuts(permissions: ReadonlySet<string>): Array<NavEntry["key"]> {
  if (!permissions.has(BUSINESS)) return ["today", "customers"];
  return permissions.has("business.sales.manage") ? ["today", "sales", "stock", "journal"] : ["today", "sales", "cash", "journal"];
}
