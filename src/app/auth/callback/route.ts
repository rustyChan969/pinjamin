import { NextResponse, type NextRequest } from "next/server";
import { isUmsStudentEmail, sanitizeNextPath } from "@/lib/domain/validation";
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

  if (!isUmsStudentEmail(data.user.email ?? "")) {
    const { error: signOutError } = await supabase.auth.signOut();
    if (signOutError) {
      await supabase.auth.signOut({ scope: "local" });
    }
    return applyCookies(
      NextResponse.redirect(new URL("/masuk?error=invalid_domain", request.url)),
    );
  }

  return applyCookies(NextResponse.redirect(new URL(safeNext, request.url)));
}
