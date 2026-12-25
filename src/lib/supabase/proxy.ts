import { createServerClient, type CookieOptions } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { publicEnv } from "@/lib/config/env";

export async function updateSession(request: NextRequest) {
  const { supabaseUrl, supabasePublishableKey } = publicEnv;

  if (
    !supabaseUrl ||
    !supabasePublishableKey ||
    request.headers.get("next-router-prefetch") === "1"
  ) {
    return NextResponse.next({ request });
  }

  let supabaseResponse = NextResponse.next({ request });
  const pendingCookies = new Map<
    string,
    { name: string; value: string; options: CookieOptions }
  >();
  const pendingHeaders = new Map<string, string>();

  const supabase = createServerClient(supabaseUrl, supabasePublishableKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet, headers) {
        cookiesToSet.forEach(({ name, value, options }) => {
          if (value === "" || options?.maxAge === 0) {
            request.cookies.delete(name);
          } else {
            request.cookies.set(name, value);
          }
          pendingCookies.set(name, { name, value, options });
        });

        if (headers) {
          Object.entries(headers).forEach(([key, value]) => {
            pendingHeaders.set(key, value);
          });
        }

        supabaseResponse = NextResponse.next({ request });
        pendingCookies.forEach(({ name, value, options }) => {
          supabaseResponse.cookies.set(name, value, options);
        });
        pendingHeaders.forEach((value, key) => {
          supabaseResponse.headers.set(key, value);
        });
      },
    },
  });

  // Verifies ES256 JWT locally via cached JWKS (0 ms) and refreshes near-expiry tokens.
  await supabase.auth.getClaims();

  return supabaseResponse;
}
