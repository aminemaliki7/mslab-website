import { ActionButton } from "@/components/admin/admin-form";
import { CategoryForm } from "@/components/admin/business/forms";
import { AdminPageHeader, Panel } from "@/components/admin/ui";
import { shellTitle } from "@/features/admin/lang";
import { shellDict } from "@/features/admin/shell-dictionary";
import { getBusinessT } from "@/features/business/lang";
import { requirePermission } from "@/features/business/permissions";
import { listCategories } from "@/features/business/queries";
import { setCategoryActive } from "@/features/business/settings-actions";

export const generateMetadata = shellTitle((s) => s.items.businessConfig);

/**
 * Product and expense categories — entered by MSLAB itself, nothing pre-filled. Suppliers moved to
 * Stock & purchasing › Suppliers (ADR-029).
 */
export default async function BusinessSettingsPage() {
  const { can } = await requirePermission("business.read");
  const { lang, b } = await getBusinessT();
  const s = b.settings;
  const { data: categories } = await listCategories();

  const categoryPanel = (kind: "product" | "expense", title: string, permission: "business.products.manage" | "business.expenses.manage") => {
    const rows = categories.filter((c) => c.kind === kind);
    return (
      <Panel title={title}>
        {rows.length === 0 ? <p className="text-fg-muted mb-4 text-sm">{s.categoriesEmpty}</p> : null}
        <ul className="divide-line mb-4 divide-y text-sm">
          {rows.map((c) => (
            <li key={c.id} className="flex min-h-11 flex-wrap items-center justify-between gap-2 py-1">
              <span dir="auto" className={c.is_active ? "font-medium" : "text-fg-muted"}>
                {c.name}
                {c.is_active ? "" : ` (${s.hidden})`}
              </span>
              {can(permission) ? <ActionButton action={setCategoryActive} label={c.is_active ? s.hide : s.show} hidden={{ id: c.id, kind, active: c.is_active ? "false" : "true" }} /> : null}
            </li>
          ))}
        </ul>
        {can(permission) ? <CategoryForm kind={kind} /> : null}
      </Panel>
    );
  };

  return (
    <>
      <AdminPageHeader title={shellDict(lang).items.businessConfig} description={s.description} />
      <div className="grid gap-4 lg:grid-cols-2">
        {categoryPanel("product", s.productCategories, "business.products.manage")}
        {categoryPanel("expense", s.expenseCategories, "business.expenses.manage")}
      </div>
    </>
  );
}
