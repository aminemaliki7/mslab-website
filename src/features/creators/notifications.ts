import "server-only";
import { emailConfig, sendEmail } from "@/lib/email";
import { siteUrl } from "@/lib/env";
import type { ApplicationInput } from "./schema";
import type { CartQuote } from "./shop-schema";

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

/** New design from a creator → internal e-mail (French) pointing to the design in the back office. */
export async function notifyCreatorDesign(input: { creator: string; title: string; products: string[]; designId: string | null }): Promise<void> {
  const config = emailConfig();
  if (!config.enabled || !config.notifyTo) {
    console.info("[creators] design stored; email delivery disabled");
    return;
  }
  const text = [
    `Nouveau design MSLAB Creators — ${input.title}`,
    "",
    `Créateur : ${input.creator}`,
    `Produits demandés : ${input.products.join(", ")}`,
    "",
    `Administration : ${siteUrl}/admin/creators/designs${input.designId ? `/${input.designId}` : ""}`,
  ].join("\n");
  const result = await sendEmail({ to: config.notifyTo, subject: `[MSLAB] Nouveau design : ${input.title}`, text });
  if (!result.ok) console.error("[creators] design notification failed", result.error);
}

const mad = (n: number) => `${n.toFixed(2).replace(/\.00$/, "")} MAD`;

/**
 * New shop order (cash on delivery) → internal e-mail (French), run with after(). The order is
 * already in the sales back office (and staff get an in-app notification): the e-mail lists what
 * to make and links to the order page, where each line's exact print file is downloaded.
 * No customer data is logged.
 */
export async function notifyShopOrder(input: { number: string; quote: CartQuote; city: string }): Promise<void> {
  const config = emailConfig();
  if (!config.enabled || !config.notifyTo) {
    console.info(`[creators-shop] order ${input.number} stored; email delivery disabled`);
    return;
  }
  const lines = input.quote.lines.flatMap((line) =>
    line.available
      ? [
          `  - ${line.quantity} × ${line.title.fr ?? ""}${line.color ? ` · ${line.color.name.fr ?? ""}` : ""}${line.size ? ` · ${line.size.name.fr ?? ""}` : ""} — ${line.creator.name} (${mad(line.lineTotal)})`,
        ]
      : [],
  );
  const text = [
    `Nouvelle commande boutique — ${input.number}`,
    "Paiement à la livraison.",
    "",
    "À produire :",
    ...lines,
    "",
    `Sous-total : ${mad(input.quote.subtotal)}`,
    ...(input.quote.shipping !== null ? [`Livraison : ${mad(input.quote.shipping)}`] : []),
    `Total : ${mad(input.quote.total ?? input.quote.subtotal)}`,
    `Ville de livraison : ${input.city}`,
    "",
    "Les fichiers exacts à imprimer (un par article : produit, couleur, taille) sont sur la page de la commande, section « Fichiers à imprimer ».",
    `Commande : ${siteUrl}/admin/sales/orders?q=${encodeURIComponent(input.number)}`,
  ].join("\n");
  const result = await sendEmail({ to: config.notifyTo, subject: `[MSLAB] Nouvelle commande boutique ${input.number}`, text });
  if (!result.ok) console.error(`[creators-shop] order ${input.number} notification failed`, result.error);
}
