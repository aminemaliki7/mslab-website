import "server-only";
import { createHash } from "node:crypto";
import type { Locale } from "@/i18n/config";

/**
 * MSLAB Creators terms (Phase 1). DRAFT written from the approved MVP specification: it must be
 * reviewed by a Moroccan lawyer before the pilot (docs/CREATOR_MARKETPLACE_AUDIT.md §4, D4).
 * No figure (price, commission, delay) is stated here: they come from MSLAB's published schedule.
 *
 * Changing any text means a NEW VERSION (date, optionally ".2"): staff then publish it in
 * /admin/creators/accounts, and every creator must accept it again. The SHA-256 of the exact text
 * shown is stored with each acceptance.
 */
export const CREATOR_TERMS_VERSION = "2026-12-04";

export type TermsSection = { title: string; body: string };
export type CreatorTerms = { title: string; draftNotice: string; sections: TermsSection[] };

const fr: CreatorTerms = {
  title: "Conditions du programme MSLAB Creators",
  draftNotice: "Version de travail, en cours de validation juridique.",
  sections: [
    {
      title: "1. Objet",
      body: "Ces conditions encadrent la participation au programme MSLAB Creators : le créateur conçoit des produits personnalisés à partir du catalogue MSLAB, MSLAB les fabrique, les vend, les livre et verse au créateur une commission fixe sur les ventes éligibles.",
    },
    {
      title: "2. Accès au programme",
      body: "La candidature est ouverte à tous, mais l'accès est réservé aux créateurs approuvés par MSLAB. MSLAB peut refuser une candidature, ou suspendre ou bloquer un compte, en indiquant le motif.",
    },
    {
      title: "3. Créations et propriété intellectuelle",
      body: "Le créateur garantit qu'il détient les droits sur les visuels, textes et marques qu'il envoie, et qu'ils ne portent atteinte aux droits de personne. Il accorde à MSLAB, pour la durée de publication de ses produits, le droit de reproduire ces créations pour fabriquer, présenter et vendre les produits. Tout produit est vérifié par MSLAB avant publication, et MSLAB peut retirer un produit signalé ou non conforme.",
    },
    {
      title: "4. Prix et commissions",
      body: "MSLAB fixe le prix de vente et la commission de chaque produit selon son barème publié. Le créateur ne peut modifier ni le prix ni la commission. Une modification du barème ne s'applique qu'aux commandes passées après son entrée en vigueur.",
    },
    {
      title: "5. Commandes, production et livraison",
      body: "MSLAB assure la fabrication, l'emballage, la livraison et le service client. Une commission devient payable seulement après la livraison, l'encaissement du paiement et les vérifications de retour ou de remboursement. Une commande annulée, non encaissée ou remboursée ne donne pas lieu à commission ; un remboursement partiel réduit la commission en proportion. Les frais de livraison ne sont pas commissionnés.",
    },
    {
      title: "6. Paiement des commissions",
      body: "Le créateur demande le versement de son solde disponible depuis son espace. MSLAB vérifie chaque demande et la règle manuellement ; le moyen de paiement et la référence sont enregistrés. Le créateur ne peut pas modifier ses gains ni l'historique de ses paiements.",
    },
    {
      title: "7. Promotion",
      body: "Le créateur assure la promotion de ses produits avec les liens fournis par MSLAB. Les ventes sont attribuées automatiquement par ces liens ; aucune vente ne peut être réclamée manuellement.",
    },
    {
      title: "8. Données personnelles",
      body: "MSLAB traite les informations de la candidature et du compte pour gérer le programme, conformément à la loi n° 09-08 et à sa politique de confidentialité. Le créateur n'a pas accès aux données personnelles des clients.",
    },
    {
      title: "9. Modification des conditions",
      body: "MSLAB peut modifier ces conditions. Toute nouvelle version doit être acceptée pour continuer à utiliser l'espace créateur.",
    },
  ],
};

const ar: CreatorTerms = {
  title: "شروط برنامج MSLAB Creators",
  draftNotice: "نسخة عمل قيد المراجعة القانونية.",
  sections: [
    {
      title: "1. الموضوع",
      body: "تنظم هذه الشروط المشاركة في برنامج MSLAB Creators: يصمم المبدع منتجات مخصصة انطلاقا من كتالوج MSLAB، وتتولى MSLAB تصنيعها وبيعها وتوصيلها، وتدفع للمبدع عمولة ثابتة عن المبيعات المؤهلة.",
    },
    {
      title: "2. الولوج إلى البرنامج",
      body: "الترشيح مفتوح للجميع، لكن الولوج مخصص للمبدعين الذين توافق عليهم MSLAB. يمكن لـ MSLAB رفض ترشيح أو تعليق حساب أو حظره مع بيان السبب.",
    },
    {
      title: "3. الإبداعات والملكية الفكرية",
      body: "يضمن المبدع أنه يملك الحقوق على الصور والنصوص والعلامات التي يرسلها، وأنها لا تمس بحقوق أي شخص. ويمنح MSLAB، طوال مدة نشر منتجاته، حق نسخ هذه الإبداعات لتصنيع المنتجات وعرضها وبيعها. تراجع MSLAB كل منتج قبل نشره، ويمكنها سحب أي منتج مُبلَّغ عنه أو غير مطابق.",
    },
    {
      title: "4. الأسعار والعمولات",
      body: "تحدد MSLAB سعر البيع وعمولة كل منتج وفق جدولها المنشور. لا يمكن للمبدع تغيير السعر ولا العمولة. ولا يسري أي تعديل للجدول إلا على الطلبيات المسجلة بعد دخوله حيز التنفيذ.",
    },
    {
      title: "5. الطلبيات والإنتاج والتوصيل",
      body: "تتولى MSLAB التصنيع والتغليف والتوصيل وخدمة الزبناء. لا تصبح العمولة مستحقة الدفع إلا بعد التسليم وتحصيل المبلغ والتحقق من الإرجاع أو الاسترداد. لا تُحتسب عمولة عن طلبية ملغاة أو غير محصلة أو مستردة؛ ويُخفض الاسترداد الجزئي العمولة بالنسبة نفسها. مصاريف التوصيل لا تدخل في احتساب العمولة.",
    },
    {
      title: "6. دفع العمولات",
      body: "يطلب المبدع صرف رصيده المتاح من فضائه. تتحقق MSLAB من كل طلب وتصرفه يدويا، وتسجل وسيلة الأداء ومرجعه. لا يمكن للمبدع تعديل أرباحه ولا سجل مدفوعاته.",
    },
    {
      title: "7. الترويج",
      body: "يتولى المبدع الترويج لمنتجاته بالروابط التي توفرها MSLAB. تُنسب المبيعات تلقائيا عبر هذه الروابط، ولا يمكن المطالبة بأي بيع يدويا.",
    },
    {
      title: "8. المعطيات الشخصية",
      body: "تعالج MSLAB معلومات الترشيح والحساب لتسيير البرنامج، وفق القانون رقم 09-08 وسياسة الخصوصية الخاصة بها. لا يطلع المبدع على المعطيات الشخصية للزبناء.",
    },
    {
      title: "9. تعديل الشروط",
      body: "يمكن لـ MSLAB تعديل هذه الشروط. ويجب قبول كل نسخة جديدة لمواصلة استعمال فضاء المبدع.",
    },
  ],
};

const en: CreatorTerms = {
  title: "MSLAB Creators programme terms",
  draftNotice: "Working draft, under legal review.",
  sections: [
    {
      title: "1. Purpose",
      body: "These terms govern participation in the MSLAB Creators programme: the creator designs customised products from the MSLAB catalogue; MSLAB manufactures, sells and delivers them and pays the creator a fixed commission on eligible sales.",
    },
    {
      title: "2. Access",
      body: "Anyone may apply, but access is reserved for creators approved by MSLAB. MSLAB may reject an application, or suspend or block an account, stating the reason.",
    },
    {
      title: "3. Designs and intellectual property",
      body: "The creator warrants that they hold the rights to the artwork, texts and trademarks they send and that these infringe no one's rights. For as long as their products are published, they grant MSLAB the right to reproduce these designs to manufacture, present and sell the products. MSLAB reviews every product before publication and may remove a reported or non-compliant product.",
    },
    {
      title: "4. Prices and commissions",
      body: "MSLAB sets the selling price and the commission of each product according to its published schedule. The creator cannot change either. A change to the schedule applies only to orders placed after it takes effect.",
    },
    {
      title: "5. Orders, production and delivery",
      body: "MSLAB handles production, packaging, delivery and customer service. A commission becomes payable only after delivery, collection of the payment and the return or refund checks. Cancelled, uncollected or refunded orders earn no commission; a partial refund reduces the commission proportionally. Shipping charges are not commissionable.",
    },
    {
      title: "6. Commission payments",
      body: "The creator requests payment of their available balance from their workspace. MSLAB reviews each request and pays it manually, recording the payment method and reference. The creator cannot change their earnings or payment history.",
    },
    {
      title: "7. Promotion",
      body: "The creator promotes their products with the links provided by MSLAB. Sales are attributed automatically through these links; no sale can be claimed manually.",
    },
    {
      title: "8. Personal data",
      body: "MSLAB processes application and account information to run the programme, in accordance with Law 09-08 and its privacy policy. The creator has no access to customers' personal data.",
    },
    {
      title: "9. Changes",
      body: "MSLAB may change these terms. Each new version must be accepted to keep using the creator workspace.",
    },
  ],
};

export const CREATOR_TERMS: Record<Locale, CreatorTerms> = { fr, ar, en };

/** SHA-256 of the exact text shown in a locale (stored with the acceptance). */
export function creatorTermsHash(locale: Locale): string {
  const terms = CREATOR_TERMS[locale];
  const text = [CREATOR_TERMS_VERSION, terms.title, ...terms.sections.flatMap((s) => [s.title, s.body])].join("\n");
  return createHash("sha256").update(text, "utf8").digest("hex");
}
