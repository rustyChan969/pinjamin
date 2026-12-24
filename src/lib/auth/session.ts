import { isUmsStudentEmail, normalizeEmail } from "@/lib/domain/validation";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import type { Profile } from "@/types/database";

export interface StudentSession {
  userId: string;
  email: string;
  profile: Profile;
}

export async function getCurrentStudent(): Promise<StudentSession | null> {
  const supabase = await createServerSupabaseClient();
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();

  if (error || !user?.email || !isUmsStudentEmail(user.email)) {
    return null;
  }

  const normalizedEmail = normalizeEmail(user.email);

  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("id, email, nim, full_name, role, created_at")
    .eq("id", user.id)
    .maybeSingle();

  if (profileError || !profile || !isUmsStudentEmail(profile.email)) {
    return null;
  }

  return {
    userId: user.id,
    email: normalizedEmail,
    profile: profile as Profile,
  };
}
