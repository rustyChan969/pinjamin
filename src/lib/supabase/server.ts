import { createServerClient, type CookieOptions } from "@supabase/ssr";
import { createClient } from "@supabase/supabase-js";
import { cookies } from "next/headers";
import type { NextRequest, NextResponse } from "next/server";
import { getServerEnv, publicEnv } from "@/lib/config/env";

function getRequiredPublicSupabaseConfig() {
  const { supabaseUrl, supabasePublishableKey } = publicEnv;

  if (!supabaseUrl || !supabasePublishableKey) {
    throw new Error(
      "Konfigurasi Supabase belum lengkap. Pastikan NEXT_PUBLIC_SUPABASE_URL dan NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY sudah diisi.",
    );
  }

  return { supabaseUrl, supabasePublishableKey };
}

export async function createServerSupabaseClient() {
  const { supabaseUrl, supabasePublishableKey } = getRequiredPublicSupabaseConfig();
  const cookieStore = await cookies();

  return createServerClient(supabaseUrl, supabasePublishableKey, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          cookiesToSet.forEach(({ name, value, options }) => {
            cookieStore.set(name, value, options);
          });
        } catch {
          // Server Components cannot mutate response cookies; src/proxy.ts refreshes sessions.
        }
      },
    },
  });
}

export function createRouteSupabaseClient(request: NextRequest) {
  const { supabaseUrl, supabasePublishableKey } = getRequiredPublicSupabaseConfig();
  const cookieState = new Map<string, string>(
    request.cookies.getAll().map(({ name, value }) => [name, value]),
  );
  const pendingCookies = new Map<
    string,
    { name: string; value: string; options: CookieOptions }
  >();
  const pendingHeaders = new Map<string, string>();

  const supabase = createServerClient(supabaseUrl, supabasePublishableKey, {
    cookies: {
      getAll() {
        return Array.from(cookieState.entries(), ([name, value]) => ({
          name,
          value,
        }));
      },
      setAll(cookiesToSet, headers) {
        cookiesToSet.forEach(({ name, value, options }) => {
          if (value === "" || options.maxAge === 0) {
            cookieState.delete(name);
          } else {
            cookieState.set(name, value);
          }
          pendingCookies.set(name, { name, value, options });
        });

        if (headers) {
          Object.entries(headers).forEach(([key, value]) => {
            pendingHeaders.set(key, value);
          });
        }
      },
    },
  });

  function applyCookies<T extends NextResponse>(response: T): T {
    pendingCookies.forEach(({ name, value, options }) => {
      response.cookies.set(name, value, options);
    });
    pendingHeaders.forEach((value, key) => {
      response.headers.set(key, value);
    });
    if (!response.headers.has("cache-control")) {
      response.headers.set("Cache-Control", "private, no-store");
    }
    return response;
  }

  return { supabase, applyCookies };
}

export function createPublicSupabaseClient() {
  const { supabaseUrl, supabasePublishableKey } = getRequiredPublicSupabaseConfig();

  return createClient(supabaseUrl, supabasePublishableKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });
}

export function createServiceRoleClient() {
  const { supabaseUrl } = publicEnv;
  const { supabaseServiceRoleKey } = getServerEnv();

  if (!supabaseUrl || !supabaseServiceRoleKey) {
    throw new Error(
      "Konfigurasi server Supabase belum lengkap. Pastikan NEXT_PUBLIC_SUPABASE_URL dan SUPABASE_SERVICE_ROLE_KEY sudah diisi.",
    );
  }

  return createClient(supabaseUrl, supabaseServiceRoleKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });
}
