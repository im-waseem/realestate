import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";
import { refreshSupabaseSession } from "@/lib/supabase/middleware";
import { DEMO_MODE, DEMO_SESSION_COOKIE } from "@/lib/demo/config";

import { PUBLIC_TRUST_PATHS } from "@/lib/site-config";

export async function proxy(request: NextRequest) {
  const pathname = request.nextUrl.pathname;
  if (DEMO_MODE) {
    const isDashboard = pathname === "/dashboard" || pathname.startsWith("/dashboard/");
    if (isDashboard) {
      if (!request.cookies.get(DEMO_SESSION_COOKIE)?.value) {
        const loginUrl = request.nextUrl.clone();
        loginUrl.pathname = "/login";
        loginUrl.search = "";
        loginUrl.searchParams.set("next", `${pathname}${request.nextUrl.search}`);
        return NextResponse.redirect(loginUrl);
      }
      if (pathname !== "/dashboard") return NextResponse.redirect(new URL("/dashboard", request.url));
      return NextResponse.next();
    }
    if (
      pathname === "/"
      || pathname === "/login"
      || pathname === "/register"
      || pathname === "/properties"
      || pathname.startsWith("/properties/")
      || pathname === "/features"
      || pathname.startsWith("/features/")
      || pathname === "/guide"
      || pathname.startsWith("/guide/")
      || pathname === "/opengraph-image"
      || pathname === "/sitemap.xml"
      || pathname === "/robots.txt"
      || (PUBLIC_TRUST_PATHS as readonly string[]).includes(pathname)
      || pathname === "/demo"
    ) {
      if (pathname === "/demo") return NextResponse.redirect(new URL("/dashboard", request.url));
      return NextResponse.next();
    }
    if (pathname.startsWith("/api/")) return NextResponse.json({ error: "API routes are disabled in demo mode." }, { status: 404 });
    return NextResponse.redirect(new URL("/", request.url));
  }
  if (!DEMO_MODE && pathname === "/api/webhooks/whatsapp") {
    return NextResponse.next();
  }
  return refreshSupabaseSession(request);
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)"],
};
