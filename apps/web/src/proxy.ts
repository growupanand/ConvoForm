import { getSessionCookie } from "better-auth/cookies";
import { type NextRequest, NextResponse } from "next/server";

const isAppRoute = (pathname: string) =>
  ["/dashboard", "/forms", "/channels", "/settings", "/organizations"].some(
    (route) => pathname === route || pathname.startsWith(`${route}/`),
  );

const isProtectedRoute = (pathname: string) => isAppRoute(pathname);

// Marketing pages never need an auth check. Keeping the middleware off their
// critical path matters for visitors arriving from Instagram or WhatsApp.
const isMarketingRoute = (pathname: string) =>
  [
    "/",
    "/features",
    "/pricing",
    "/open-source",
    "/use-cases",
    "/articles",
    "/compare",
    "/changelog",
    "/privacy",
    "/terms",
  ].some((route) => pathname === route || pathname.startsWith(`${route}/`)) ||
  pathname === "/llms.txt";

export default function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;

  if (isMarketingRoute(pathname) || !isProtectedRoute(pathname)) {
    return NextResponse.next();
  }

  // Optimistic check only. Pages and tRPC procedures validate the session.
  const sessionCookie = getSessionCookie(request);
  if (!sessionCookie) {
    const signInUrl = new URL("/auth/sign-in", request.url);
    signInUrl.searchParams.set(
      "redirect_url",
      `${pathname}${request.nextUrl.search}`,
    );
    return NextResponse.redirect(signInUrl);
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    // Skip Next.js internals and all static files, unless found in search params
    "/((?!_next|[^?]*\\.(?:html?|css|js(?!on)|jpe?g|webp|png|gif|svg|ttf|woff2?|ico|csv|docx?|xlsx?|zip|webmanifest)).*)",
    // Always run for API routes
    "/(api|trpc)(.*)",
  ],
};
