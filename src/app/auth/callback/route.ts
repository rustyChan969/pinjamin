import { NextResponse, type NextRequest } from "next/server";
import {
  extractAutoNimFromEmail,
  isUmsStudentEmail,
  isValidEmail,
  needsStudentNimCompletion,
  normalizeEmail,
  sanitizeNextPath,
} from "@/lib/domain/validation";
import { createRouteSupabaseClient } from "@/lib/supabase/server";

function redirectWithoutCache(url: URL) {
  const response = NextResponse.redirect(url);
  response.headers.set("Cache-Control", "private, no-store");
  return response;
}

export async function GET(request: NextRequest) {
  const code = request.nextUrl.searchParams.get("code");
  const safeNext = sanitizeNextPath(request.nextUrl.searchParams.get("next"));

  if (!code || code.trim().length === 0) {
    return redirectWithoutCache(new URL("/masuk?error=auth_failed", request.url));
  }

  const { supabase, applyCookies } = createRouteSupabaseClient(request);
  const { data, error } = await supabase.auth.exchangeCodeForSession(code);

  if (error || !data.user) {
    return applyCookies(
      NextResponse.redirect(new URL("/masuk?error=auth_failed", request.url)),
    );
  }

  if (!isValidEmail(data.user.email ?? "")) {
    const { error: signOutError } = await supabase.auth.signOut();
    if (signOutError) {
      await supabase.auth.signOut({ scope: "local" });
    }
    return applyCookies(
      NextResponse.redirect(new URL("/masuk?error=invalid_domain", request.url)),
    );
  }

  const normalizedEmail = normalizeEmail(data.user.email ?? "");
  if (isUmsStudentEmail(normalizedEmail)) {
    const { data: profile, error: profileError } = await supabase
      .from("profiles")
      .select("nim")
      .eq("id", data.user.id)
      .maybeSingle();

    const needsNim = profileError
      ? needsStudentNimCompletion(
          normalizedEmail,
          extractAutoNimFromEmail(normalizedEmail),
        )
      : needsStudentNimCompletion(
          normalizedEmail,
          typeof profile?.nim === "string" ? profile.nim : null,
        );

    if (needsNim) {
      return applyCookies(
        NextResponse.redirect(
          new URL(`/masuk?next=${encodeURIComponent(safeNext)}`, request.url),
        ),
      );
    }
  }

  return applyCookies(NextResponse.redirect(new URL(safeNext, request.url)));
}
