import { ActionButton } from "@/components/admin/admin-form";
import { AssignRoleForm, AttachStaffForm } from "@/components/admin/business/forms";
import { AdminPageHeader, Fold, Notice, Panel } from "@/components/admin/ui";
import { Badge } from "@/components/ui/layout";
import { format } from "@/i18n/format";
import { businessTitle, getBusinessT } from "@/features/business/lang";
import { requirePermission } from "@/features/business/permissions";
import { getTeam } from "@/features/business/queries";
import { removeRole } from "@/features/business/settings-actions";

export const generateMetadata = businessTitle((b) => b.team.title);

/**
 * Staff and roles (ADR-027). Accounts are invited from the Supabase dashboard (no service-role
 * key in the app), attached here, then given roles. The database refuses removing the last
 * active Administrator.
 */
export default async function TeamPage() {
  const { admin, can } = await requirePermission("staff.read");
  const { b } = await getBusinessT();
  const t = b.team;
  const { staff, assignments, roles, grants, permissions, error } = await getTeam();
  const canRoles = can("roles.manage");
  const roleById = new Map(roles.map((r) => [r.id, r]));
  const grantCount = (roleId: string) => grants.filter((g) => g.role_id === roleId).length;
  const businessKeys = permissions.filter((p) => p.module === "business").map((p) => p.key);

  return (
    <>
      <AdminPageHeader title={t.title} description={t.description} />
      {error ? <Notice tone="danger">{b.common.loadError}</Notice> : null}

      {/* One card per member, side by side on one line (scrolls sideways if the team outgrows it). */}
      <ul className="grid gap-4 md:auto-cols-[minmax(15rem,1fr)] md:grid-flow-col md:overflow-x-auto md:pb-1">
        {staff.map((m) => {
          const mine = assignments.filter((a) => a.staff_id === m.id).map((a) => roleById.get(a.role_id)).filter((r) => r !== undefined);
          const available = roles.filter((r) => !mine.some((x) => x.id === r.id)).map((r) => ({ value: r.id, label: r.name }));
          return (
            <li key={m.id} className="border-line bg-bg flex min-w-0 flex-col gap-3 rounded-[var(--radius-card)] border p-4 text-[0.8125rem]">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <span className="font-semibold" dir="auto">{m.full_name ?? m.email}</span>
                  {m.id === admin.id ? <span className="text-fg-muted text-xs"> ({t.you})</span> : null}
                  <p className="text-fg-muted truncate text-xs" dir="ltr" title={m.email ?? undefined}>{m.email}</p>
                  <p className="text-fg-muted text-xs">{m.kind === "associate" ? t.kindAssociate : t.kindEmployee}</p>
                </div>
                <Badge tone={m.is_active ? "success" : "neutral"}>{m.is_active ? t.active : t.inactive}</Badge>
              </div>
              <div className="border-line border-t pt-3">
                <p className="text-fg-muted mb-2 text-xs">{t.colRoles}</p>
                <ul className="flex flex-wrap gap-2">
                  {mine.map((r) => (
                    <li key={r.id} className="inline-flex items-center gap-1">
                      <Badge tone={r.key === "administrator" ? "accent" : "neutral"}>{r.name}</Badge>
                      {canRoles ? <ActionButton action={removeRole} label={t.removeRole} confirm={t.removeRoleConfirm} hidden={{ staff_id: m.id, role_id: r.id }} /> : null}
                    </li>
                  ))}
                </ul>
                {canRoles ? <div className="mt-3"><AssignRoleForm staffId={m.id} roles={available} /></div> : null}
              </div>
            </li>
          );
        })}
      </ul>

      {can("staff.manage") ? (
        <Panel title={t.attachTitle} description={t.attachHint} className="mt-6">
          <AttachStaffForm />
        </Panel>
      ) : null}

      {/* Reference for the owner: what each role may do. Folded. */}
      <Fold title={t.matrixTitle} hint={t.roleHint} className="mt-6">
        {/* Phones: one block per role listing what it may do (the grid is ~70 rem wide). */}
        <ul className="divide-line -my-1 divide-y md:hidden">
          {roles.map((r) => {
            const allowed = r.key === "administrator" ? [] : businessKeys.filter((k) => grants.some((g) => g.role_id === r.id && g.permission_key === k));
            return (
              <li key={r.id} className="py-3">
                <p className="text-sm font-medium">
                  {r.name}{" "}
                  <span className="text-fg-muted text-xs font-normal">{r.key === "administrator" ? "∗" : format(t.permissions, { count: grantCount(r.id) })}</span>
                </p>
                {allowed.length > 0 ? (
                  <ul className="mt-2 flex flex-wrap gap-1.5">
                    {allowed.map((k) => (
                      <li key={k}>
                        <Badge tone="neutral">{b.permission[k] ?? k}</Badge>
                      </li>
                    ))}
                  </ul>
                ) : null}
              </li>
            );
          })}
        </ul>
        <div className="overflow-x-auto max-md:hidden">
          <table className="w-full min-w-[40rem] text-sm">
            <thead>
              <tr className="text-fg-muted text-xs">
                <th scope="col" className="py-2 text-start font-medium">{t.rolesTitle}</th>
                {businessKeys.map((k) => (
                  <th key={k} scope="col" className="px-2 py-2 text-center align-bottom font-medium">{b.permission[k] ?? k}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-line divide-y">
              {roles.map((r) => (
                <tr key={r.id}>
                  <th scope="row" className="py-2 text-start font-medium">
                    {r.name}
                    <span className="text-fg-muted block text-xs font-normal">
                      {r.key === "administrator" ? "∗" : format(t.permissions, { count: grantCount(r.id) })}
                    </span>
                  </th>
                  {businessKeys.map((k) => {
                    const has = r.key === "administrator" || grants.some((g) => g.role_id === r.id && g.permission_key === k);
                    return (
                      <td key={k} className="px-2 py-2 text-center">
                        <span aria-label={has ? "✓" : "—"} className={has ? "text-success font-semibold" : "text-fg-subtle"}>{has ? "✓" : "—"}</span>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Fold>
    </>
  );
}
