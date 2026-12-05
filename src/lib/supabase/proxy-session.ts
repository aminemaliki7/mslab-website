import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import type { Database } from "./database.types";
import { SESSION_COOKIE_FLAGS } from "./session-cookie";

/**
 * Refresh the Supabase auth cookies for /admin requests (called from proxy.ts).
 * This is NOT an authorization check: pages and server actions call requireAdmin().
 */
export async function refreshAdminSession(request: NextRequest): Promise<NextResponse> {
  let response = NextResponse.next({ request });
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) return response;

  const supabase = createServerClient<Database>(url, key, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        for (const { name, value } of cookiesToSet) request.cookies.set(name, value);
        response = NextResponse.next({ request });
        for (const { name, value, options } of cookiesToSet) response.cookies.set(name, value, { ...options, ...SESSION_COOKIE_FLAGS });
      },
    },
  });

  // Validates the JWT with Supabase Auth and rotates it if needed.
  await supabase.auth.getUser();
  response.headers.set("X-Robots-Tag", "noindex, nofollow");
  return response;
}

/**
 * Same refresh for the creator workspace pages (MSLAB Creators). `build` creates the response the
 * proxy would have returned (a rewrite to the internal route, or next()); it is rebuilt when
 * Supabase rotates the cookies so the page sees the fresh session. Not an authorization check:
 * pages and actions call getCreatorAccess() / the RPCs check auth.uid().
 */
export async function refreshCreatorSession(
  request: NextRequest,
  build: (init: { request: NextRequest }) => NextResponse,
): Promise<NextResponse> {
  let response = build({ request });
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) return response;

  const supabase = createServerClient<Database>(url, key, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        for (const { name, value } of cookiesToSet) request.cookies.set(name, value);
        response = build({ request });
        for (const { name, value, options } of cookiesToSet) response.cookies.set(name, value, { ...options, ...SESSION_COOKIE_FLAGS });
      },
    },
  });

  await supabase.auth.getUser();
  response.headers.set("X-Robots-Tag", "noindex, nofollow");
  return response;
}
