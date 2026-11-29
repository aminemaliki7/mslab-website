import { cookies } from "next/headers";
import { Suspense, type ReactNode } from "react";
import { AdminI18nProvider } from "@/components/admin/admin-i18n";
import { AdminShell } from "@/components/admin/shell";
import { Skeleton } from "@/components/ui/layout";
import { requireAdmin } from "@/features/admin/auth";
import { getAdminT } from "@/features/admin/lang";
import { SIDEBAR_COOKIE } from "@/features/admin/navigation";
import { myMainRole, newInboxCounts } from "@/features/admin/queries";
import { shellDict } from "@/features/admin/shell-dictionary";
import { getPermissions } from "@/features/business/permissions";
import { unreadNotifications } from "@/features/business/queries";

/**
 * Protected back-office shell (ADR-029). The session read happens inside <Suspense> (Cache
 * Components); every page and server action ALSO calls requireAdmin() itself — this layout is not
 * the security boundary. The interface language (fr/en/ar) is the member's choice: the wrapper
 * carries lang/dir so Arabic renders right-to-left.
 */
export default function PanelLayout({ children }: LayoutProps<"/admin">) {
  return (
    <Suspense fallback={<ShellSkeleton />}>
      <Shell>{children}</Shell>
    </Suspense>
  );
}

async function Shell({ children }: { children: ReactNode }) {
  const [admin, { lang, dir }] = await Promise.all([requireAdmin(), getAdminT()]);
  const [permissions, unread, inbox, role, cookieStore] = await Promise.all([getPermissions(), unreadNotifications(), newInboxCounts(), myMainRole(admin.id), cookies()]);
  const s = shellDict(lang);
  const name = admin.profile.full_name?.trim() || admin.email || "—";
  const initials =
    name
      .split(/[\s@._-]+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((w) => w[0]?.toUpperCase() ?? "")
      .join("") || "?";

  return (
    <AdminI18nProvider lang={lang}>
      <div lang={lang} dir={dir}>
        <AdminShell
          permissions={[...permissions]}
          counts={{ requests: inbox.requests, messages: inbox.messages, unread }}
          user={{ name, initials, role: s.ui.roles[role] }}
          initialCollapsed={cookieStore.get(SIDEBAR_COOKIE)?.value === "1"}
        >
          {children}
        </AdminShell>
      </div>
    </AdminI18nProvider>
  );
}

function ShellSkeleton() {
  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[15.5rem_minmax(0,1fr)]" aria-busy="true">
      <div className="border-line bg-bg hidden border-e p-4 lg:block">
        <Skeleton className="h-7 w-24" />
        <div className="mt-6 space-y-2">
          {Array.from({ length: 10 }, (_, i) => (
            <Skeleton key={i} className="h-8 w-full" />
          ))}
        </div>
      </div>
      <div>
        <div className="border-line bg-bg h-14 border-b" />
        <div className="px-4 pt-6 sm:px-6 lg:px-8">
          <Skeleton className="h-6 w-56" />
          <Skeleton className="mt-2 h-4 w-80 max-w-full" />
          <Skeleton className="mt-6 h-48 w-full" />
        </div>
      </div>
    </div>
  );
}
