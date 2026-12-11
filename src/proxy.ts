import { NextResponse, type NextRequest } from "next/server";
import { readSession } from "./server/auth";

/**
 * Route protection. Next.js 16 renamed middleware to proxy.
 * The session cookie is verified (HMAC) here; data access still re-checks
 * authorisation on the server for every request.
 */

const PROTECTED = ["/dashboard", "/sessions", "/audit", "/devices", "/console"];

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;

  const needsAuth = PROTECTED.some((p) => pathname === p || pathname.startsWith(`${p}/`));
  if (!needsAuth) return NextResponse.next();

  const session = await readSession();
  if (!session) {
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    url.search = `?next=${encodeURIComponent(pathname)}`;
    return NextResponse.redirect(url);
  }

  const response = NextResponse.next();
  response.headers.set("x-assistlink-authenticated", "1");
  return response;
}

export const config = {
  matcher: ["/dashboard/:path*", "/sessions/:path*", "/audit/:path*", "/devices/:path*", "/console/:path*"],
};
