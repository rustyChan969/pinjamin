import { NextResponse, type NextRequest } from "next/server";
import {
  extractAutoNimFromEmail,
  isUmsStudentEmail,
  isValidEmail,
  needsStudentNimCompletion,
  normalizeEmail,
  otpRequestSchema,
  otpVerifySchema,
} from "@/lib/domain/validation";
import { createRouteSupabaseClient } from "@/lib/supabase/server";

function jsonNoStore(body: unknown, status: number) {
  const response = NextResponse.json(body, { status });
  response.headers.set("Cache-Control", "private, no-store");
  return response;
}

function isRateLimitError(error: { status?: number; code?: string }): boolean {
  return error.status === 429 || error.code === "over_email_send_rate_limit";
}

export async function POST(request: NextRequest) {
  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return jsonNoStore({ error: "Format permintaan tidak valid." }, 400);
  }

  if (typeof rawBody !== "object" || rawBody === null || Array.isArray(rawBody)) {
    return jsonNoStore({ error: "Format permintaan tidak valid." }, 400);
  }

  const payload = rawBody as Record<string, unknown>;
  const action = payload.action;

  if (action === "send") {
    const parsed = otpRequestSchema.safeParse({ email: payload.email });
    if (!parsed.success) {
      return jsonNoStore(
        {
          error:
            parsed.error.issues[0]?.message ??
            "Masukkan alamat email yang valid.",
        },
        400,
      );
    }

    const { supabase, applyCookies } = createRouteSupabaseClient(request);
    const { error } = await supabase.auth.signInWithOtp({
      email: parsed.data.email,
      options: { shouldCreateUser: true },
    });

    if (error) {
      if (isRateLimitError(error)) {
        return applyCookies(
          NextResponse.json(
            {
              error:
                "Terlalu banyak permintaan kode OTP. Tunggu sebentar lalu coba lagi.",
            },
            { status: 429 },
          ),
        );
      }

      const errorTag = error.code ?? error.status ?? "unknown";
      console.error("[auth/otp] signInWithOtp failed:", errorTag);

      return applyCookies(
        NextResponse.json(
          {
            error:
              "Kode OTP belum dapat dikirim saat ini. Silakan coba lagi beberapa saat lagi.",
          },
          { status: 500 },
        ),
      );
    }

    return applyCookies(
      NextResponse.json(
        {
          ok: true,
          email: parsed.data.email,
          message: "Kode OTP 6 digit telah dikirim ke email kamu.",
        },
        { status: 200 },
      ),
    );
  }

  if (action === "verify") {
    const parsed = otpVerifySchema.safeParse({
      email: payload.email,
      token: payload.token,
    });
    if (!parsed.success) {
      return jsonNoStore(
        {
          error:
            parsed.error.issues[0]?.message ?? "Email atau kode OTP tidak valid.",
        },
        400,
      );
    }

    const { supabase, applyCookies } = createRouteSupabaseClient(request);
    const { data, error } = await supabase.auth.verifyOtp({
      email: parsed.data.email,
      token: parsed.data.token,
      type: "email",
    });

    if (error || !data.user) {
      return applyCookies(
        NextResponse.json(
          {
            error:
              "Kode OTP salah atau sudah kedaluwarsa. Silakan periksa kembali atau kirim ulang kode.",
          },
          { status: 401 },
        ),
      );
    }

    if (!isValidEmail(data.user.email ?? "")) {
      const { error: signOutError } = await supabase.auth.signOut();
      if (signOutError) {
        await supabase.auth.signOut({ scope: "local" });
      }
      return applyCookies(
        NextResponse.json(
          {
            error: "Akun harus memiliki alamat email yang valid untuk masuk.",
          },
          { status: 403 },
        ),
      );
    }

    const normalizedEmail = normalizeEmail(data.user.email ?? parsed.data.email);
    let needsNim = false;

    if (isUmsStudentEmail(normalizedEmail)) {
      const { data: profile, error: profileError } = await supabase
        .from("profiles")
        .select("nim")
        .eq("id", data.user.id)
        .maybeSingle();

      needsNim = profileError
        ? needsStudentNimCompletion(
            normalizedEmail,
            extractAutoNimFromEmail(normalizedEmail),
          )
        : needsStudentNimCompletion(
            normalizedEmail,
            typeof profile?.nim === "string" ? profile.nim : null,
          );
    }

    return applyCookies(
      NextResponse.json(
        {
          ok: true,
          email: normalizedEmail,
          userId: data.user.id,
          needsNim,
        },
        { status: 200 },
      ),
    );
  }

  return jsonNoStore(
    { error: "Aksi OTP tidak dikenali. Gunakan send atau verify." },
    400,
  );
}
