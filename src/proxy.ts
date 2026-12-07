import { NextResponse, type NextRequest } from "next/server";
import { SESSION_COOKIE } from "@/lib/types";

// A quick check before rendering: no session cookie means no access, so send
// the visitor to the login page (which sends them on to first-user setup when
// there are no users). Pages still verify the session itself against the
// database; this only saves rendering a page that would redirect anyway.

const PUBLIC_PATHS = new Set(["/login", "/setup"]);

export function proxy(request: NextRequest) {
  if (!PUBLIC_PATHS.has(request.nextUrl.pathname) && !request.cookies.has(SESSION_COOKIE)) {
    return NextResponse.redirect(new URL("/login", request.url));
  }
  return NextResponse.next();
}

export const config = {
  // Not API routes (they check the session themselves), static files, images,
  // or the PWA files: browsers fetch the manifest without cookies, and the
  // service worker, offline page and icons must load when logged out too.
  matcher: [
    "/((?!api|_next/static|_next/image|favicon.ico|icon|apple-icon|manifest.webmanifest|sw.js|offline.html).*)",
  ],
};
