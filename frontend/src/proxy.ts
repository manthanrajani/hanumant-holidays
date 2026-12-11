import { NextResponse, type NextRequest } from "next/server";

/**
 * Admin pages need a session. Without a refresh-token cookie we go straight to the login page
 * instead of rendering the panel and bouncing. (The cookie is verified by FastAPI on every call.)
 */
export function proxy(req: NextRequest) {
  const { pathname, search } = req.nextUrl;
  if (pathname !== "/admin/login" && !req.cookies.has("hh_rt")) {
    const url = new URL("/admin/login", req.url);
    if (pathname !== "/admin") url.searchParams.set("next", pathname + search);
    return NextResponse.redirect(url);
  }
  const res = NextResponse.next();
  res.headers.set("x-robots-tag", "noindex, nofollow");
  return res;
}

export const config = {
  matcher: ["/admin", "/admin/:path*"],
};
