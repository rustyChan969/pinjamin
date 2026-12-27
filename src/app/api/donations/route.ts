import { NextResponse, type NextRequest } from "next/server";
import { getCurrentStudent } from "@/lib/auth/session";
import { invalidateCatalogCache } from "@/lib/catalog/cache";
import { publicEnv } from "@/lib/config/env";
import {
  donateItemSchema,
  isOwnedStoragePhotoUrl,
  needsStudentNimCompletion,
} from "@/lib/domain/validation";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import type { Item } from "@/types/database";

const MAX_PHOTO_URL_LENGTH = 2048;
const MAX_LOCATION_LABEL_LENGTH = 80;

function jsonNoStore(body: unknown, status: number): NextResponse {
  const response = NextResponse.json(body, { status });
  response.headers.set("Cache-Control", "private, no-store");
  return response;
}

function normalizeOptionalString(value: unknown): unknown {
  if (typeof value !== "string") {
    return value;
  }
  const trimmed = value.trim();
  return trimmed.length === 0 ? undefined : trimmed;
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

  if (needsStudentNimCompletion(student.email, student.profile.nim)) {
    return jsonNoStore(
      {
        error: "Lengkapi NIM mahasiswa kamu terlebih dahulu sebelum mendonasikan barang.",
        code: "NIM_REQUIRED",
      },
      403,
    );
  }

  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return jsonNoStore(
      { error: "Format permintaan donasi tidak valid." },
      422,
    );
  }

  if (
    typeof rawBody !== "object" ||
    rawBody === null ||
    Array.isArray(rawBody)
  ) {
    return jsonNoStore(
      { error: "Format permintaan donasi tidak valid." },
      422,
    );
  }

  const payload = rawBody as Record<string, unknown>;
  const parsed = donateItemSchema.safeParse({
    photoUrl: payload.photoUrl,
    name: payload.name,
    category: payload.category,
    quantity: payload.quantity,
    condition: payload.condition,
    description: normalizeOptionalString(payload.description),
    fullName: normalizeOptionalString(payload.fullName),
  });

  if (!parsed.success) {
    return jsonNoStore(
      {
        error:
          parsed.error.issues[0]?.message ??
          "Data donasi tidak valid. Periksa kembali isian kamu.",
      },
      422,
    );
  }

  if (parsed.data.photoUrl.length > MAX_PHOTO_URL_LENGTH) {
    return jsonNoStore(
      { error: "URL foto barang terlalu panjang (maksimal 2048 karakter)." },
      422,
    );
  }

  if (
    publicEnv.supabaseUrl &&
    !isOwnedStoragePhotoUrl(
      parsed.data.photoUrl,
      publicEnv.supabaseUrl,
      student.userId,
    )
  ) {
    return jsonNoStore(
      { error: "URL foto harus berasal dari penyimpanan resmi aplikasi." },
      422,
    );
  }

  const rackLocation = publicEnv.rackLocation?.trim() ?? "";
  if (
    rackLocation.length === 0 ||
    rackLocation.length > MAX_LOCATION_LABEL_LENGTH
  ) {
    return jsonNoStore(
      {
        error:
          "Lokasi rak donasi belum dikonfigurasi dengan benar (NEXT_PUBLIC_RACK_LOCATION). Hubungi pengelola pinjam.in sebelum mengirim donasi.",
        code: "RACK_NOT_CONFIGURED",
      },
      503,
    );
  }

  const existingFullName = student.profile.full_name.trim();
  if (existingFullName.length === 0 && !parsed.data.fullName) {
    return jsonNoStore(
      {
        error:
          "Nama lengkap wajib diisi (2 sampai 120 karakter) sebelum mengirim donasi.",
      },
      422,
    );
  }

  const supabase = await createServerSupabaseClient();

  if (existingFullName.length === 0 && parsed.data.fullName) {
    const { error: profileError } = await supabase
      .from("profiles")
      .update({ full_name: parsed.data.fullName })
      .eq("id", student.userId);

    if (profileError) {
      console.error(
        "[donations] Failed to update donor profile full_name:",
        profileError.code ?? "unknown",
      );
      return jsonNoStore(
        {
          error:
            "Gagal menyimpan nama lengkap profil kamu. Silakan coba lagi beberapa saat lagi.",
        },
        500,
      );
    }
  }

  const { data: createdItem, error: insertError } = await supabase
    .from("items")
    .insert({
      name: parsed.data.name,
      category: parsed.data.category,
      description: parsed.data.description ?? null,
      condition: parsed.data.condition,
      photo_url: parsed.data.photoUrl,
      quantity_total: parsed.data.quantity,
      quantity_available: parsed.data.quantity,
      quantity_quarantined: 0,
      donor_id: student.userId,
      status: "published",
      location_label: rackLocation,
    })
    .select(
      "id, name, category, description, condition, photo_url, quantity_total, quantity_available, quantity_quarantined, donor_id, status, location_label, locker_slot_code, created_at",
    )
    .single();

  if (insertError) {
    console.error(
      "[donations] Failed to insert donated item:",
      insertError.code ?? "unknown",
    );
    if (insertError.code === "PGRST205" || insertError.code === "42P01") {
      return jsonNoStore(
        {
          error:
            "Tabel katalog barang belum tersedia di basis data. Terapkan migrasi Supabase terlebih dahulu.",
        },
        503,
      );
    }
    return jsonNoStore(
      {
        error:
          "Gagal menyimpan donasi barang ke katalog. Periksa koneksi lalu coba lagi.",
      },
      500,
    );
  }

  invalidateCatalogCache();

  return jsonNoStore({ item: createdItem as Item }, 201);
}
