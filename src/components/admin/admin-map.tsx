import Link from "next/link";
import { ChevronIcon } from "@/components/admin/icons";
import type { AdminLang } from "@/features/admin/dictionary";
import { guideDict, MAP_LANES } from "@/features/admin/guide-content";
import { allowed, NAV } from "@/features/admin/navigation";
import { shellDict } from "@/features/admin/shell-dictionary";
import { cn } from "@/lib/utils";

/**
 * "How everything connects": the four circuits of the back office as chains of pages. Each box
 * names where the page sits in the menu (entry › tab, read from the navigation so it never drifts)
 * and links to it when the member's role may open it. Server component, no client JavaScript.
 */
export function AdminMap({ lang, permissions }: { lang: AdminLang; permissions: ReadonlySet<string> }) {
  const g = guideDict(lang).map;
  const s = shellDict(lang);
  const where = (href: string) => {
    for (const entry of NAV) {
      // A page that is not a tab itself (Vendre, Recevoir, Étiquettes) sits under the tab that lists it.
      const tab = entry.tabs.find((t) => t.href === href) ?? entry.tabs.find((t) => (t.also ?? []).includes(href));
      if (tab) return { path: `${s.entries[entry.key]} › ${s.tabs[tab.key]}`, open: allowed(tab, permissions) };
    }
    return { path: "", open: false };
  };

  return (
    <section id="map" aria-labelledby="map-title" className="border-line bg-bg mb-6 scroll-mt-20 rounded-[var(--radius-card)] border p-4">
      <h2 id="map-title" className="text-base font-semibold">
        {g.title}
      </h2>
      <p className="text-fg-muted mt-1 text-[0.8125rem]">{g.intro}</p>

      <div className="mt-4 space-y-4">
        {MAP_LANES.map((lane) => (
          <div key={lane.id}>
            <h3 className="text-fg-muted mb-2 text-xs font-semibold tracking-wide uppercase">{g.lanes[lane.id]}</h3>
            <ol className="flex flex-col gap-1.5 md:flex-row md:flex-wrap md:items-stretch md:gap-y-2">
              {lane.steps.map((step, i) => {
                const text = g.steps[step.id];
                const located = where(step.href);
                // Action screens (Vendre, Recevoir) need more than reading the list they belong to.
                const open = "permission" in step ? allowed({ permission: step.permission }, permissions) : located.open;
                const path = located.path;
                const box = (
                  <>
                    <span className="block text-sm font-semibold">{text.label}</span>
                    <span className="text-fg-muted block text-xs">{text.caption}</span>
                    {path ? <span className="text-fg-subtle mt-1 block text-[0.6875rem]">{path}</span> : null}
                  </>
                );
                return (
                  <li key={step.id} className="flex flex-col md:flex-row md:items-center">
                    {i > 0 ? (
                      <span aria-hidden="true" className="text-fg-subtle flex justify-center py-0.5 md:px-1 md:py-0">
                        <ChevronIcon size={16} className="rotate-90 md:rotate-0 md:rtl:-scale-x-100" />
                      </span>
                    ) : null}
                    {open ? (
                      <Link
                        href={step.href}
                        className={cn("border-line hover:border-primary hover:bg-surface block rounded-[var(--radius-control)] border px-3 py-2 md:min-w-[8.5rem]")}
                      >
                        {box}
                      </Link>
                    ) : (
                      <span className="border-line bg-surface/60 block rounded-[var(--radius-control)] border border-dashed px-3 py-2 opacity-70 md:min-w-[8.5rem]">{box}</span>
                    )}
                  </li>
                );
              })}
            </ol>
          </div>
        ))}
      </div>

      <div className="bg-warning-soft/50 mt-5 rounded-[var(--radius-control)] p-3">
        <h3 className="text-sm font-semibold">{g.confuseTitle}</h3>
        <ul className="mt-1.5 list-disc space-y-1 ps-5 text-[0.8125rem] leading-relaxed">
          {g.confuse.map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>
      </div>
    </section>
  );
}
