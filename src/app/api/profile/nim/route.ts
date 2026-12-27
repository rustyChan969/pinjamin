import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { getCurrentStudent } from "@/lib/auth/session";
import {
  isUmsStudentEmail,
  needsStudentNimCompletion,
  umsNimSchema,
} from "@/lib/domain/validation";
import { createServerSupabaseClient } from "@/lib/supabase/server";

const updateNimSchema = z.object({
  nim: umsNimSchema,
});

function jsonNoStore(body: unknown, status: number): NextResponse {
  const response = NextResponse.json(body, { status });
  response.headers.set("Cache-Control", "private, no-store");
  return response;
}

export async function POST(request: NextRequest): Promise<NextResponse> {
  const student = await getCurrentStudent();
  if (!student) {
    return jsonNoStore(
      {
        error: "Silakan masuk terlebih dahulu.",
        code: "UNAUTHENTICATED",
      },
      401,
    );
  }

  if (!isUmsStudentEmail(student.email)) {
    return jsonNoStore(
      {
        error: "Pengisian NIM hanya berlaku untuk akun email @student.ums.ac.id.",
        code: "NOT_UMS_STUDENT",
      },
      403,
    );
  }

  if (!needsStudentNimCompletion(student.email, student.profile.nim)) {
    return jsonNoStore(
      {
        error: "NIM akun kamu sudah tercatat dan tidak perlu diisi ulang.",
        code: "NIM_ALREADY_SET",
      },
      409,
    );
  }

  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return jsonNoStore({ error: "Format permintaan tidak valid." }, 422);
  }

  if (
    typeof rawBody !== "object" ||
    rawBody === null ||
    Array.isArray(rawBody)
  ) {
    return jsonNoStore({ error: "Format permintaan tidak valid." }, 422);
  }

  const parsed = updateNimSchema.safeParse({
    nim: (rawBody as Record<string, unknown>).nim,
  });

  if (!parsed.success) {
    return jsonNoStore(
      {
        error:
          parsed.error.issues[0]?.message ??
          "Format NIM harus 1 huruf diikuti 9 angka, contoh L200260001.",
      },
      422,
    );
  }

  const supabase = await createServerSupabaseClient();
  const { data, error } = await supabase
    .from("profiles")
    .update({ nim: parsed.data.nim })
    .eq("id", student.userId)
    .select("nim")
    .single();

  if (error) {
    const code = error.code ?? "unknown";
    console.error("[profile/nim] update nim failed:", code);

    if (error.code === "23505") {
      return jsonNoStore(
        {
          error:
            "NIM ini sudah terdaftar pada akun lain. Periksa kembali NIM kamu atau hubungi pengelola.",
          code: "NIM_ALREADY_TAKEN",
        },
        409,
      );
    }

    if (error.code === "42501") {
      if (
        typeof error.message === "string" &&
        error.message.includes("IMMUTABLE_PROFILE_FIELD")
      ) {
        return jsonNoStore(
          {
            error: "NIM tidak dapat diubah karena sudah tercatat di profil.",
            code: "NIM_ALREADY_SET",
          },
          409,
        );
      }
      return jsonNoStore(
        {
          error:
            "Layanan pengisian NIM belum aktif di basis data. Terapkan migrasi terbaru terlebih dahulu.",
        },
        503,
      );
    }

    if (error.code === "PGRST205" || error.code === "42P01") {
      return jsonNoStore(
        {
          error:
            "Tabel profil belum tersedia di basis data. Terapkan migrasi Supabase terlebih dahulu.",
        },
        503,
      );
    }

    return jsonNoStore(
      {
        error: "Gagal menyimpan NIM saat ini. Silakan coba lagi.",
      },
      500,
    );
  }

  if (!data || typeof data.nim !== "string" || data.nim.trim().length === 0) {
    console.error("[profile/nim] update nim returned empty row");
    return jsonNoStore(
      {
        error: "Gagal menyimpan NIM saat ini. Silakan coba lagi.",
      },
      500,
    );
  }

  return jsonNoStore({ nim: data.nim.trim().toUpperCase() }, 200);
}
