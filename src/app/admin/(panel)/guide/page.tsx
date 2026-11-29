import Link from "next/link";
import { AdminMap } from "@/components/admin/admin-map";
import { AdminPageHeader, Notice, Panel } from "@/components/admin/ui";
import { requireAdmin } from "@/features/admin/auth";
import { GUIDE_SECTION_ENTRY, GUIDE_SECTION_IDS, guideDict, type GuideBlock } from "@/features/admin/guide-content";
import { getAdminT } from "@/features/admin/lang";
import { allowed, NAV } from "@/features/admin/navigation";
import { myMainRole } from "@/features/admin/queries";
import { shellDict } from "@/features/admin/shell-dictionary";
import { getPermissions } from "@/features/business/permissions";
import { format } from "@/i18n/format";

export async function generateMetadata(): Promise<{ title: string }> {
  const { lang } = await getAdminT();
  return { title: guideDict(lang).title };
}

/**
 * User guide of the back office: how each menu entry is used, roles, the daily routine and how
 * mistakes are corrected. Every member can read every section; page links are shown only for the
 * tabs the member may open (the pages re-check access themselves).
 */
export default async function GuidePage() {
  const admin = await requireAdmin();
  const [{ lang }, permissions, role] = await Promise.all([getAdminT(), getPermissions(), myMainRole(admin.id)]);
  const g = guideDict(lang);
  const s = shellDict(lang);

  return (
    <>
      <AdminPageHeader title={g.title} description={g.description} />
      <p className="text-fg-muted -mt-3 mb-6 text-[0.8125rem]">{format(g.youAre, { role: s.ui.roles[role] })}</p>

      <AdminMap lang={lang} permissions={permissions} />

      <nav id="contents" aria-label={g.contents} className="border-line bg-bg mb-6 scroll-mt-20 rounded-[var(--radius-card)] border p-4">
        <h2 className="mb-3 text-sm font-semibold">{g.contents}</h2>
        <ol className="grid gap-x-6 gap-y-1 text-[0.8125rem] sm:grid-cols-2 lg:grid-cols-3">
          {GUIDE_SECTION_IDS.map((id, i) => (
            <li key={id}>
              <a href={`#${id}`} className="text-fg hover:text-primary inline-flex min-h-8 items-center gap-2 pointer-coarse:min-h-11">
                <span className="text-fg-muted w-5 shrink-0 tabular-nums">{i + 1}.</span>
                {g.sections[id].title}
              </a>
            </li>
          ))}
        </ol>
      </nav>

      <div className="space-y-4">
        {GUIDE_SECTION_IDS.map((id, i) => {
          const section = g.sections[id];
          const entryKey = GUIDE_SECTION_ENTRY[id];
          const entry = entryKey ? NAV.find((e) => e.key === entryKey) : undefined;
          const tabs = entry ? entry.tabs.filter((t) => allowed(t, permissions)) : [];
          return (
            <Panel key={id} id={id} title={`${i + 1}. ${section.title}`} description={section.intro}>
              <div className="space-y-4">
                {section.blocks.map((block, j) => (
                  <Block key={j} block={block} />
                ))}
                {entry && tabs.length === 0 ? <Notice tone="warning">{g.noAccess}</Notice> : null}
                {tabs.length > 0 ? (
                  <div>
                    <p className="text-fg-muted mb-1.5 text-xs">{g.pages}</p>
                    <ul className="flex flex-wrap gap-2">
                      {tabs.map((t) => (
                        <li key={t.href}>
                          <Link
                            href={t.href}
                            className="border-line hover:bg-surface hover:border-line-strong inline-flex min-h-8 items-center rounded-[var(--radius-control)] border px-3 text-[0.8125rem] pointer-coarse:min-h-11"
                          >
                            {s.tabs[t.key]}
                          </Link>
                        </li>
                      ))}
                    </ul>
                  </div>
                ) : null}
                <p className="text-end">
                  <a href="#contents" className="text-fg-muted hover:text-fg text-xs">
                    {g.backToTop}
                  </a>
                </p>
              </div>
            </Panel>
          );
        })}
      </div>
    </>
  );
}

function Block({ block }: { block: GuideBlock }) {
  const List = block.ordered ? "ol" : "ul";
  return (
    <div>
      {block.heading ? <h3 className="mb-1.5 text-[0.8125rem] font-semibold">{block.heading}</h3> : null}
      <List className={`${block.ordered ? "list-decimal" : "list-disc"} text-fg space-y-1.5 ps-5 text-[0.8125rem] leading-relaxed marker:text-fg-muted`}>
        {block.items.map((item) => (
          <li key={item} dir="auto">
            {item}
          </li>
        ))}
      </List>
    </div>
  );
}
