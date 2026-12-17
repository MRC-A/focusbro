import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { NEXT_COOKIE } from "@/lib/next-path";
import { supabaseKey, supabaseUrl } from "./env";

// /api/mcp et /.well-known gèrent leur propre authentification (jeton OAuth de Claude).
const PUBLIC_PATHS = ["/login", "/auth", "/api/mcp", "/.well-known"];

/** Rafraîchit la session Supabase et renvoie vers /login si besoin. */
export async function updateSession(request: NextRequest) {
  let response = NextResponse.next({ request });

  const supabase = createServerClient(supabaseUrl, supabaseKey, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll(cookiesToSet, headers) {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
        Object.entries(headers ?? {}).forEach(([key, value]) => response.headers.set(key, value));
      },
    },
  });

  const { data } = await supabase.auth.getClaims();
  const isPublic = PUBLIC_PATHS.some((p) => request.nextUrl.pathname.startsWith(p));

  if (!data?.claims && !isPublic) {
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    url.search = "";
    const redirect = NextResponse.redirect(url);
    // On revient sur la page demandée après connexion (utile pour l'autorisation de Claude).
    if (request.nextUrl.pathname !== "/") {
      redirect.cookies.set(NEXT_COOKIE, request.nextUrl.pathname + request.nextUrl.search, {
        httpOnly: true,
        sameSite: "lax",
        secure: true,
        maxAge: 3600,
        path: "/",
      });
    }
    return redirect;
  }

  return response;
}
