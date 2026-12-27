import { createServerClient } from "@supabase/ssr";
import { isAuthRetryableFetchError } from "@supabase/supabase-js";
import { NextResponse, type NextRequest } from "next/server";
import { isSetUp, sessionCookie, supabaseSettings } from "@/lib/server/settings";

/** The only addresses that work without signing in. The cleanup has its own password. */
const open = new Set(["/sign-in", "/api/sign-in", "/api/cleanup", "/opengraph-image", "/robots.txt", "/manifest.webmanifest"]);

/**
 * Runs before every page and request. It renews the sign-in when it is about to run out, and turns away anyone
 * without one. The real check comes next, in each page and request, where the database has the last word.
 */
export async function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  request.headers.set("x-path", pathname + search);
  let response = NextResponse.next({ request });
  if (open.has(pathname) && !request.cookies.getAll().some(({ name }) => name.startsWith("session"))) return response;
  if (!isSetUp()) return pathname === "/sign-in" ? response : NextResponse.redirect(new URL("/sign-in", request.url));

  const { url, publishableKey } = supabaseSettings();
  const supabase = createServerClient(url, publishableKey, {
    cookieOptions: sessionCookie(request.headers.get("x-forwarded-proto")),
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll(changed, noStore) {
        changed.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        changed.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
        Object.entries(noStore).forEach(([name, value]) => response.headers.set(name, value));
      },
    },
  });
  const { data, error } = await supabase.auth.getClaims();
  if (data?.claims || open.has(pathname) || isAuthRetryableFetchError(error)) return response;

  if (pathname.startsWith("/api/")) return NextResponse.json({ problem: "Sign in to continue." }, { status: 401 });
  const signIn = new URL("/sign-in", request.url);
  if (pathname + search !== "/") signIn.searchParams.set("next", pathname + search);
  return NextResponse.redirect(signIn);
}

export const config = {
  // Everything except files that are the same for everyone: scripts, styles, icons, the logo and the photo of the sign-in page.
  matcher: ["/((?!_next/static/|_next/image|logo/|icons/|photos/|favicon.ico|icon.svg|apple-icon.png|sw.js).*)"],
};
