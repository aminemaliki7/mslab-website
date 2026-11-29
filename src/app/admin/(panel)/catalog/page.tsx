import { redirect } from "next/navigation";

/** Section root (ADR-029): opens the section's main page. */
export default function SectionIndex() {
  redirect("/admin/catalog/products");
}
