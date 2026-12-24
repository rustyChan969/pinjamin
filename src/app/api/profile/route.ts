import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { getCurrentStudent } from "@/lib/auth/session";
import { createServerSupabaseClient } from "@/lib/supabase/server";

const updateProfileSchema = z.object({
  fullName: z
    .string({ error: "Nama lengkap wajib diisi." })
    .trim()
    .min(2, "Nama lengkap minimal 2 karakter.")
    .max(100, "Nama lengkap maksimal 100 karakter."),
});

function jsonNoStore(body: unknown, status: number): NextResponse {
  const response = NextResponse.json(body, { status });
  response.headers.set("Cache-Control", "private, no-store");
  return response;
}

export async function PATCH(request: NextRequest): Promise<NextResponse> {
  const student = await getCurrentStudent();
  if (!student) {
    return jsonNoStore(
      {
        error:
          "Silakan masuk menggunakan email kampus @student.ums.ac.id terlebih dahulu.",
        code: "UNAUTHENTICATED",
      },
      401,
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

  const parsed = updateProfileSchema.safeParse({
    fullName: (rawBody as Record<string, unknown>).fullName,
  });

  if (!parsed.success) {
    return jsonNoStore(
      {
        error:
          parsed.error.issues[0]?.message ??
          "Nama lengkap tidak valid. Gunakan 2 sampai 100 karakter.",
      },
      422,
    );
  }

  const supabase = await createServerSupabaseClient();
  const { data, error } = await supabase
    .from("profiles")
    .update({ full_name: parsed.data.fullName })
    .eq("id", student.userId)
    .select("full_name")
    .single();

  if (error) {
    const code = error.code ?? "unknown";
    console.error("[profile] update full_name failed:", code);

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
        error: "Gagal menyimpan nama lengkap saat ini. Silakan coba lagi.",
      },
      500,
    );
  }

  if (!data || typeof data.full_name !== "string") {
    console.error("[profile] update full_name returned empty row");
    return jsonNoStore(
      {
        error: "Gagal menyimpan nama lengkap saat ini. Silakan coba lagi.",
      },
      500,
    );
  }

  return jsonNoStore({ fullName: data.full_name }, 200);
}
