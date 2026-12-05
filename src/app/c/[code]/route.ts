import { NextResponse, type NextRequest } from "next/server";
import { CREATORS_ENABLED } from "@/config/features";
import { asCreatorsClient } from "@/features/creators/db-types";
import { ATTRIBUTION_COOKIE, LINK_CODE } from "@/features/creators/shop-schema";
import { hashIp } from "@/features/inquiries/submit";
import { hasLocale, LOCALE_COOKIE, type Locale } from "@/i18n/config";
import { negotiateLocale } from "@/i18n/negotiate";
import { localizedPath } from "@/i18n/routes";
import { getServerEnv } from "@/lib/server-env";
import { createPublicClient } from "@/lib/supabase/public";

/**
 * MSLAB Creators tracking link: mslab.ma/c/<code> (docs/CREATOR_SHOP_PROPOSAL.md §3.2).
 * Records the click (hashed IP only) through record_creator_link_click, stores the random click
 * id in an httpOnly first-party cookie for the attribution window (last link wins), then sends
 * the visitor to the creator's page, product or design page in their language. The cookie names no creator:
 * the server looks the click up again at checkout.
 */
export async function GET(request: NextRequest, { params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const cookieLocale = request.cookies.get(LOCALE_COOKIE)?.value;
  const locale: Locale = hasLocale(cookieLocale) ? cookieLocale : negotiateLocale(request.headers.get("accept-language"));
  const fallback = new URL(localizedPath(locale, { route: "creators" }), request.url);

  if (!CREATORS_ENABLED || !LINK_CODE.test(code.toLowerCase())) {
    return new NextResponse(null, { status: 404 });
  }

  const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || request.headers.get("x-real-ip")?.trim() || null;
  const db = asCreatorsClient(createPublicClient());
  const { data, error } = await db.rpc("record_creator_link_click", {
    p_code: code.toLowerCase(),
    p_ip_hash: hashIp(ip),
    submission_key: getServerEnv().FORM_SUBMISSION_KEY,
  });
  if (error) console.error("[creators-shop] record_creator_link_click failed", error.code);

  const result = !error && data && typeof data === "object" && !Array.isArray(data) ? (data as Record<string, unknown>) : null;
  const creator = typeof result?.creatorSlug === "string" ? result.creatorSlug : null;
  if (!creator) {
    const response = NextResponse.redirect(fallback, 307);
    response.headers.set("Cache-Control", "no-store");
    return response;
  }

  const product = typeof result?.productSlug === "string" ? result.productSlug : null;
  const design = typeof result?.designSlug === "string" ? result.designSlug : null;
  const target = product
    ? localizedPath(locale, { route: "creator-product", creator, product })
    : design
      ? localizedPath(locale, { route: "creator-design", creator, design })
      : localizedPath(locale, { route: "creator", slug: creator });
  const response = NextResponse.redirect(new URL(target, request.url), 307);
  response.headers.set("Cache-Control", "no-store");

  const clickId = typeof result?.clickId === "string" ? result.clickId : null;
  const days = typeof result?.days === "number" && result.days > 0 ? Math.min(result.days, 365) : 30;
  if (clickId) {
    response.cookies.set(ATTRIBUTION_COOKIE, clickId, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production" && request.nextUrl.protocol === "https:",
      path: "/",
      maxAge: days * 24 * 60 * 60,
    });
  }
  return response;
}
