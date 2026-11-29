/**
 * Text of the back-office user guide (/admin/guide) in fr / en / ar. It describes the screens as
 * they are built (ADR-028, ADR-029); update it in the same change when a workflow changes.
 * Pure module. Section links come from the navigation (features/admin/navigation.ts), not from here.
 */
import type { AdminLang } from "./dictionary";
import type { NavEntry } from "./navigation";

export type GuideBlock = { heading?: string; ordered?: boolean; items: string[] };
export type GuideSection = { title: string; intro: string; blocks: GuideBlock[] };

export const GUIDE_SECTION_IDS = ["start", "roles", "day", "today", "sales", "customers", "stock", "cash", "journal", "website", "team", "settings", "corrections", "help"] as const;
export type GuideSectionId = (typeof GUIDE_SECTION_IDS)[number];

/** Sections that describe one menu entry: the page links shown under them are that entry's tabs. */
export const GUIDE_SECTION_ENTRY: Partial<Record<GuideSectionId, NavEntry["key"]>> = {
  today: "today",
  sales: "sales",
  customers: "customers",
  stock: "stock",
  cash: "cash",
  journal: "journal",
  website: "website",
  team: "team",
  settings: "settings",
};

/**
 * "How everything connects" map (shown at the top of the guide, linked from Today): four circuits,
 * each a chain of pages. Hrefs are menu tabs, so the map shows the member where each page sits in
 * the menu and links only what their role may open.
 */
export const MAP_LANES = [
  {
    id: "sell",
    steps: [
      { id: "site", href: "/admin/catalog/products" },
      { id: "requests", href: "/admin/sales/requests" },
      { id: "customers", href: "/admin/sales/customers" },
      { id: "sale", href: "/admin/sales/orders" },
      { id: "production", href: "/admin/production" },
      { id: "payments", href: "/admin/sales/payments" },
    ],
  },
  {
    id: "restock",
    steps: [
      { id: "suppliers", href: "/admin/inventory/suppliers" },
      { id: "purchase", href: "/admin/inventory/purchases" },
      { id: "items", href: "/admin/inventory" },
      { id: "labels", href: "/admin/inventory/labels" },
    ],
  },
  {
    id: "money",
    steps: [
      { id: "moneyIn", href: "/admin/sales/payments" },
      { id: "moneyOut", href: "/admin/finance/expenses" },
      { id: "summary", href: "/admin/finance" },
      { id: "analytics", href: "/admin/finance/analytics" },
    ],
  },
  {
    id: "day",
    steps: [
      { id: "journal", href: "/admin/operations" },
      { id: "tasks", href: "/admin/operations/tasks" },
      { id: "closing", href: "/admin/operations/closing" },
      { id: "reports", href: "/admin/finance/reports" },
    ],
  },
] as const;

export type MapLaneId = (typeof MAP_LANES)[number]["id"];
export type MapStepId = (typeof MAP_LANES)[number]["steps"][number]["id"];
type MapStep = { label: string; caption: string };

export type GuideDict = {
  title: string;
  description: string;
  contents: string;
  youAre: string;
  pages: string;
  noAccess: string;
  backToTop: string;
  map: {
    title: string;
    intro: string;
    link: string;
    confuseTitle: string;
    confuse: string[];
    lanes: Record<MapLaneId, string>;
    steps: Record<MapStepId, MapStep>;
  };
  sections: Record<GuideSectionId, GuideSection>;
};

const fr: GuideDict = {
  title: "Guide d'utilisation",
  description: "Comment utiliser l'administration MSLAB au quotidien : où trouver chaque chose, qui peut faire quoi, et la marche à suivre pour les opérations courantes.",
  contents: "Sommaire",
  youAre: "Vous êtes connecté avec le rôle : {role}. Les menus que vous voyez dépendent de ce rôle.",
  pages: "Pages de cette partie",
  noAccess: "Votre rôle ne donne pas accès à cette partie. Elle est décrite pour information ; demandez à un administrateur si vous en avez besoin.",
  backToTop: "Retour au sommaire",
  map: {
    title: "Comment tout s'enchaîne",
    intro: "L'administration suit quatre circuits. Chaque case ouvre sa page ; en dessous, où la trouver dans le menu.",
    link: "Comment tout s'enchaîne ?",
    confuseTitle: "À ne pas confondre",
    confuse: [
      "« Articles » (Stock) = ce que vous vendez et comptez. « Produits du site » (Site web) = la vitrine en ligne. Modifier l'un ne change pas l'autre.",
      "« Journal du jour » (Journée) = ce qui se passe à l'atelier. « Historique des modifications » (Équipe) = qui a modifié quoi dans l'administration.",
      "« Catégories du site » = les rayons de la vitrine. « Catégories stock & dépenses » (Paramètres) = le classement interne.",
      "Un achat de stock est aussi une dépense : la même ligne apparaît dans Stock → Achats et dans Caisse → Dépenses. Ce n'est pas un doublon.",
    ],
    lanes: {
      sell: "Vendre",
      restock: "Approvisionner",
      money: "Suivre l'argent",
      day: "Chaque jour",
    },
    steps: {
      site: { label: "Site web", caption: "Les visiteurs voient vos produits" },
      requests: { label: "Demandes", caption: "Arrivent du site" },
      customers: { label: "Client", caption: "Fiche créée ou liée" },
      sale: { label: "Vente", caption: "Retire du stock" },
      production: { label: "Production", caption: "Jusqu'à la livraison" },
      payments: { label: "Paiement", caption: "L'argent entre" },
      suppliers: { label: "Fournisseur", caption: "Livre la marchandise" },
      purchase: { label: "Achat", caption: "Ajoute au stock" },
      items: { label: "Articles", caption: "Retirés par les ventes" },
      labels: { label: "Étiquettes", caption: "Pour scanner" },
      moneyIn: { label: "Entrées", caption: "Paiements des ventes" },
      moneyOut: { label: "Sorties", caption: "Dépenses et achats" },
      summary: { label: "Synthèse", caption: "Ce qui reste à encaisser" },
      analytics: { label: "Analyses", caption: "Les tendances" },
      journal: { label: "Journal du jour", caption: "Ce qui s'est passé" },
      tasks: { label: "Tâches", caption: "Qui fait quoi" },
      closing: { label: "Clôture", caption: "Le soir" },
      reports: { label: "Rapport", caption: "Lu par les associés" },
    },
  },
  sections: {
    start: {
      title: "Premiers pas",
      intro: "L'administration est réservée à l'équipe. Elle est protégée par un mot de passe et un code à 6 chiffres.",
      blocks: [
        {
          heading: "Se connecter",
          ordered: true,
          items: [
            "Ouvrez /admin/login et saisissez votre e-mail et votre mot de passe.",
            "À la première connexion, configurez la vérification en deux étapes : scannez le QR code avec une application d'authentification (Google Authenticator, Microsoft Authenticator, 1Password…).",
            "Ensuite, à chaque connexion, saisissez le code à 6 chiffres affiché par l'application.",
            "Appareil perdu ? Un administrateur peut réinitialiser votre vérification.",
          ],
        },
        {
          heading: "Se repérer",
          items: [
            "Le menu de gauche contient les six entrées du quotidien : Aujourd'hui, Ventes, Clients, Stock, Caisse et Journée. Site web, Équipe et Paramètres sont rangés sous « Plus ».",
            "Chaque entrée regroupe plusieurs pages sous forme d'onglets en haut de l'écran (par exemple Ventes → Toutes les ventes, Paiements, Production).",
            "Le bouton « Nouveau » de la barre du haut crée rapidement une vente, une dépense, un client, une activité du journal ou une tâche.",
            "La barre de recherche trouve un client, un numéro de vente, une demande, un message ou un article.",
            "La cloche ouvre vos notifications : nouvelle vente, paiement, stock bas, tâche assignée, incident…",
            "Votre nom, en bas du menu (sur téléphone : vos initiales, en haut à droite), ouvre votre compte : langue de l'interface (français, anglais, arabe), ce guide, le site public et la déconnexion.",
            "Sur téléphone, une barre en bas de l'écran donne accès aux entrées principales ; « Plus » ouvre le menu complet.",
          ],
        },
      ],
    },
    roles: {
      title: "Rôles et droits",
      intro: "Chaque membre a un rôle. Le menu n'affiche que ce que votre rôle permet, et la base de données vérifie de nouveau les droits à chaque action.",
      blocks: [
        {
          heading: "Administrateur",
          items: ["Tous les droits : site web, équipe, paramètres, et corrections (annuler un paiement ou une dépense, corriger une journée clôturée)."],
        },
        {
          heading: "Gérant",
          items: [
            "Fait tourner l'activité au quotidien : ventes, paiements, clients, stock, dépenses, journal, tâches.",
            "Clôture la journée. Ne peut pas annuler un paiement ou une dépense ni corriger une journée déjà clôturée : il le demande à un administrateur.",
          ],
        },
        {
          heading: "Associé",
          items: [
            "Suit l'activité à distance : voit tous les écrans et chiffres de gestion, sans pouvoir enregistrer de vente ni de dépense.",
            "Peut commenter le journal et les rapports, et créer ou assigner des tâches (demandes de suivi).",
          ],
        },
        {
          heading: "Ajouter un membre",
          ordered: true,
          items: [
            "Un administrateur invite la personne depuis Supabase (Authentication → Users → Invite).",
            "Dans Équipe → Membres, il saisit son e-mail pour rattacher le compte (sans aucun droit au départ).",
            "Il lui attribue un rôle. La personne active la vérification en deux étapes à sa première connexion.",
          ],
        },
      ],
    },
    day: {
      title: "Une journée type",
      intro: "L'ordre conseillé pour qu'en fin de journée les chiffres soient justes.",
      blocks: [
        {
          ordered: true,
          items: [
            "Ouvrez « Aujourd'hui » : la liste « À faire » montre ce qui attend (commandes à confirmer ou à livrer, nouvelles demandes, messages, stock bas, tâches en retard).",
            "Enregistrez chaque vente au moment où elle a lieu : Aujourd'hui → « Vendre », scannez, puis « Encaisser ».",
            "Enregistrez chaque dépense ou achat dès qu'il est payé (Nouveau → Dépense ou achat), avec le justificatif si possible.",
            "Traitez les demandes et messages reçus par le site (Clients → Demandes de devis / Messages du site).",
            "Faites avancer les commandes en production (Ventes → Production).",
            "Notez au journal ce qui compte : livraison, rendez-vous client, visite fournisseur, incident…",
            "En fin de journée, ouvrez Journée → Clôture, vérifiez le résumé, ajoutez vos observations, puis clôturez la journée.",
          ],
        },
      ],
    },
    today: {
      title: "Aujourd'hui",
      intro: "La page d'accueil : les chiffres du jour et ce qui attend une action.",
      blocks: [
        {
          items: [
            "Ventes du jour, encaissé aujourd'hui et reste à encaisser (tout ce que les clients doivent encore).",
            "« À faire » : chaque ligne est un lien direct vers les éléments concernés. Quand la liste est vide, rien n'attend.",
            "Les boutons du haut créent une vente, une dépense, un client, une activité ou une tâche.",
          ],
        },
      ],
    },
    sales: {
      title: "Ventes",
      intro: "Toutes les ventes et commandes, leurs paiements et leur avancement en production.",
      blocks: [
        {
          heading: "Enregistrer une vente",
          ordered: true,
          items: [
            "Nouveau → Vente (ou Ventes → Nouvelle vente).",
            "Choisissez le client, ou laissez « Client de passage » pour une vente au comptoir.",
            "Ajoutez les lignes : « + Produit » (article du stock, déduit automatiquement), « + Service », ou « + Ligne libre » pour une production sur mesure.",
            "Ajoutez une remise si besoin. Les totaux sont recalculés par le serveur.",
            "Enregistrez. Le numéro de vente est attribué automatiquement.",
          ],
        },
        {
          heading: "Scanner les articles avec le téléphone",
          ordered: true,
          items: [
            "Aujourd'hui → « Vendre » (ou Nouveau → Scanner une vente) : la caméra s'ouvre. La première fois, autorisez l'accès à la caméra.",
            "Visez le code-barres : l'article s'ajoute à la vente avec son prix, avec un bip. Scanner le même article à nouveau ajoute 1.",
            "Pour une commande en gros, scannez l'article une fois puis tapez la quantité sur sa ligne.",
            "Touchez « Terminer », puis « Encaisser » : la vente, le paiement en espèces et la sortie de stock sont enregistrés automatiquement, et l'écran se vide pour le client suivant. Changez le mode de paiement ou choisissez un client en un geste si besoin. Pour une commande à livrer plus tard ou non payée, décochez « Remis au client » ou « Payé maintenant ».",
            "Le scanner lit le code-barres du fabricant (EAN, ISBN…) s'il est enregistré sur l'article, ou l'étiquette MSLAB (référence de l'article).",
            "Un lecteur de codes-barres USB ou Bluetooth fonctionne aussi : cliquez dans le champ « Code-barres ou référence » et scannez.",
            "Code inconnu ? Touchez « Créer un article avec ce code » (nouvel onglet), enregistrez l'article, revenez à la vente et scannez de nouveau : la vente en cours est conservée.",
          ],
        },
        {
          heading: "Paiements",
          items: [
            "Sur la fiche d'une vente, « Enregistrer un paiement » : montant, mode (espèces, virement, chèque, carte, autre) et référence.",
            "Une vente peut être payée en plusieurs fois ; elle passe de « Non payée » à « Partiellement payée » puis « Payée ».",
            "L'onglet Paiements liste tous les encaissements par date.",
          ],
        },
        {
          heading: "Suivre la commande",
          items: [
            "Étapes : Nouvelle → Confirmée → En production → Prête à livrer → Livrée.",
            "Ventes → Production montre les commandes par étape. Ouvrez une commande pour la faire avancer, désigner un responsable, fixer la date de livraison promise et noter les détails de production (tailles, couleurs, finitions…).",
            "Une commande dont la date de livraison est dépassée est signalée « En retard ».",
          ],
        },
      ],
    },
    customers: {
      title: "Clients",
      intro: "Les fiches clients et tout ce qui arrive par le site public.",
      blocks: [
        {
          heading: "Fiches clients",
          items: [
            "Particulier ou entreprise / institution, avec coordonnées, ventes, paiements et solde dû.",
            "Ajoutez des notes de suivi : note, appel, rendez-vous, relance.",
          ],
        },
        {
          heading: "Demandes de devis et messages du site",
          ordered: true,
          items: [
            "Le nombre à côté de « Clients » dans le menu indique les nouvelles demandes et nouveaux messages.",
            "Ouvrez la demande, lisez-la, puis changez son statut au fil du traitement.",
            "Liez-la à un client : si un client existe avec le même e-mail ou téléphone, il est proposé ; sinon, « Créer le client ».",
            "Quand le client confirme, cliquez « Nouvelle vente » depuis la demande : la vente lui est rattachée.",
          ],
        },
      ],
    },
    stock: {
      title: "Stock",
      intro: "Les articles (produits, matières, services) et chaque entrée ou sortie de stock.",
      blocks: [
        {
          items: [
            "Articles : créez un article avec son unité, son coût d'achat, son prix de vente et son seuil minimal. La référence (SKU) est attribuée automatiquement.",
            "Ajouter des articles : Stock → Ajouter. Scannez un produit (s'il existe, indiquez la quantité ; sinon son nom et ses prix), ou importez un fichier Excel avec les colonnes Nom, Prix d'achat, Prix de vente, Code-barres, Quantité (modèle téléchargeable). Chaque ligne est vérifiée avant l'import ; choisissez si les quantités sont du stock déjà possédé ou une livraison achetée.",
            "La quantité en stock ne se modifie jamais à la main : elle change uniquement par des mouvements enregistrés (stock initial, entrée, sortie, perte, endommagé, ajustement d'inventaire). Les ventes et les achats créent leurs mouvements automatiquement.",
            "Mouvements : registre complet et non modifiable — qui a fait quoi, quand et pourquoi.",
            "Achats : un achat de marchandises ou de matières ajoute la quantité au stock, met à jour le coût d'achat et est enregistré comme dépense de type « achat de stock ».",
            "Recevoir une livraison : Aujourd'hui → « Recevoir une livraison » (ou Nouveau → Scanner une livraison). Scannez chaque article reçu (scanner à nouveau ajoute 1). Un code inconnu ? Touchez « Créer l'article », donnez son nom : il est créé avec ce code-barres. Puis « Enregistrer la réception » : le stock, le coût d'achat et la dépense sont mis à jour automatiquement. Pour les articles sans code-barres, « Imprimer les étiquettes » est proposé avec les bonnes quantités.",
            "Fournisseurs : la liste utilisée dans les achats et les dépenses.",
            "Code-barres du fabricant : sur la fiche d'un article, saisissez-le ou touchez l'icône de scan pour le lire avec la caméra. Il sera reconnu par le scanner de vente.",
            "Étiquettes : Stock → Étiquettes. Indiquez le nombre d'étiquettes par article, puis imprimez (50 × 30 mm, sur imprimante d'étiquettes ou papier A4 adhésif). Collez-les sur les produits sans code-barres : le scanner de vente les reconnaît.",
            "Quand un article passe sous son seuil minimal, il apparaît dans « À faire » et une notification est envoyée.",
          ],
        },
      ],
    },
    cash: {
      title: "Caisse",
      intro: "L'argent qui entre (paiements des ventes) et qui sort (dépenses et achats), et ce que les clients doivent encore.",
      blocks: [
        {
          heading: "Synthèse",
          items: [
            "Chiffre d'affaires, encaissements, sorties et créances sur la période choisie.",
            "Le chiffre d'affaires n'est pas un bénéfice. Le bénéfice net n'est pas calculé.",
          ],
        },
        {
          heading: "Dépenses : choisir la bonne nature",
          items: [
            "Charge d'exploitation : loyer, transport, électricité… Comptée dans le résultat d'exploitation.",
            "Achat de stock : réapprovisionnement. Augmente le stock, n'est pas comptée comme charge (pas de double comptage).",
            "Investissement : machine, matériel durable. Sortie d'argent, hors résultat d'exploitation.",
            "Joignez le justificatif (photo du reçu ou de la facture) quand vous l'avez.",
          ],
        },
        {
          heading: "Analyses",
          items: [
            "Analyses : évolution du chiffre d'affaires, taux de livraison, créances par ancienneté, ventes par produit, dépenses par catégorie, valeur du stock, activité des clients.",
            "Les rapports et fiches s'impriment ou s'enregistrent en PDF avec le bouton « Imprimer / PDF ».",
          ],
        },
      ],
    },
    journal: {
      title: "Journée",
      intro: "Ce qui se passe dans la journée, les tâches de l'équipe, la clôture du soir et les rapports qu'elle crée.",
      blocks: [
        {
          heading: "Journal du jour",
          items: [
            "Un bouton par type d'activité : production terminée, rendez-vous client, nouvelle commande, livraison, visite fournisseur, achat, maintenance, tâche administrative, problème / incident, autre.",
            "Ajoutez une description et, si besoin, une pièce jointe. Un incident déclenche une notification.",
          ],
        },
        {
          heading: "Tâches",
          items: [
            "Une tâche a un responsable, une priorité (basse, normale, haute, urgente) et une échéance.",
            "Le responsable la fait passer de « À faire » à « En cours », puis « Terminée » (ou « Bloquée » s'il y a un obstacle).",
            "Une tâche peut être liée à une vente, une demande ou un rapport ; elle apparaît alors sur leur fiche.",
          ],
        },
        {
          heading: "Clôturer la journée",
          ordered: true,
          items: [
            "Journée → Clôture : le résumé financier et opérationnel est calculé automatiquement.",
            "Vérifiez qu'aucune vente, aucun paiement ni aucune dépense du jour ne manque.",
            "Remplissez les observations, problèmes rencontrés, décisions importantes et priorités pour demain.",
            "Cliquez « Clôturer la journée ». Le rapport est figé et la journée verrouillée : plus rien ne peut être daté de ce jour, sauf correction par un administrateur.",
          ],
        },
        {
          heading: "Rapports",
          items: [
            "Journée → Rapports : une fiche par journée clôturée, créée par la Clôture et figée. Les associés peuvent la commenter et demander un suivi (tâche liée).",
            "Les rapports s'impriment ou s'enregistrent en PDF avec le bouton « Imprimer / PDF ».",
          ],
        },
      ],
    },
    website: {
      title: "Site web",
      intro: "Le contenu du site public. Toute modification ici est visible par les visiteurs.",
      blocks: [
        {
          items: [
            "Produits et catégories : le catalogue affiché sur le site (textes en français, arabe et anglais, photos, caractéristiques).",
            "Services : les services de production présentés sur le site.",
            "Studio : la personnalisation en ligne et le portfolio.",
            "N'affichez que des informations vérifiées : pas de prix, chiffres, références clients ou certifications inventés. Un champ laissé vide est simplement masqué sur le site.",
          ],
        },
      ],
    },
    team: {
      title: "Équipe",
      intro: "Qui a accès à l'administration, et l'historique de ce qui a été fait.",
      blocks: [
        {
          items: [
            "Membres : la liste de l'équipe et le rôle de chacun. C'est ici qu'un administrateur rattache un nouveau compte et attribue un rôle.",
            "Historique des modifications : chaque création, modification ou suppression — qui, quoi et quand. Lecture seule, réservé aux administrateurs. Ce n'est pas le Journal du jour.",
          ],
        },
      ],
    },
    settings: {
      title: "Paramètres",
      intro: "Les réglages, à modifier rarement.",
      blocks: [
        {
          items: [
            "Entreprise : les informations publiques affichées sur le site (téléphone, adresse, e-mail, réseaux, mentions légales). Une valeur vide n'est pas affichée.",
            "Catégories stock & dépenses : les listes pour classer les articles en stock et les dépenses (les rayons du site sont dans Site web → Catégories du site).",
            "Numérotation : le format des numéros de vente (préfixe, nombre de chiffres, remise à zéro chaque année). Les numéros se suivent sans trou.",
          ],
        },
      ],
    },
    corrections: {
      title: "Corriger une erreur",
      intro: "Rien n'est effacé : chaque correction laisse une trace, avec son motif.",
      blocks: [
        {
          items: [
            "Erreur sur un paiement : un administrateur l'annule depuis la fiche de la vente, avec un motif. Le paiement reste visible, marqué « Annulé ».",
            "Annuler une vente : le stock déduit est remis en stock. Une vente qui a encore des paiements valides ne peut pas être annulée : annulez d'abord les paiements.",
            "Erreur sur une dépense : un administrateur l'annule avec un motif. Les articles achetés ressortent du stock (refusé s'ils ont déjà été utilisés).",
            "Erreur de stock : enregistrez un mouvement « Ajustement d'inventaire » avec la raison, plutôt que de chercher à modifier la quantité.",
            "Oubli sur une journée clôturée : demandez à un administrateur. Il enregistre l'opération, puis corrige le rapport en recalculant les chiffres ; les anciens chiffres restent dans l'historique des corrections.",
          ],
        },
      ],
    },
    help: {
      title: "En cas de problème",
      intro: "Les situations les plus fréquentes.",
      blocks: [
        {
          items: [
            "Je ne vois pas un menu ou un bouton : votre rôle ne le permet pas. Demandez à un administrateur.",
            "« Accès refusé » ou retour à la page de connexion : votre session a expiré. Reconnectez-vous.",
            "Une opération est refusée sur une date passée : la journée est probablement clôturée. Voir « Corriger une erreur ».",
            "Un chiffre affiche 0 ou « — » : aucune opération n'a encore été enregistrée sur la période.",
            "Pour changer la langue de l'interface : ouvrez votre compte (votre nom ou vos initiales) → Langue de l'interface.",
          ],
        },
      ],
    },
  },
};

const en: GuideDict = {
  title: "User guide",
  description: "How to use the MSLAB back office day to day: where everything is, who can do what, and the steps for everyday operations.",
  contents: "Contents",
  youAre: "You are signed in with the role: {role}. The menus you see depend on this role.",
  pages: "Pages in this part",
  noAccess: "Your role does not give access to this part. It is described for information; ask an administrator if you need it.",
  backToTop: "Back to contents",
  map: {
    title: "How everything connects",
    intro: "The back office follows four circuits. Each box opens its page; below it, where to find it in the menu.",
    link: "How does everything connect?",
    confuseTitle: "Don't mix up",
    confuse: [
      "\"Items\" (Stock) = what you sell and count. \"Website products\" (Website) = the online showcase. Changing one does not change the other.",
      "\"Daily journal\" (Day) = what happens in the workshop. \"Change history\" (Team) = who changed what in the back office.",
      "\"Website categories\" = the showcase sections. \"Stock & expense categories\" (Settings) = the internal classification.",
      "A stock purchase is also an expense: the same line appears in Stock → Purchases and in Cash → Expenses. It is not a duplicate.",
    ],
    lanes: {
      sell: "Sell",
      restock: "Restock",
      money: "Follow the money",
      day: "Every day",
    },
    steps: {
      site: { label: "Website", caption: "Visitors see your products" },
      requests: { label: "Requests", caption: "Arrive from the website" },
      customers: { label: "Customer", caption: "Record created or linked" },
      sale: { label: "Sale", caption: "Takes from stock" },
      production: { label: "Production", caption: "Until delivery" },
      payments: { label: "Payment", caption: "Money comes in" },
      suppliers: { label: "Supplier", caption: "Delivers the goods" },
      purchase: { label: "Purchase", caption: "Adds to stock" },
      items: { label: "Items", caption: "Taken by sales" },
      labels: { label: "Labels", caption: "For scanning" },
      moneyIn: { label: "Money in", caption: "Sale payments" },
      moneyOut: { label: "Money out", caption: "Expenses and purchases" },
      summary: { label: "Summary", caption: "What is still owed" },
      analytics: { label: "Analytics", caption: "Trends" },
      journal: { label: "Daily journal", caption: "What happened" },
      tasks: { label: "Tasks", caption: "Who does what" },
      closing: { label: "Closing", caption: "In the evening" },
      reports: { label: "Report", caption: "Read by associates" },
    },
  },
  sections: {
    start: {
      title: "Getting started",
      intro: "The back office is for the team only. It is protected by a password and a 6-digit code.",
      blocks: [
        {
          heading: "Signing in",
          ordered: true,
          items: [
            "Open /admin/login and enter your email and password.",
            "The first time, set up two-step verification: scan the QR code with an authenticator app (Google Authenticator, Microsoft Authenticator, 1Password…).",
            "After that, enter the 6-digit code shown by the app each time you sign in.",
            "Lost your device? An administrator can reset your verification.",
          ],
        },
        {
          heading: "Finding your way",
          items: [
            "The left menu holds the six daily entries: Today, Sales, Customers, Stock, Cash and Day. Website, Team and Settings are folded under \"More\".",
            "Each entry groups several pages as tabs at the top of the screen (for example Sales → All sales, Payments, Production).",
            "The \"New\" button in the top bar quickly creates a sale, an expense, a customer, a journal activity or a task.",
            "The search bar finds a customer, a sale number, a request, a message or an item.",
            "The bell opens your notifications: new sale, payment, low stock, task assigned, incident…",
            "Your name, at the bottom of the menu (on a phone: your initials, top corner), opens your account: interface language (French, English, Arabic), this guide, the public website and sign out.",
            "On a phone, a bar at the bottom of the screen gives access to the main entries; \"More\" opens the full menu.",
          ],
        },
      ],
    },
    roles: {
      title: "Roles and rights",
      intro: "Each member has a role. The menu only shows what your role allows, and the database checks the rights again on every action.",
      blocks: [
        {
          heading: "Administrator",
          items: ["All rights: website, team, settings, and corrections (void a payment or an expense, correct a closed day)."],
        },
        {
          heading: "Manager (Gérant)",
          items: [
            "Runs the business day to day: sales, payments, customers, stock, expenses, journal, tasks.",
            "Closes the day. Cannot void a payment or an expense or correct a day already closed: asks an administrator.",
          ],
        },
        {
          heading: "Associate",
          items: [
            "Follows the business remotely: sees every business screen and figure, without recording sales or expenses.",
            "Can comment on the journal and on reports, and create or assign tasks (follow-up requests).",
          ],
        },
        {
          heading: "Adding a member",
          ordered: true,
          items: [
            "An administrator invites the person from Supabase (Authentication → Users → Invite).",
            "In Team → Members, they enter the person's email to attach the account (with no rights at first).",
            "They assign a role. The person enables two-step verification at first sign-in.",
          ],
        },
      ],
    },
    day: {
      title: "A typical day",
      intro: "The recommended order so the figures are right at the end of the day.",
      blocks: [
        {
          ordered: true,
          items: [
            "Open \"Today\": the \"To do\" list shows what is waiting (orders to confirm or deliver, new requests, messages, low stock, overdue tasks).",
            "Record each sale when it happens: Today → \"Sell\", scan, then \"Take payment\".",
            "Record each expense or purchase as soon as it is paid (New → Expense or purchase), with the receipt if possible.",
            "Handle the requests and messages received through the website (Customers → Quote requests / Website messages).",
            "Move orders forward in production (Sales → Production).",
            "Log what matters in the journal: delivery, customer meeting, supplier visit, incident…",
            "At the end of the day, open Day → Closing, check the summary, add your notes, then close the day.",
          ],
        },
      ],
    },
    today: {
      title: "Today",
      intro: "The home page: today's figures and what is waiting for action.",
      blocks: [
        {
          items: [
            "Today's sales, collected today and still to collect (everything customers still owe).",
            "\"To do\": each line links straight to the items concerned. When the list is empty, nothing is waiting.",
            "The buttons at the top create a sale, an expense, a customer, an activity or a task.",
          ],
        },
      ],
    },
    sales: {
      title: "Sales",
      intro: "Every sale and order, their payments and their progress in production.",
      blocks: [
        {
          heading: "Recording a sale",
          ordered: true,
          items: [
            "New → Sale (or Sales → New sale).",
            "Choose the customer, or leave \"Walk-in customer\" for a counter sale.",
            "Add the lines: \"+ Product\" (stock item, deducted automatically), \"+ Service\", or \"+ Custom line\" for custom production.",
            "Add a discount if needed. Totals are recomputed by the server.",
            "Save. The sale number is assigned automatically.",
          ],
        },
        {
          heading: "Scanning items with the phone",
          ordered: true,
          items: [
            "Today → \"Sell\" (or New → Scan a sale): the camera opens. The first time, allow camera access.",
            "Aim at the barcode: the item is added to the sale with its price, with a beep. Scanning the same item again adds 1.",
            "For a bulk order, scan the item once then type the quantity on its line.",
            "Tap \"Done\", then \"Take payment\": the sale, the cash payment and the stock exit are recorded automatically, and the screen clears for the next customer. Change the payment method or pick a customer in one tap if needed. For an order delivered later or not yet paid, untick \"Handed to the customer\" or \"Paid now\".",
            "The scanner reads the manufacturer barcode (EAN, ISBN…) if it is saved on the item, or the MSLAB label (item reference).",
            "A USB or Bluetooth barcode reader also works: click in the \"Barcode or reference\" field and scan.",
            "Unknown code? Tap \"Create an item with this code\" (new tab), save the item, come back to the sale and scan again: the sale in progress is kept.",
          ],
        },
        {
          heading: "Payments",
          items: [
            "On a sale's page, \"Record a payment\": amount, method (cash, bank transfer, cheque, card, other) and reference.",
            "A sale can be paid in several instalments; it goes from \"Unpaid\" to \"Partially paid\" then \"Paid\".",
            "The Payments tab lists every payment by date.",
          ],
        },
        {
          heading: "Following the order",
          items: [
            "Stages: New → Confirmed → In production → Ready for delivery → Delivered.",
            "Sales → Production shows orders by stage. Open an order to move it forward, assign someone, set the promised delivery date and note the production details (sizes, colours, finishes…).",
            "An order past its delivery date is flagged \"Late\".",
          ],
        },
      ],
    },
    customers: {
      title: "Customers",
      intro: "Customer records and everything that arrives through the public website.",
      blocks: [
        {
          heading: "Customer records",
          items: [
            "Individual or company / institution, with contact details, sales, payments and balance owed.",
            "Add follow-up notes: note, call, meeting, follow-up.",
          ],
        },
        {
          heading: "Website quote requests and messages",
          ordered: true,
          items: [
            "The number next to \"Customers\" in the menu shows new requests and new messages.",
            "Open the request, read it, then change its status as you handle it.",
            "Link it to a customer: if a customer exists with the same email or phone it is suggested; otherwise, \"Create customer\".",
            "When the customer confirms, click \"New sale\" from the request: the sale is attached to them.",
          ],
        },
      ],
    },
    stock: {
      title: "Stock",
      intro: "Items (products, materials, services) and every stock entry or exit.",
      blocks: [
        {
          items: [
            "Items: create an item with its unit, purchase cost, selling price and minimum level. The reference (SKU) is assigned automatically.",
            "Adding items: Stock → Add. Scan a product (if it exists, enter the quantity; otherwise its name and prices), or import an Excel file with the columns Name, Purchase price, Selling price, Barcode, Quantity (template provided). Every row is checked before importing; choose whether the quantities are stock you already own or a delivery you bought.",
            "The quantity on hand is never edited by hand: it only changes through recorded movements (initial stock, entry, exit, loss, damaged, stock-count adjustment). Sales and purchases create their movements automatically.",
            "Movements: complete, unchangeable ledger — who did what, when and why.",
            "Purchases: a purchase of goods or materials adds the quantity to stock, updates the purchase cost and is recorded as a \"stock purchase\" expense.",
            "Receiving a delivery: Today → \"Receive a delivery\" (or New → Scan a delivery). Scan each received item (scanning again adds 1). Unknown code? Tap \"Create the item\", give its name: it is created with that barcode. Then \"Save the delivery\": stock, purchase cost and the expense are updated automatically. For items without a barcode, \"Print the labels\" is offered with the right quantities.",
            "Suppliers: the list used in purchases and expenses.",
            "Manufacturer barcode: on an item's page, type it or tap the scan icon to read it with the camera. The sale scanner will recognise it.",
            "Labels: Stock → Labels. Enter how many labels per item, then print (50 × 30 mm, on a label printer or adhesive A4 paper). Stick them on products without a barcode: the sale scanner recognises them.",
            "When an item falls below its minimum level, it appears in \"To do\" and a notification is sent.",
          ],
        },
      ],
    },
    cash: {
      title: "Cash",
      intro: "Money coming in (sale payments) and going out (expenses and purchases), and what customers still owe.",
      blocks: [
        {
          heading: "Summary",
          items: [
            "Revenue, payments collected, cash out and receivables over the chosen period.",
            "Revenue is not profit. Net profit is not computed.",
          ],
        },
        {
          heading: "Expenses: choosing the right nature",
          items: [
            "Operating expense: rent, transport, electricity… Counted in the operating result.",
            "Stock purchase: restocking. Increases stock, not counted as an expense (no double counting).",
            "Investment: machine, durable equipment. Cash out, outside the operating result.",
            "Attach the receipt (photo of the receipt or invoice) when you have it.",
          ],
        },
        {
          heading: "Analytics",
          items: [
            "Analytics: revenue trend, delivery rate, receivables by age, sales by product, expenses by category, stock value, customer activity.",
            "Reports and records can be printed or saved as PDF with the \"Print / PDF\" button.",
          ],
        },
      ],
    },
    journal: {
      title: "Day",
      intro: "What happens during the day, the team's tasks, the evening closing and the reports it creates.",
      blocks: [
        {
          heading: "Daily journal",
          items: [
            "One button per activity type: production completed, customer meeting, new order, delivery, supplier visit, purchase, maintenance, administrative task, problem / incident, other.",
            "Add a description and, if needed, an attachment. An incident triggers a notification.",
          ],
        },
        {
          heading: "Tasks",
          items: [
            "A task has an assignee, a priority (low, normal, high, urgent) and a due date.",
            "The assignee moves it from \"To do\" to \"In progress\", then \"Completed\" (or \"Blocked\" if something is in the way).",
            "A task can be linked to a sale, a request or a report; it then appears on their page.",
          ],
        },
        {
          heading: "Closing the day",
          ordered: true,
          items: [
            "Day → Closing: the financial and operational summary is computed automatically.",
            "Check that no sale, payment or expense of the day is missing.",
            "Fill in the general notes, problems encountered, important decisions and priorities for tomorrow.",
            "Click \"Close the day\". The report is frozen and the day locked: nothing more can be dated on that day, except a correction by an administrator.",
          ],
        },
        {
          heading: "Reports",
          items: [
            "Day → Reports: one frozen record per closed day, created by Closing. Associates can comment on it and request a follow-up (linked task).",
            "Reports can be printed or saved as PDF with the \"Print / PDF\" button.",
          ],
        },
      ],
    },
    website: {
      title: "Website",
      intro: "The content of the public website. Any change here is visible to visitors.",
      blocks: [
        {
          items: [
            "Products and categories: the catalogue shown on the website (texts in French, Arabic and English, photos, specifications).",
            "Services: the production services presented on the website.",
            "Studio: online customisation and the portfolio.",
            "Only publish verified information: no invented prices, figures, client references or certifications. A field left empty is simply hidden on the website.",
          ],
        },
      ],
    },
    team: {
      title: "Team",
      intro: "Who has access to the back office, and the history of what was done.",
      blocks: [
        {
          items: [
            "Members: the team list and each person's role. This is where an administrator attaches a new account and assigns a role.",
            "Change history: every creation, change or deletion — who, what and when. Read-only, administrators only. It is not the Daily journal.",
          ],
        },
      ],
    },
    settings: {
      title: "Settings",
      intro: "Configuration, to change rarely.",
      blocks: [
        {
          items: [
            "Company: the public information shown on the website (phone, address, email, social networks, legal notice). An empty value is not shown.",
            "Stock & expense categories: the lists used to classify stock items and expenses (the website sections are in Website → Website categories).",
            "Numbering: the format of sale numbers (prefix, number of digits, yearly reset). Numbers follow each other with no gap.",
          ],
        },
      ],
    },
    corrections: {
      title: "Fixing a mistake",
      intro: "Nothing is erased: each correction leaves a trace, with its reason.",
      blocks: [
        {
          items: [
            "Wrong payment: an administrator voids it from the sale's page, with a reason. The payment stays visible, marked \"Voided\".",
            "Cancelling a sale: the deducted stock is put back. A sale that still has valid payments cannot be cancelled: void the payments first.",
            "Wrong expense: an administrator voids it with a reason. Purchased items leave stock again (refused if they have already been used).",
            "Stock mistake: record a \"Stock-count adjustment\" movement with the reason, rather than trying to edit the quantity.",
            "Something forgotten on a closed day: ask an administrator. They record the operation, then correct the report with recomputed figures; the old figures stay in the correction history.",
          ],
        },
      ],
    },
    help: {
      title: "If something goes wrong",
      intro: "The most common situations.",
      blocks: [
        {
          items: [
            "I can't see a menu or a button: your role does not allow it. Ask an administrator.",
            "\"Access denied\" or back to the sign-in page: your session has expired. Sign in again.",
            "An operation is refused on a past date: the day is probably closed. See \"Fixing a mistake\".",
            "A figure shows 0 or \"—\": no operation has been recorded for the period yet.",
            "To change the interface language: open your account (your name or initials) → Interface language.",
          ],
        },
      ],
    },
  },
};

const ar: GuideDict = {
  title: "دليل الاستخدام",
  description: "كيفية استعمال إدارة MSLAB يوميًا: أين تجد كل شيء، ومن يمكنه فعل ماذا، وخطوات العمليات اليومية.",
  contents: "المحتويات",
  youAre: "أنت متصل بالدور: {role}. القوائم التي تراها تتبع هذا الدور.",
  pages: "صفحات هذا القسم",
  noAccess: "دورك لا يتيح الوصول إلى هذا القسم. وصفه هنا للاطلاع فقط؛ اطلب ذلك من المسؤول إذا احتجت إليه.",
  backToTop: "العودة إلى المحتويات",
  map: {
    title: "كيف يترابط كل شيء",
    intro: "تتبع الإدارة أربع دورات. كل خانة تفتح صفحتها؛ وتحتها مكانها في القائمة.",
    link: "كيف يترابط كل شيء؟",
    confuseTitle: "لا تخلط بين",
    confuse: [
      "«الأصناف» (المخزون) = ما تبيعه وتحصيه. «منتجات الموقع» (الموقع) = الواجهة على الإنترنت. تعديل أحدهما لا يغيّر الآخر.",
      "«سجل اليوم» (يوم العمل) = ما يجري في الورشة. «سجل التعديلات» (الفريق) = من عدّل ماذا في الإدارة.",
      "«فئات الموقع» = أقسام الواجهة. «فئات المخزون والمصاريف» (الإعدادات) = التصنيف الداخلي.",
      "شراء المخزون هو أيضًا مصروف: يظهر السطر نفسه في المخزون ← المشتريات وفي الصندوق ← المصاريف. ليس تكرارًا.",
    ],
    lanes: {
      sell: "البيع",
      restock: "التموين",
      money: "تتبع المال",
      day: "كل يوم",
    },
    steps: {
      site: { label: "الموقع", caption: "يرى الزوار منتجاتك" },
      requests: { label: "الطلبات", caption: "تصل من الموقع" },
      customers: { label: "العميل", caption: "بطاقة تُنشأ أو تُربط" },
      sale: { label: "البيع", caption: "يُنقص المخزون" },
      production: { label: "الإنتاج", caption: "حتى التسليم" },
      payments: { label: "الدفعة", caption: "يدخل المال" },
      suppliers: { label: "المورد", caption: "يسلّم البضاعة" },
      purchase: { label: "الشراء", caption: "يزيد المخزون" },
      items: { label: "الأصناف", caption: "تُنقصها المبيعات" },
      labels: { label: "الملصقات", caption: "للمسح" },
      moneyIn: { label: "المداخيل", caption: "مدفوعات المبيعات" },
      moneyOut: { label: "المخارج", caption: "المصاريف والمشتريات" },
      summary: { label: "الملخص", caption: "ما بقي للتحصيل" },
      analytics: { label: "التحليلات", caption: "الاتجاهات" },
      journal: { label: "سجل اليوم", caption: "ما حدث" },
      tasks: { label: "المهام", caption: "من يفعل ماذا" },
      closing: { label: "الإقفال", caption: "في المساء" },
      reports: { label: "التقرير", caption: "يقرؤه الشركاء" },
    },
  },
  sections: {
    start: {
      title: "البداية",
      intro: "الإدارة مخصصة للفريق فقط، ومحمية بكلمة مرور ورمز من 6 أرقام.",
      blocks: [
        {
          heading: "تسجيل الدخول",
          ordered: true,
          items: [
            "افتح ‎/admin/login‎ وأدخل بريدك الإلكتروني وكلمة المرور.",
            "في أول دخول، فعّل التحقق بخطوتين: امسح رمز QR بتطبيق مصادقة (Google Authenticator أو Microsoft Authenticator أو 1Password…).",
            "بعد ذلك، أدخل في كل دخول الرمز المكوّن من 6 أرقام الذي يعرضه التطبيق.",
            "فقدت جهازك؟ يمكن للمسؤول إعادة ضبط التحقق الخاص بك.",
          ],
        },
        {
          heading: "التنقل",
          items: [
            "تضم القائمة الجانبية المداخل الستة اليومية: اليوم، المبيعات، العملاء، المخزون، الصندوق، ويوم العمل. أما الموقع والفريق والإعدادات فهي ضمن «المزيد».",
            "يجمع كل مدخل عدة صفحات على شكل تبويبات أعلى الشاشة (مثلًا المبيعات ← كل المبيعات، المدفوعات، الإنتاج).",
            "زر «جديد» في الشريط العلوي ينشئ بسرعة بيعًا أو مصروفًا أو عميلًا أو نشاطًا في السجل أو مهمة.",
            "شريط البحث يجد عميلًا أو رقم بيع أو طلبًا أو رسالة أو صنفًا.",
            "الجرس يفتح إشعاراتك: بيع جديد، دفعة، مخزون منخفض، مهمة مسندة، حادث…",
            "اسمك أسفل القائمة (على الهاتف: الأحرف الأولى من اسمك أعلى الشاشة) يفتح حسابك: لغة الواجهة (الفرنسية، الإنجليزية، العربية)، هذا الدليل، الموقع العمومي، وتسجيل الخروج.",
            "على الهاتف، يتيح شريط أسفل الشاشة الوصول إلى المداخل الرئيسية؛ و«المزيد» يفتح القائمة الكاملة.",
          ],
        },
      ],
    },
    roles: {
      title: "الأدوار والصلاحيات",
      intro: "لكل عضو دور. لا تعرض القائمة إلا ما يسمح به دورك، وتتحقق قاعدة البيانات من الصلاحيات من جديد عند كل عملية.",
      blocks: [
        {
          heading: "المسؤول",
          items: ["كل الصلاحيات: الموقع، الفريق، الإعدادات، والتصحيحات (إلغاء دفعة أو مصروف، تصحيح يوم مُقفل)."],
        },
        {
          heading: "المسيّر",
          items: [
            "يدير النشاط اليومي: المبيعات، المدفوعات، العملاء، المخزون، المصاريف، السجل، المهام.",
            "يُقفل اليوم. لا يمكنه إلغاء دفعة أو مصروف ولا تصحيح يوم مُقفل: يطلب ذلك من المسؤول.",
          ],
        },
        {
          heading: "الشريك",
          items: [
            "يتابع النشاط عن بُعد: يرى كل شاشات وأرقام التسيير، دون تسجيل مبيعات أو مصاريف.",
            "يمكنه التعليق على السجل والتقارير، وإنشاء المهام أو إسنادها (طلبات المتابعة).",
          ],
        },
        {
          heading: "إضافة عضو",
          ordered: true,
          items: [
            "يدعو المسؤول الشخص من Supabase (Authentication ← Users ← Invite).",
            "في الفريق ← الأعضاء، يُدخل بريده الإلكتروني لربط الحساب (دون أي صلاحية في البداية).",
            "يسند إليه دورًا. ويفعّل الشخص التحقق بخطوتين عند أول دخول.",
          ],
        },
      ],
    },
    day: {
      title: "يوم عمل نموذجي",
      intro: "الترتيب المنصوح به لتكون الأرقام صحيحة في نهاية اليوم.",
      blocks: [
        {
          ordered: true,
          items: [
            "افتح «اليوم»: تعرض قائمة «للإنجاز» ما ينتظر (طلبيات للتأكيد أو التسليم، طلبات جديدة، رسائل، مخزون منخفض، مهام متأخرة).",
            "سجّل كل بيع لحظة حدوثه: اليوم ← «البيع»، امسح ثم «تحصيل».",
            "سجّل كل مصروف أو شراء فور أدائه (جديد ← مصروف أو شراء)، مع الإثبات إن أمكن.",
            "عالج الطلبات والرسائل الواردة من الموقع (العملاء ← طلبات عروض الأسعار / رسائل الموقع).",
            "قدّم الطلبيات في الإنتاج (المبيعات ← الإنتاج).",
            "دوّن في السجل ما يهم: تسليم، موعد مع عميل، زيارة مورد، حادث…",
            "في نهاية اليوم، افتح يوم العمل ← الإقفال، راجع الملخص، أضف ملاحظاتك، ثم أقفل اليوم.",
          ],
        },
      ],
    },
    today: {
      title: "اليوم",
      intro: "الصفحة الرئيسية: أرقام اليوم وما ينتظر إجراءً.",
      blocks: [
        {
          items: [
            "مبيعات اليوم، المُحصَّل اليوم، والباقي للتحصيل (كل ما لا يزال العملاء مدينين به).",
            "«للإنجاز»: كل سطر رابط مباشر إلى العناصر المعنية. إذا كانت القائمة فارغة فلا شيء ينتظر.",
            "الأزرار في الأعلى تنشئ بيعًا أو مصروفًا أو عميلًا أو نشاطًا أو مهمة.",
          ],
        },
      ],
    },
    sales: {
      title: "المبيعات",
      intro: "كل المبيعات والطلبيات ومدفوعاتها وتقدمها في الإنتاج.",
      blocks: [
        {
          heading: "تسجيل بيع",
          ordered: true,
          items: [
            "جديد ← بيع (أو المبيعات ← بيع جديد).",
            "اختر العميل، أو اترك «عميل عابر» للبيع في المحل.",
            "أضف السطور: «+ منتج» (صنف من المخزون يُخصم تلقائيًا)، «+ خدمة»، أو «+ سطر حر» لإنتاج حسب الطلب.",
            "أضف تخفيضًا عند الحاجة. يعيد الخادم حساب المجاميع.",
            "احفظ. يُسند رقم البيع تلقائيًا.",
          ],
        },
        {
          heading: "مسح الأصناف بالهاتف",
          ordered: true,
          items: [
            "اليوم ← «البيع» (أو جديد ← مسح بيع): تُفتح الكاميرا. في المرة الأولى، اسمح بالوصول إلى الكاميرا.",
            "وجّه الكاميرا نحو الرمز الشريطي: يُضاف الصنف إلى البيع بثمنه مع صوت تنبيه. مسح الصنف نفسه مرة أخرى يضيف 1.",
            "للطلبيات بالجملة، امسح الصنف مرة واحدة ثم اكتب الكمية في سطره.",
            "انقر «إنهاء» ثم «تحصيل»: يُسجَّل البيع والدفعة نقدًا وخروج المخزون تلقائيًا، وتُفرَغ الشاشة للعميل التالي. غيّر طريقة الأداء أو اختر عميلًا بلمسة عند الحاجة. لطلبية تُسلَّم لاحقًا أو غير مؤداة، أزل علامة «سُلِّم للعميل» أو «مؤدى الآن».",
            "يقرأ الماسح الرمز الشريطي للمصنّع (EAN، ISBN…) إن كان محفوظًا في الصنف، أو ملصق MSLAB (مرجع الصنف).",
            "يعمل أيضًا قارئ رموز شريطية USB أو Bluetooth: انقر في حقل «الرمز الشريطي أو المرجع» ثم امسح.",
            "رمز غير معروف؟ انقر «إنشاء صنف بهذا الرمز» (تبويب جديد)، احفظ الصنف، ثم عد إلى البيع وامسح من جديد: يبقى البيع الجاري محفوظًا.",
          ],
        },
        {
          heading: "المدفوعات",
          items: [
            "في صفحة البيع، «تسجيل دفعة»: المبلغ، الطريقة (نقدًا، تحويل بنكي، شيك، بطاقة، أخرى) والمرجع.",
            "يمكن أداء البيع على عدة دفعات؛ فينتقل من «غير مؤداة» إلى «مؤداة جزئيًا» ثم «مؤداة».",
            "يعرض تبويب المدفوعات كل التحصيلات حسب التاريخ.",
          ],
        },
        {
          heading: "تتبع الطلبية",
          items: [
            "المراحل: جديدة ← مؤكدة ← قيد الإنتاج ← جاهزة للتسليم ← مُسلَّمة.",
            "المبيعات ← الإنتاج يعرض الطلبيات حسب المرحلة. افتح طلبية لتقديمها، وتعيين مسؤول، وتحديد تاريخ التسليم الموعود، وتدوين تفاصيل الإنتاج (المقاسات، الألوان، التشطيبات…).",
            "الطلبية التي تجاوزت تاريخ تسليمها تُعلَّم «متأخرة».",
          ],
        },
      ],
    },
    customers: {
      title: "العملاء",
      intro: "بطاقات العملاء وكل ما يصل عبر الموقع العمومي.",
      blocks: [
        {
          heading: "بطاقات العملاء",
          items: [
            "شخص أو شركة / مؤسسة، مع بيانات الاتصال والمبيعات والمدفوعات والرصيد المستحق.",
            "أضف ملاحظات المتابعة: ملاحظة، مكالمة، موعد، متابعة.",
          ],
        },
        {
          heading: "طلبات عروض الأسعار ورسائل الموقع",
          ordered: true,
          items: [
            "الرقم بجانب «العملاء» في القائمة يبيّن الطلبات والرسائل الجديدة.",
            "افتح الطلب واقرأه، ثم غيّر حالته مع تقدم المعالجة.",
            "اربطه بعميل: إذا وُجد عميل بنفس البريد أو الهاتف يُقترح؛ وإلا «إنشاء العميل».",
            "عندما يؤكد العميل، انقر «بيع جديد» من الطلب: يُربط البيع به.",
          ],
        },
      ],
    },
    stock: {
      title: "المخزون",
      intro: "الأصناف (منتجات، مواد، خدمات) وكل دخول أو خروج من المخزون.",
      blocks: [
        {
          items: [
            "الأصناف: أنشئ صنفًا بوحدته وتكلفة شرائه وثمن بيعه وحدّه الأدنى. يُسند المرجع (SKU) تلقائيًا.",
            "إضافة الأصناف: المخزون ← إضافة. امسح منتجًا (إن كان موجودًا أدخل الكمية؛ وإلا اسمه وأثمانه)، أو استورد ملف Excel بالأعمدة: الاسم، ثمن الشراء، ثمن البيع، الرمز الشريطي، الكمية (النموذج قابل للتحميل). يُتحقق من كل سطر قبل الاستيراد؛ اختر هل الكميات مخزون تملكه أم شحنة مشتراة.",
            "لا تُعدَّل الكمية المتوفرة يدويًا أبدًا: تتغير فقط عبر حركات مسجلة (مخزون أولي، دخول، خروج، ضياع، تلف، تسوية جرد). المبيعات والمشتريات تنشئ حركاتها تلقائيًا.",
            "الحركات: سجل كامل غير قابل للتعديل — من فعل ماذا ومتى ولماذا.",
            "المشتريات: شراء بضائع أو مواد يضيف الكمية إلى المخزون، ويحدّث تكلفة الشراء، ويُسجَّل مصروفًا من نوع «شراء مخزون».",
            "استلام شحنة: اليوم ← «استلام شحنة» (أو جديد ← مسح شحنة). امسح كل صنف مستلم (المسح مرة أخرى يضيف 1). رمز غير معروف؟ انقر «إنشاء الصنف» وأعطه اسمًا: يُنشأ بهذا الرمز الشريطي. ثم «حفظ الاستلام»: يُحدَّث المخزون وتكلفة الشراء والمصروف تلقائيًا. للأصناف بدون رمز شريطي، تُقترح «طباعة الملصقات» بالكميات الصحيحة.",
            "الموردون: القائمة المستعملة في المشتريات والمصاريف.",
            "الرمز الشريطي للمصنّع: في بطاقة الصنف، اكتبه أو انقر أيقونة المسح لقراءته بالكاميرا. سيتعرّف عليه ماسح البيع.",
            "الملصقات: المخزون ← الملصقات. أدخل عدد الملصقات لكل صنف ثم اطبع (50 × 30 مم، على طابعة ملصقات أو ورق A4 لاصق). ألصقها على المنتجات التي لا تحمل رمزًا شريطيًا: يتعرّف عليها ماسح البيع.",
            "عندما ينزل صنف تحت حدّه الأدنى، يظهر في «للإنجاز» ويُرسل إشعار.",
          ],
        },
      ],
    },
    cash: {
      title: "الصندوق",
      intro: "المال الداخل (مدفوعات المبيعات) والخارج (المصاريف والمشتريات)، وما لا يزال العملاء مدينين به.",
      blocks: [
        {
          heading: "الملخص",
          items: [
            "رقم المعاملات، التحصيلات، الخروج والديون على الفترة المختارة.",
            "رقم المعاملات ليس ربحًا. الربح الصافي غير محسوب.",
          ],
        },
        {
          heading: "المصاريف: اختيار الطبيعة الصحيحة",
          items: [
            "مصروف تشغيلي: الكراء، النقل، الكهرباء… يُحتسب في النتيجة التشغيلية.",
            "شراء مخزون: إعادة التموين. يزيد المخزون ولا يُحتسب مصروفًا (لا ازدواجية في الحساب).",
            "استثمار: آلة، معدات دائمة. خروج للمال خارج النتيجة التشغيلية.",
            "أرفق الإثبات (صورة الوصل أو الفاتورة) متى توفر.",
          ],
        },
        {
          heading: "التحليلات",
          items: [
            "التحليلات: تطور رقم المعاملات، نسبة التسليم، الديون حسب الأقدمية، المبيعات حسب المنتج، المصاريف حسب الفئة، قيمة المخزون، نشاط العملاء.",
            "تُطبع التقارير والبطاقات أو تُحفظ بصيغة PDF بزر «طباعة / PDF».",
          ],
        },
      ],
    },
    journal: {
      title: "يوم العمل",
      intro: "ما يحدث خلال اليوم، ومهام الفريق، وإقفال المساء والتقارير التي يُنشئها.",
      blocks: [
        {
          heading: "سجل اليوم",
          items: [
            "زر لكل نوع نشاط: إنتاج منتهٍ، موعد مع عميل، طلبية جديدة، تسليم، زيارة مورد، شراء، صيانة، مهمة إدارية، مشكل / حادث، أخرى.",
            "أضف وصفًا ومرفقًا عند الحاجة. الحادث يُطلق إشعارًا.",
          ],
        },
        {
          heading: "المهام",
          items: [
            "للمهمة مسؤول وأولوية (منخفضة، عادية، مرتفعة، مستعجلة) وأجل.",
            "ينقلها المسؤول من «للإنجاز» إلى «قيد الإنجاز» ثم «منجزة» (أو «متوقفة» إن وُجد عائق).",
            "يمكن ربط مهمة ببيع أو طلب أو تقرير؛ فتظهر حينها في بطاقته.",
          ],
        },
        {
          heading: "إقفال اليوم",
          ordered: true,
          items: [
            "يوم العمل ← الإقفال: يُحسب الملخص المالي والتشغيلي تلقائيًا.",
            "تأكد من عدم نسيان أي بيع أو دفعة أو مصروف لليوم.",
            "املأ الملاحظات العامة، والمشاكل المصادفة، والقرارات المهمة، وأولويات الغد.",
            "انقر «إقفال اليوم». يُجمَّد التقرير ويُقفل اليوم: لا يمكن تسجيل أي شيء بتاريخ ذلك اليوم إلا بتصحيح من المسؤول.",
          ],
        },
        {
          heading: "التقارير",
          items: [
            "يوم العمل ← التقارير: بطاقة مُجمَّدة لكل يوم مُقفل، يُنشئها الإقفال. يمكن للشركاء التعليق عليها وطلب متابعة (مهمة مرتبطة).",
            "تُطبع التقارير أو تُحفظ بصيغة PDF بزر «طباعة / PDF».",
          ],
        },
      ],
    },
    website: {
      title: "الموقع",
      intro: "محتوى الموقع العمومي. كل تعديل هنا يراه الزوار.",
      blocks: [
        {
          items: [
            "المنتجات والفئات: الكتالوج المعروض على الموقع (نصوص بالفرنسية والعربية والإنجليزية، صور، خصائص).",
            "الخدمات: خدمات الإنتاج المعروضة على الموقع.",
            "الاستوديو: التخصيص عبر الإنترنت وملف الأعمال.",
            "لا تنشر إلا معلومات موثوقة: لا أسعار ولا أرقام ولا مراجع عملاء ولا شهادات مختلقة. الحقل الفارغ يُخفى ببساطة على الموقع.",
          ],
        },
      ],
    },
    team: {
      title: "الفريق",
      intro: "من يصل إلى الإدارة، وتاريخ ما تم إنجازه.",
      blocks: [
        {
          items: [
            "الأعضاء: قائمة الفريق ودور كل شخص. هنا يربط المسؤول حسابًا جديدًا ويسند دورًا.",
            "سجل التعديلات: كل إنشاء أو تعديل أو حذف — من، ماذا، ومتى. للقراءة فقط، ومخصص للمسؤولين. ليس هو سجل اليوم.",
          ],
        },
      ],
    },
    settings: {
      title: "الإعدادات",
      intro: "الضبط، ويُعدَّل نادرًا.",
      blocks: [
        {
          items: [
            "المقاولة: المعلومات العمومية المعروضة على الموقع (الهاتف، العنوان، البريد، الشبكات، البيانات القانونية). القيمة الفارغة لا تُعرض.",
            "فئات المخزون والمصاريف: القوائم المستعملة لتصنيف أصناف المخزون والمصاريف (أقسام الموقع توجد في الموقع ← فئات الموقع).",
            "الترقيم: صيغة أرقام المبيعات (البادئة، عدد الأرقام، إعادة الضبط كل سنة). تتوالى الأرقام دون فجوات.",
          ],
        },
      ],
    },
    corrections: {
      title: "تصحيح خطأ",
      intro: "لا شيء يُمحى: كل تصحيح يترك أثرًا مع سببه.",
      blocks: [
        {
          items: [
            "خطأ في دفعة: يلغيها المسؤول من صفحة البيع مع ذكر السبب. تبقى الدفعة ظاهرة بعلامة «ملغاة».",
            "إلغاء بيع: يُعاد المخزون المخصوم. لا يمكن إلغاء بيع ما زالت له دفعات صالحة: ألغِ الدفعات أولًا.",
            "خطأ في مصروف: يلغيه المسؤول مع ذكر السبب. تخرج الأصناف المشتراة من المخزون من جديد (يُرفض إن استُعملت).",
            "خطأ في المخزون: سجّل حركة «تسوية جرد» مع السبب، بدل محاولة تعديل الكمية.",
            "نسيان في يوم مُقفل: اطلب من المسؤول. يسجل العملية ثم يصحح التقرير بإعادة حساب الأرقام؛ وتبقى الأرقام القديمة في سجل التصحيحات.",
          ],
        },
      ],
    },
    help: {
      title: "عند حدوث مشكل",
      intro: "الحالات الأكثر شيوعًا.",
      blocks: [
        {
          items: [
            "لا أرى قائمة أو زرًا: دورك لا يسمح بذلك. اطلب من المسؤول.",
            "«الوصول مرفوض» أو العودة إلى صفحة الدخول: انتهت جلستك. سجّل الدخول من جديد.",
            "رُفضت عملية بتاريخ سابق: الأرجح أن اليوم مُقفل. انظر «تصحيح خطأ».",
            "رقم يعرض 0 أو «—»: لم تُسجَّل أي عملية بعد في هذه الفترة.",
            "لتغيير لغة الواجهة: افتح حسابك (اسمك أو الأحرف الأولى منه) ← لغة الواجهة.",
          ],
        },
      ],
    },
  },
};

export const GUIDE_DICTIONARIES: Record<AdminLang, GuideDict> = { fr, en, ar };
export const guideDict = (lang: AdminLang): GuideDict => GUIDE_DICTIONARIES[lang];
