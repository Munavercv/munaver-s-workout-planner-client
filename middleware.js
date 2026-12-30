import { NextResponse } from 'next/server';

// Must match AUTH_COOKIE in server/utils/authToken.js.
const AUTH_COOKIE = 'planner_token';
const PUBLIC_PATHS = ['/login', '/register'];

/**
 * Fast redirect based on cookie presence only. The API is the real authority:
 * an expired/invalid cookie gets a 401 there and the client redirects to /login.
 */
export function middleware(req) {
  const { pathname, search } = req.nextUrl;
  const hasSession = req.cookies.has(AUTH_COOKIE);
  // The landing page. Matched exactly: every path starts with "/".
  const isLanding = pathname === '/';
  const isPublic = isLanding || PUBLIC_PATHS.some((p) => pathname === p || pathname.startsWith(`${p}/`));

  if (!hasSession && !isPublic) {
    const url = new URL('/login', req.url);
    url.searchParams.set('next', pathname + search);
    return NextResponse.redirect(url);
  }
  if (hasSession && isPublic) {
    return NextResponse.redirect(new URL('/today', req.url));
  }
  return NextResponse.next();
}

export const config = {
  // Skip the API (it does its own auth), Next internals, icons/manifest and static files.
  matcher: [
    '/((?!api|_next/static|_next/image|favicon.ico|manifest.webmanifest|icon|apple-icon|pwa-icon|.*\\..*).*)',
  ],
};
