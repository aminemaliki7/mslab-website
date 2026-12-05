import "server-only";
import { emailConfig, sendEmail } from "@/lib/email";
import { siteUrl } from "@/lib/env";
import type { ApplicationInput } from "./schema";

/**
 * New creator application → internal e-mail to MSLAB staff (French), run with after().
 * The application is already stored: a disabled or failing provider never loses it, staff see
 * every application in /admin/creators/applications. No PII is logged.
 */
export async function notifyCreatorApplication(input: ApplicationInput, reference: string): Promise<void> {
  const config = emailConfig();
  if (!config.enabled || !config.notifyTo) {
    console.info(`[creators] application ${reference} stored; email delivery disabled`);
    return;
  }

  const links = [
    ...input.socialLinks.map((link) => `  - ${link.network} : ${link.url}`),
    ...input.portfolioUrls.map((url) => `  - portfolio : ${url}`),
  ];
  const text = [
    `Nouvelle candidature MSLAB Creators — ${reference}`,
    "",
    `Nom : ${input.fullName}`,
    `E-mail : ${input.email}`,
    `Téléphone : ${input.phone}`,
    `Ville : ${input.city ?? "—"}`,
    `Langue : ${input.locale}`,
    "",
    "Présentation :",
    input.description,
    "",
    "Liens :",
    ...links,
    "",
    `Administration : ${siteUrl}/admin/creators/applications?ref=${encodeURIComponent(reference)}`,
  ].join("\n");

  const result = await sendEmail({ to: config.notifyTo, subject: `[MSLAB] Candidature créateur ${reference}`, text, replyTo: input.email });
  if (!result.ok) console.error(`[creators] application ${reference} notification failed`, result.error);
}
