import { redirect } from "next/navigation";
import { requireAdmin } from "@/features/admin/auth";
import { getPermissions } from "@/features/business/permissions";

/** Settings root (ADR-029): opens the first settings page the member may use. */
export default async function SettingsIndex() {
  await requireAdmin();
  const permissions = await getPermissions();
  if (permissions.has("site.content.manage")) redirect("/admin/settings/company");
  if (permissions.has("business.read")) redirect("/admin/settings/business");
  if (permissions.has("settings.company.read")) redirect("/admin/settings/numbering");
  redirect("/admin");
}
