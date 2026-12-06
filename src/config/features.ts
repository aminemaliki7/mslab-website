/**
 * Site features that can be switched off without removing their code.
 *
 * STUDIO_ENABLED: the customization Studio (/studio, docs/STUDIO_CX_PLAN.md). Switched off by
 * the owner on 2026-11-24: every link and mention is hidden, /studio answers 404 and leaves the
 * sitemap. Set to true to bring it back everywhere at once.
 */
export const STUDIO_ENABLED = false;

/**
 * CREATORS_ENABLED: MSLAB Creators (docs/CREATOR_MARKETPLACE_AUDIT.md §5,
 * docs/CREATOR_SHOP_PROPOSAL.md): creator applications, sign-in, terms, workspace, the shop pages,
 * /c/ share links and the /admin/creators screens. Reached from the footer only (D11).
 * Temporarily disabled while creator authentication is being fixed. Set
 * NEXT_PUBLIC_CREATORS_ENABLED=true to restore creator pages, navigation and admin tools.
 */
export const CREATORS_ENABLED = process.env.NEXT_PUBLIC_CREATORS_ENABLED === "true";
