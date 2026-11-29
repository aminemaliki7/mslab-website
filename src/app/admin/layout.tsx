import type { Metadata } from "next";
import "../globals.css";
import { adminFontVariables } from "@/lib/fonts";

/** Back-office root layout (ADR-004/015/029): own design surface, French UI by default, never indexed. */
export const metadata: Metadata = {
  title: { default: "Administration", template: "%s · Admin MSLAB" },
  robots: { index: false, follow: false },
};

export default function AdminRootLayout({ children }: LayoutProps<"/admin">) {
  return (
    <html lang="fr" dir="ltr" data-surface="admin" className={adminFontVariables}>
      <body className="text-fg min-h-dvh antialiased">{children}</body>
    </html>
  );
}
