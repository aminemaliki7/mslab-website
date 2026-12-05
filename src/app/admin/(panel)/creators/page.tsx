import { redirect } from "next/navigation";

/** /admin/creators → the applications list (first tab). */
export default function CreatorsAdminIndex() {
  redirect("/admin/creators/applications");
}
