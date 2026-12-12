import { NextRequest, NextResponse } from "next/server";

const SESSION_COOKIE = "__session";

// Routes that require authentication
const PROTECTED_PREFIXES = [
  "/organizer",
  "/volunteer",
  "/admin",
  "/explore",
  "/tickets",
  "/checkout",
  "/search",
  "/profile",
  "/events",
  "/orders",
];

// Role-specific route mapping (matches URL path segments)
const ROLE_ROUTES: Record<string, string> = {
  "/organizer": "organizer",
  "/volunteer": "volunteer",
  "/admin": "admin",
};

export default async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const sessionCookie = request.cookies.get(SESSION_COOKIE)?.value;

  // Do NOT redirect at "/" based on cookie alone — the cookie may be expired or
  // tampered. The landing page's client-side useEffect checks auth state and
  // redirects authenticated users to /explore itself.

  const isProtected = PROTECTED_PREFIXES.some((prefix) =>
    pathname.startsWith(prefix)
  );

  if (!isProtected) {
    return NextResponse.next();
  }

  // No session → redirect to sign-in
  if (!sessionCookie) {
    const signInUrl = new URL("/sign-in", request.url);
    signInUrl.searchParams.set("callbackUrl", pathname);
    return NextResponse.redirect(signInUrl);
  }

  // Validate session via API route to avoid importing firebase-admin in Edge
  try {
    const verifyUrl = new URL("/api/auth/verify", request.url);
    const response = await fetch(verifyUrl, {
      headers: { Cookie: `${SESSION_COOKIE}=${sessionCookie}` },
    });

    if (!response.ok) {
      const signInUrl = new URL("/sign-in", request.url);
      signInUrl.searchParams.set("callbackUrl", pathname);
      return NextResponse.redirect(signInUrl);
    }

    const data = await response.json().catch(() => null);

    if (!data?.valid) {
      const signInUrl = new URL("/sign-in", request.url);
      signInUrl.searchParams.set("callbackUrl", pathname);
      return NextResponse.redirect(signInUrl);
    }

    // Check role for protected dashboard routes
    const claims = data.claims ?? {};
    for (const [prefix, role] of Object.entries(ROLE_ROUTES)) {
      if (pathname.startsWith(prefix)) {
        const hasRole =
          claims[role] === true || (claims.roles ?? []).includes(role);
        if (!hasRole) {
          return NextResponse.redirect(new URL("/explore", request.url));
        }
      }
    }
  } catch {
    // If the verify call itself fails (e.g. during cold start), pass through
    return NextResponse.next();
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    "/",
    "/organizer/:path*",
    "/volunteer/:path*",
    "/admin/:path*",
    "/explore/:path*",
    "/tickets/:path*",
    "/checkout/:path*",
    "/search/:path*",
    "/profile/:path*",
    "/events/:path*",
    "/orders/:path*",
  ],
};
