import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { getSupabaseConfig } from "@/lib/supabase/config";

// Every other page needs a signed-in user. New pages are therefore protected by default.
const publicPaths = ["/sign-in", "/forgot-password", "/auth/confirm"];
// Residents, and people who were invited, open these without an account. The long key in
// the address is the access.
const keyPath =
  /^\/((report|invite)\/[0-9a-f]{64}|track\/[0-9a-f]{64}(\/photos\/[0-9a-f-]{36})?)$/;

// Refreshes the session and redirects early. It is not the security boundary:
// pages check the user again, and the database decides what each user may read.
export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  if (pathname === "/preview" || pathname.startsWith("/preview/")) {
    return process.env.NODE_ENV === "development"
      ? NextResponse.next()
      : new NextResponse("Not found", { status: 404 });
  }

  if (keyPath.test(pathname)) return NextResponse.next();

  let response = NextResponse.next({ request });
  const config = getSupabaseConfig();
  let signedIn = false;

  if (config) {
    const supabase = createServerClient(config.url, config.key, {
      cookies: {
        getAll: () => request.cookies.getAll(),
        setAll(cookiesToSet, headers) {
          for (const { name, value } of cookiesToSet) {
            request.cookies.set(name, value);
          }
          response = NextResponse.next({ request });
          for (const { name, value, options } of cookiesToSet) {
            response.cookies.set(name, value, options);
          }
          for (const [name, value] of Object.entries(headers)) {
            response.headers.set(name, value);
          }
        },
      },
    });
    const { data } = await supabase.auth.getClaims();
    signedIn = Boolean(data?.claims);
  }

  if (!signedIn && !publicPaths.includes(pathname)) {
    return redirectTo("/sign-in", request, response);
  }
  if (signedIn && pathname === "/sign-in") {
    return redirectTo("/overview", request, response);
  }
  return response;
}

// Keeps refreshed session cookies, and the headers that stop a CDN from caching them.
function redirectTo(path: string, request: NextRequest, from: NextResponse) {
  const redirect = NextResponse.redirect(new URL(path, request.url));
  for (const cookie of from.cookies.getAll()) redirect.cookies.set(cookie);
  for (const name of ["cache-control", "expires", "pragma"]) {
    const value = from.headers.get(name);
    if (value) redirect.headers.set(name, value);
  }
  return redirect;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|api/health|favicon.ico).*)"],
};
