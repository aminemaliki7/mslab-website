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
 * /c/ share links and the /admin/creators screens. Reached from the header (the Creators door,
 * docs/POSITIONING.md §1) and the footer.
 * ON since 2026-12-05: migrations 20261205100000_creators_foundation.sql and
 * 20261206100000_creators_shop.sql are applied on the live project. Build with
 * NEXT_PUBLIC_CREATORS_ENABLED=false to switch it all off (every page 404, out of the sitemap,
 * footer link and admin menu hidden) — e.g. against a database without those migrations.
 */
export const CREATORS_ENABLED = process.env.NEXT_PUBLIC_CREATORS_ENABLED !== "false";

/**
 * CREATOR_SIGN_IN_ENABLED: creator sign-in (one-time e-mail code), the workspace links in both
 * headers, the creators footer, the apply page and the status page. Hidden on 2026-12-06 while the
 * e-mail pointed to localhost; back on 2026-12-07 — the e-mail now carries only the 6-digit code
 * (no link, nothing in a URL). The Supabase "Magic link" template must show {{ .Token }} without
 * {{ .ConfirmationURL }}, and Site URL must be https://mslab.ma (DEPLOYMENT_RUNBOOK.md §2).
 * Set to false to hide sign-in again; applications stay available either way.
 */
export const CREATOR_SIGN_IN_ENABLED = true;
