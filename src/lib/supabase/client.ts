import { createBrowserClient } from "@supabase/ssr";
import { publicEnv } from "@/lib/config/env";

export function createBrowserSupabaseClient() {
  const { supabaseUrl, supabasePublishableKey } = publicEnv;

  if (!supabaseUrl || !supabasePublishableKey) {
    throw new Error(
      "Konfigurasi Supabase belum lengkap. Pastikan NEXT_PUBLIC_SUPABASE_URL dan NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY sudah diisi.",
    );
  }

  return createBrowserClient(supabaseUrl, supabasePublishableKey);
}
