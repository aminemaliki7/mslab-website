import type { NextConfig } from "next";

// Only the project's own Storage host may serve optimized images.
const supabaseHost = process.env.NEXT_PUBLIC_SUPABASE_URL
  ? new URL(process.env.NEXT_PUBLIC_SUPABASE_URL).hostname
  : undefined;

const isDev = process.env.NODE_ENV === "development";
const isProduction = process.env.VERCEL_ENV === "production";
const supabaseOrigin = supabaseHost ? `https://${supabaseHost}` : "";
const gtmScriptOrigin = isProduction ? " https://www.googletagmanager.com" : "";
// Google's documented CSP hosts for GA4 via the Google tag (collection can use any regional host).
const analyticsOrigins = isProduction
  ? " https://*.googletagmanager.com https://*.google-analytics.com https://*.analytics.google.com https://stats.g.doubleclick.net"
  : "";

/**
 * Content-Security-Policy "without nonces" (bundled Next docs, content-security-policy.md):
 * nonces would force dynamic rendering of every page and lose the Cache Components static
 * shells, so inline scripts/styles are allowed but every other source is locked to this origin.
 * The browser talks to Supabase only to upload print-on-demand files to Storage (ADR-021);
 * all data access stays server-side.
 */
const cspDirectives = (scriptExtra = "") => [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ""}${scriptExtra}${gtmScriptOrigin}`,
  "style-src 'self' 'unsafe-inline'",
  `img-src 'self' data: blob: ${supabaseOrigin}${analyticsOrigins}`.trim(),
  "font-src 'self'",
  // Supabase: visitors' files for print-on-demand requests upload straight to Storage.
  `connect-src 'self' ${supabaseOrigin}${isDev ? " ws: wss:" : ""}${analyticsOrigins}`,
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
  ...(isDev ? [] : ["upgrade-insecure-requests"]),
];
const csp = cspDirectives().join("; ");

/**
 * Back office only: the sale scanner (ADR-030) uses the phone camera and, on browsers without a
 * native barcode reader (iPhone), a WebAssembly decoder served from /vendor/zxing. So /admin may
 * use the camera of its own origin and compile WebAssembly ('wasm-unsafe-eval' allows
 * WebAssembly only, not JavaScript eval). The public site keeps camera=() and no WebAssembly.
 */
const adminCsp = cspDirectives(" 'wasm-unsafe-eval'").join("; ");

const securityHeaders = [
  { key: "Content-Security-Policy", value: csp },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=(), usb=()" },
  { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
  ...(isProduction ? [{ key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" }] : []),
];

const nextConfig: NextConfig = {
  cacheComponents: true,
  poweredByHeader: false,
  async headers() {
    return [
      { source: "/:path*", headers: securityHeaders },
      // Declared after the rule above on purpose: for the same key, the last matching rule wins.
      {
        source: "/admin/:path*",
        headers: [
          { key: "Content-Security-Policy", value: adminCsp },
          { key: "Permissions-Policy", value: "camera=(self), microphone=(), geolocation=(), payment=(), usb=()" },
        ],
      },
      // Preview deployments must never be indexed (robots.ts covers crawlers that read robots.txt).
      ...(isProduction ? [] : [{ source: "/:path*", headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow" }] }]),
    ];
  },
  // Admin reorganisation (ADR-029): every former back-office URL keeps working (bookmarks,
  // notification e-mails such as /admin/quotations?ref=…). Query strings are passed through.
  async redirects() {
    const moved: Array<[string, string]> = [
      ["/admin/business/sales", "/admin/sales/orders"],
      ["/admin/business/customers", "/admin/sales/customers"],
      ["/admin/business/products", "/admin/inventory"],
      ["/admin/business/stock", "/admin/inventory/movements"],
      ["/admin/business/expenses", "/admin/finance/expenses"],
      ["/admin/business/analytics", "/admin/finance/analytics"],
      ["/admin/business/reports", "/admin/finance/reports"],
      ["/admin/business/journal", "/admin/operations"],
      ["/admin/business/tasks", "/admin/operations/tasks"],
      ["/admin/business/closing", "/admin/operations/closing"],
      ["/admin/business/team", "/admin/team"],
      ["/admin/business/settings", "/admin/settings/business"],
      ["/admin/business/export", "/admin/export"],
      ["/admin/quotations", "/admin/sales/requests"],
      ["/admin/inquiries", "/admin/sales/messages"],
      ["/admin/products", "/admin/catalog/products"],
      ["/admin/categories", "/admin/catalog/categories"],
      ["/admin/services", "/admin/catalog/services"],
      ["/admin/print-on-demand", "/admin/catalog/studio"],
    ];
    return [
      // The public catalogue index was removed (owner, 2026-12-06): products show only in the home
      // hero. Its address opens the home (308 before any rendering); categories and products stay.
      { source: "/fr/catalogue", destination: "/fr", permanent: true },
      { source: "/ar/catalogue", destination: "/ar", permanent: true },
      { source: "/en/catalog", destination: "/en", permanent: true },
      { source: "/admin/business", destination: "/admin", permanent: true },
      // One way to receive a delivery: the Recevoir scan screen (detailed purchase form removed).
      { source: "/admin/inventory/purchases/new", destination: "/admin/inventory/receive", permanent: true },
      // The daily journal page was removed (2026-12-03): its address opens the day closing.
      { source: "/admin/operations", destination: "/admin/operations/closing", permanent: true },
      // Internal stock items now live under /admin/inventory/items/… (the list is /admin/inventory).
      { source: "/admin/business/products/:path+", destination: "/admin/inventory/items/:path+", permanent: true },
      ...moved.flatMap(([from, to]) => [
        { source: from, destination: to, permanent: true },
        { source: `${from}/:path+`, destination: `${to}/:path+`, permanent: true },
      ]),
    ];
  },
  images: {
    // 90: MSLAB Creators photos (CREATOR_PHOTO_QUALITY), enlarged from small originals.
    qualities: [75, 90],
    remotePatterns: supabaseHost
      ? [{ protocol: "https", hostname: supabaseHost, pathname: "/storage/v1/object/public/catalog/**" }]
      : [],
  },
  partialPrefetching: true,
  experimental: {
    // 404 page for unmatched URLs across multiple root layouts ([lang] and, later, admin).
    globalNotFound: true,
    // Creator design files (15 MB, bucket creator-files) and admin photo uploads (5 MB each,
    // up to three per creator product) + multipart overhead.
    serverActions: { bodySizeLimit: "16mb" },
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
