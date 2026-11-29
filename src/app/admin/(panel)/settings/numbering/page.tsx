import { NumberingForm } from "@/components/admin/numbering-form";
import { AdminPageHeader, Dl, Notice, Panel } from "@/components/admin/ui";
import { shellTitle } from "@/features/admin/lang";
import { documentNumbering } from "@/features/admin/queries";
import { shellDict } from "@/features/admin/shell-dictionary";
import { businessToday } from "@/features/business/dates";
import { getBusinessT } from "@/features/business/lang";
import { requirePermission } from "@/features/business/permissions";
import { format } from "@/i18n/format";

export const generateMetadata = shellTitle((s) => s.numbering.title);

/**
 * Document numbering (ADR-029) on the Phase 0 document_sequences table. Only the sale sequence
 * (VTE-…) is used today; the other document types (quotes, invoices…) are not built and not shown.
 */
export default async function NumberingPage() {
  const { can } = await requirePermission("settings.company.read");
  const { lang, b } = await getBusinessT();
  const n = shellDict(lang).numbering;
  const year = Number(businessToday().slice(0, 4));
  const { seq, counter, error } = await documentNumbering("sale", year);
  const nextValue = (counter?.period === (seq?.yearly_reset ? year : 0) ? counter.last_value : 0) + 1;
  const example = seq ? `${seq.prefix}-${seq.yearly_reset ? `${year}-` : ""}${String(nextValue).padStart(seq.padding, "0")}` : "—";

  return (
    <>
      <AdminPageHeader title={n.title} description={n.description} />
      {error ? <Notice tone="danger">{b.common.loadError}</Notice> : null}
      {seq ? (
        <Panel title={n.docTypes.sale} className="max-w-2xl">
          <Dl
            items={[
              { label: n.prefix, value: <span dir="ltr" className="font-mono">{seq.prefix}</span> },
              { label: n.padding, value: <span dir="ltr">{seq.padding}</span> },
            ]}
          />
          <p className="mt-4 text-[0.8125rem]">
            {format(n.example, { example })}
          </p>
          <p className="text-fg-muted mt-1 text-xs">
            {counter ? format(n.last, { year: counter.period === 0 ? "—" : String(counter.period), value: String(counter.last_value) }) : n.none}
          </p>
          <div className="border-line mt-5 border-t pt-5">
            {can("settings.company.manage") ? <NumberingForm prefix={seq.prefix} padding={seq.padding} yearlyReset={seq.yearly_reset} /> : <p className="text-fg-muted text-[0.8125rem]">{n.readOnly}</p>}
          </div>
        </Panel>
      ) : null}
    </>
  );
}
