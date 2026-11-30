import { NextRequest, NextResponse } from "next/server";
import { getSessionCookie } from "better-auth/cookies";

const PUBLIC = [
  /^\/$/,
  /^\/pricing/,
  /^\/guarantee/,
  /^\/done-for-you/,
  /^\/login/,
  /^\/signup/,
  /^\/forgot-password/,
  /^\/reset-password/,
  /^\/check-email/,
  /^\/pay\//,
  /^\/estimate\//,
  /^\/change\//,
  /^\/portal\//,
  /^\/legal\//,
  /^\/contact/,
  /^\/invite\//,
  /^\/dev\//,
];

export function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const headers = new Headers(request.headers);
  headers.set("x-pathname", pathname);
  const isPublic = PUBLIC.some((pattern) => pattern.test(pathname));
  if (!isPublic && !getSessionCookie(request)) {
    const url = new URL("/login", request.url);
    url.searchParams.set("next", pathname);
    return NextResponse.redirect(url);
  }
  return NextResponse.next({ request: { headers } });
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|icons/|brand/|api/).*)"],
};
