import Link from "next/link";
import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Container, Heading, Skeleton } from "@/components/ui/layout";
import { signOutCreator } from "@/features/creators/account-actions";
import type { Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/dictionaries";
import { localizedPath } from "@/i18n/routes";
import { cn } from "@/lib/utils";

type Current = "home" | "studio" | "terms";

/** Header of every creator workspace page: title, section links (active creators) and sign-out. */
export function WorkspaceShell({
  locale,
  t,
  title,
  current,
  nav = true,
  children,
}: {
  locale: Locale;
  t: Dictionary["creators"]["workspace"];
  title: string;
  current?: Current;
  nav?: boolean;
  children: ReactNode;
}) {
  const links: Array<{ key: Current; href: string }> = [
    { key: "home", href: localizedPath(locale, { route: "creator-workspace" }) },
    { key: "studio", href: localizedPath(locale, { route: "creator-studio" }) },
    { key: "terms", href: localizedPath(locale, { route: "creator-terms" }) },
  ];
  return (
    <Container className="max-w-4xl pt-10 pb-16 sm:pt-14 sm:pb-20">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <Heading as="h1" size="xl">
          {title}
        </Heading>
        <form action={signOutCreator}>
          <input type="hidden" name="locale" value={locale} />
          <Button type="submit" variant="secondary" size="sm">
            {t.signOut}
          </Button>
        </form>
      </div>
      {nav ? (
        <nav aria-label={t.title} className="border-line mt-6 border-b">
          <ul className="-mb-px flex gap-1 overflow-x-auto">
            {links.map((link) => (
              <li key={link.key}>
                <Link
                  href={link.href}
                  aria-current={current === link.key ? "page" : undefined}
                  className={cn(
                    "inline-flex min-h-11 items-center border-b-2 px-3 text-sm font-semibold whitespace-nowrap",
                    current === link.key ? "border-accent text-fg" : "text-fg-muted hover:text-fg border-transparent",
                  )}>
                  {t.nav[link.key]}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      ) : null}
      <div className="mt-8">{children}</div>
    </Container>
  );
}

/** Sized like the workspace content (no layout shift while the session is read). */
export function WorkspaceSkeleton() {
  return (
    <Container className="max-w-4xl pt-10 pb-16 sm:pt-14 sm:pb-20" aria-busy="true">
      <Skeleton className="h-10 w-2/3 max-w-md" />
      <Skeleton className="mt-6 h-11 w-full" />
      <Skeleton className="mt-8 h-64 w-full" />
    </Container>
  );
}

/** Explains why the workspace is not available (status reason shown when staff gave one). */
export function StateNotice({ title, body, reason }: { title: string; body: string; reason?: string | null }) {
  return (
    <section className="border-line rounded-[var(--radius-card)] border p-5 sm:p-6">
      <h2 className="text-fg text-lg font-semibold">{title}</h2>
      <p className="text-fg-muted mt-2 leading-relaxed">{body}</p>
      {reason ? (
        <p className="text-fg mt-3 text-sm whitespace-pre-line" dir="auto">
          {reason}
        </p>
      ) : null}
    </section>
  );
}
