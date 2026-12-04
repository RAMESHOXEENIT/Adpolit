import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

import { env } from "@/lib/config/env";
import { isSuperadmin } from "@/lib/auth/roles";

const PUBLIC_PATHS = ["/login", "/register", "/forgot-password", "/reset-password", "/auth"];

/**
 * Module 03 — Authentication
 * Refreshes Supabase sessions on every request and protects app routes.
 * Unauthenticated users are redirected to /login — except for public paths
 * (marketing landing page "/", auth screens, and the callback route).
 */
export async function updateSession(request: NextRequest): Promise<NextResponse> {
  let response = NextResponse.next({ request });

  const supabase = createServerClient(env.supabase.url, env.supabase.anonKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet: Array<{ name: string; value: string; options?: unknown }>) {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) =>
          response.cookies.set(name, value, options as never)
        );
      },
    },
  });

  const {
    data: { user },
  } = await supabase.auth.getUser();

  const { pathname } = request.nextUrl;
  const isPublic = pathname === "/" || PUBLIC_PATHS.some((p) => pathname.startsWith(p));

  if (!user && !isPublic) {
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    url.searchParams.set("next", pathname);
    return NextResponse.redirect(url);
  }

  if (user && pathname === "/dashboard" && isSuperadmin(user)) {
    const url = request.nextUrl.clone();
    url.pathname = "/admin";
    return NextResponse.redirect(url);
  }

  if (user && (pathname === "/login" || pathname === "/register")) {
    const url = request.nextUrl.clone();
    const requestedPlan = url.searchParams.get("plan");
    const superadmin = isSuperadmin(user);
    url.pathname = superadmin
      ? "/admin"
      : requestedPlan === "pro" || requestedPlan === "agency"
        ? "/onboarding"
        : "/dashboard";
    url.search = "";
    if (!superadmin && (requestedPlan === "pro" || requestedPlan === "agency")) {
      url.searchParams.set("plan", requestedPlan);
    }
    return NextResponse.redirect(url);
  }

  return response;
}
