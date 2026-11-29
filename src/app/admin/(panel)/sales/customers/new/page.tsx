import { CustomerForm } from "@/components/admin/business/forms";
import { AdminPageHeader, Panel } from "@/components/admin/ui";
import { businessTitle, getBusinessT } from "@/features/business/lang";
import { requirePermission } from "@/features/business/permissions";
import { createSessionClient } from "@/lib/supabase/server";

export const generateMetadata = businessTitle((b) => b.customers.new);

/**
 * Full customer form. `?from_request=<id>` (or `?from_inquiry=<id>`) pre-fills it from a website request or message
 * (identity copied once, then the request is linked) — no automatic bulk conversion.
 */
export default async function NewBusinessCustomerPage({ searchParams }: PageProps<"/admin/sales/customers/new">) {
  await requirePermission("business.customers.manage");
  const { b } = await getBusinessT();
  const params = await searchParams;
  const fromRequest = typeof params.from_request === "string" && /^[0-9a-f-]{36}$/i.test(params.from_request) ? params.from_request : undefined;
  const request = fromRequest
    ? (await (await createSessionClient()).from("quotation_requests").select("id, full_name, company_name, email, phone").eq("id", fromRequest).maybeSingle()).data
    : null;
  // Same from a contact message (?from_inquiry=<id>, ADR-029 audit).
  const fromInquiry = !request && typeof params.from_inquiry === "string" && /^[0-9a-f-]{36}$/i.test(params.from_inquiry) ? params.from_inquiry : undefined;
  const inquiry = fromInquiry
    ? (await (await createSessionClient()).from("inquiries").select("id, full_name, email, phone").eq("id", fromInquiry).maybeSingle()).data
    : null;

  return (
    <>
      <AdminPageHeader title={b.customers.new} back={{ href: "/admin/sales/customers", label: b.customers.title }} />
      <Panel className="max-w-3xl">
        <CustomerForm
          fromRequest={request?.id}
          fromInquiry={inquiry?.id}
          values={
            request
              ? {
                  customer_type: request.company_name ? "company" : "individual",
                  name: request.company_name ?? request.full_name,
                  contact_name: request.company_name ? request.full_name : null,
                  email: request.email,
                  phone: request.phone,
                }
              : inquiry
                ? { customer_type: "individual", name: inquiry.full_name, email: inquiry.email, phone: inquiry.phone }
                : {}
          }
        />
      </Panel>
    </>
  );
}
