/**
 * Client IP for the per-IP-hash rate limit (docs/SECURITY_STRATEGY.md).
 *
 * On Vercel the platform overwrites `x-forwarded-for`, so its first entry is the visitor
 * (default behaviour, TRUSTED_PROXY_HOPS unset). Behind most other proxies (Cloud Run,
 * nginx `$proxy_add_x_forwarded_for`, Caddy) each hop APPENDS the address it saw, so the
 * first entries are whatever the visitor sent and can be spoofed to dodge the rate limit.
 * There, set TRUSTED_PROXY_HOPS to the number of proxies you control in front of Next.js:
 * the address appended by the outermost trusted proxy is used. Verify the value on the host
 * with a test request before relying on it (docs/SELF_HOSTING.md).
 */
export function pickClientIp(
  forwardedFor: string | null | undefined,
  realIp: string | null | undefined,
  trustedHops: string | null | undefined,
): string | null {
  const hops = Number.parseInt(trustedHops ?? "", 10);
  const entries = (forwardedFor ?? "")
    .split(",")
    .map((part) => part.trim())
    .filter(Boolean);

  if (Number.isInteger(hops) && hops > 0) {
    // Fewer entries than trusted hops: the chain is not what we expect → do not trust it.
    return entries.length >= hops ? entries[entries.length - hops] : realIp?.trim() || null;
  }
  return entries[0] || realIp?.trim() || null;
}
