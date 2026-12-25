import { cache } from "react";
import { isValidEmail, normalizeEmail } from "@/lib/domain/validation";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import type { Profile } from "@/types/database";

export interface StudentSession {
  userId: string;
  email: string;
  profile: Profile;
}

export interface VerifiedAuthClaims {
  userId: string;
  email: string;
}

/**
 * Verifies the user's JWT claims locally using Supabase's asymmetric JWKS (ES256).
 * Safe and fast (0 ms network round-trip after JWKS cache) for SSR page reads.
 * Deduplicated per server request via React.cache().
 */
export const getVerifiedClaims = cache(
  async (): Promise<VerifiedAuthClaims | null> => {
    const supabase = await createServerSupabaseClient();
    const { data, error } = await supabase.auth.getClaims();

    const claims = data?.claims;
    const sub = typeof claims?.sub === "string" ? claims.sub : null;
    const email = typeof claims?.email === "string" ? claims.email : null;

    if (error || !sub || !email || !isValidEmail(email)) {
      return null;
    }

    return {
      userId: sub,
      email: normalizeEmail(email),
    };
  },
);

/**
 * Fast SSR read-only student session resolver: verifies JWT locally via getClaims()
 * and fetches the matching profile row. Deduplicated per server request via React.cache().
 */
export const getCurrentStudentRead = cache(
  async (): Promise<StudentSession | null> => {
    const claims = await getVerifiedClaims();
    if (!claims) {
      return null;
    }

    const supabase = await createServerSupabaseClient();
    const { data: profile, error: profileError } = await supabase
      .from("profiles")
      .select("id, email, nim, full_name, role, created_at")
      .eq("id", claims.userId)
      .maybeSingle();

    if (profileError || !profile || !isValidEmail(profile.email)) {
      return null;
    }

    return {
      userId: claims.userId,
      email: claims.email,
      profile: profile as Profile,
    };
  },
);

/**
 * Strict student session resolver backed by supabase.auth.getUser() against the Auth server.
 * Use this for state-changing mutation API routes (borrow, return, cancel, donate, profile update).
 */
export async function getCurrentStudent(): Promise<StudentSession | null> {
  const supabase = await createServerSupabaseClient();
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();

  if (error || !user?.email || !isValidEmail(user.email)) {
    return null;
  }

  const normalizedEmail = normalizeEmail(user.email);

  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("id, email, nim, full_name, role, created_at")
    .eq("id", user.id)
    .maybeSingle();

  if (profileError || !profile || !isValidEmail(profile.email)) {
    return null;
  }

  return {
    userId: user.id,
    email: normalizedEmail,
    profile: profile as Profile,
  };
}
