import { z } from "zod";
import {
  FULL_NAME_MAX_LENGTH,
  ITEM_CATEGORIES,
  ITEM_CONDITIONS,
  MAX_ACTIVE_UNITS,
  UMS_EMAIL_DOMAIN,
} from "./constants";
import { isValidCalendarDate } from "./dates";

const ESCAPED_UMS_DOMAIN = UMS_EMAIL_DOMAIN.replaceAll(".", "\\.");
const UMS_STUDENT_EMAIL_REGEX = new RegExp(`^[a-z0-9._%+-]+@${ESCAPED_UMS_DOMAIN}$`);
const UMS_NIM_REGEX = /^[a-z][0-9]{9}$/i;
const VALID_EMAIL_REGEX = /^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/;

const MAX_HTTP_URL_LENGTH = 2048;
const STRICT_HTTP_URL_REGEX =
  /^https?:\/\/[^/?#\s\u0000-\u001f\u007f]+([/?#][^\s\u0000-\u001f\u007f]*)?$/i;
const STORAGE_PUBLIC_ITEM_PHOTOS_PREFIX = "/storage/v1/object/public/item-photos/";
const SAFE_STORAGE_OWNER_ID_REGEX = /^[a-zA-Z0-9_-]+$/;
const FORBIDDEN_ENCODED_PATH_REGEX = /%(?:2e|2f|5c)/i;

function isHttpUrl(value: string): boolean {
  if (
    value.length > MAX_HTTP_URL_LENGTH ||
    !STRICT_HTTP_URL_REGEX.test(value)
  ) {
    return false;
  }
  try {
    const parsed = new URL(value);
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}

export function isOwnedStoragePhotoUrl(
  photoUrl: string,
  supabaseUrl: string | null,
  userId: string,
): boolean {
  if (!supabaseUrl || !userId || !SAFE_STORAGE_OWNER_ID_REGEX.test(userId)) {
    return false;
  }
  if (!isHttpUrl(photoUrl)) {
    return false;
  }
  if (
    photoUrl.includes("?") ||
    photoUrl.includes("#") ||
    photoUrl.includes("\\") ||
    FORBIDDEN_ENCODED_PATH_REGEX.test(photoUrl)
  ) {
    return false;
  }

  let expectedOrigin: string;
  try {
    const parsedSupabase = new URL(supabaseUrl);
    if (
      parsedSupabase.protocol !== "https:" &&
      parsedSupabase.protocol !== "http:"
    ) {
      return false;
    }
    expectedOrigin = parsedSupabase.origin;
  } catch {
    return false;
  }

  let parsedPhoto: URL;
  try {
    parsedPhoto = new URL(photoUrl);
  } catch {
    return false;
  }

  if (
    parsedPhoto.origin !== expectedOrigin ||
    parsedPhoto.username !== "" ||
    parsedPhoto.password !== "" ||
    parsedPhoto.search !== "" ||
    parsedPhoto.hash !== ""
  ) {
    return false;
  }

  const schemeSepIndex = photoUrl.indexOf("://");
  const pathStartIndex =
    schemeSepIndex >= 0 ? photoUrl.indexOf("/", schemeSepIndex + 3) : -1;
  if (pathStartIndex < 0) {
    return false;
  }
  const rawPathname = photoUrl.slice(pathStartIndex);
  if (
    rawPathname !== parsedPhoto.pathname ||
    rawPathname.includes("..") ||
    rawPathname.includes("//")
  ) {
    return false;
  }

  let decodedPathname: string;
  try {
    decodedPathname = decodeURIComponent(parsedPhoto.pathname);
  } catch {
    return false;
  }
  if (
    decodedPathname.includes("..") ||
    decodedPathname.includes("\\") ||
    decodedPathname.includes("//")
  ) {
    return false;
  }

  const expectedPrefix = `${STORAGE_PUBLIC_ITEM_PHOTOS_PREFIX}${userId}/`;
  return (
    parsedPhoto.pathname.startsWith(expectedPrefix) &&
    parsedPhoto.pathname.length > expectedPrefix.length
  );
}

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function isValidEmail(email: string): boolean {
  return VALID_EMAIL_REGEX.test(normalizeEmail(email));
}

export function isUmsStudentEmail(email: string): boolean {
  return UMS_STUDENT_EMAIL_REGEX.test(normalizeEmail(email));
}

export function normalizeNim(nim: string): string {
  return nim.trim().toLowerCase();
}

export function isValidUmsNim(nim: string): boolean {
  return UMS_NIM_REGEX.test(nim.trim());
}

export function extractAutoNimFromEmail(email: string): string | null {
  const normalized = normalizeEmail(email);
  if (!isUmsStudentEmail(normalized)) {
    return null;
  }
  const [localPart] = normalized.split("@");
  if (!isValidUmsNim(localPart)) {
    return null;
  }
  return localPart.toUpperCase();
}

export function needsStudentNimCompletion(
  email: string,
  nim: string | null | undefined,
): boolean {
  if (!isUmsStudentEmail(email)) {
    return false;
  }
  return !isValidUmsNim(nim ?? "");
}

export function extractNimFromEmail(email: string): string {
  const nim = extractAutoNimFromEmail(email);
  if (!nim) {
    throw new Error(
      `Email harus menggunakan format NIM valid pada domain @${UMS_EMAIL_DOMAIN}.`,
    );
  }
  return nim;
}

const INTERNAL_ORIGIN = "https://pinjam.invalid";
const ASCII_CONTROL_CHAR_REGEX = /[\u0000-\u001f\u007f]/;

export function sanitizeNextPath(next: string | null | undefined): string {
  const trimmed = next?.trim();
  if (!trimmed) {
    return "/";
  }
  if (!/^\/(?![/\\])/.test(trimmed) || ASCII_CONTROL_CHAR_REGEX.test(trimmed)) {
    return "/";
  }
  try {
    const resolved = new URL(trimmed, INTERNAL_ORIGIN);
    if (resolved.origin !== INTERNAL_ORIGIN) {
      return "/";
    }
  } catch {
    return "/";
  }
  return trimmed;
}

const emailSchema = z
  .string()
  .trim()
  .min(1, "Alamat email wajib diisi.")
  .transform(normalizeEmail)
  .refine(isValidEmail, "Masukkan alamat email yang valid.");

export const fullNameSchema = z
  .string({ error: "Nama lengkap wajib diisi." })
  .trim()
  .min(2, "Nama lengkap minimal 2 karakter.")
  .max(
    FULL_NAME_MAX_LENGTH,
    `Nama lengkap maksimal ${FULL_NAME_MAX_LENGTH} karakter.`,
  );

export const umsNimSchema = z
  .string({ error: "NIM mahasiswa wajib diisi." })
  .trim()
  .refine(
    isValidUmsNim,
    "Format NIM harus 1 huruf diikuti 9 angka, contoh L200260001.",
  )
  .transform(normalizeNim);

const optionalFullNameSchema = fullNameSchema.optional();

const httpUrlSchema = (emptyMessage: string, invalidMessage: string) =>
  z.string().trim().min(1, emptyMessage).refine(isHttpUrl, invalidMessage);

export const otpRequestSchema = z.object({
  email: emailSchema,
});

export const otpVerifySchema = z.object({
  email: emailSchema,
  token: z
    .string()
    .trim()
    .regex(/^\d{6}$/, "Kode OTP harus terdiri dari 6 digit angka."),
});

export const createLoanSchema = z.object({
  items: z
    .array(
      z.object({
        itemId: z.uuid("ID barang tidak valid."),
        quantity: z
          .number()
          .int("Jumlah unit harus berupa bilangan bulat.")
          .min(1, "Jumlah unit minimal 1.")
          .max(MAX_ACTIVE_UNITS, `Maksimal ${MAX_ACTIVE_UNITS} unit per peminjaman.`),
      }),
    )
    .min(1, "Pilih minimal satu barang untuk dipinjam.")
    .refine(
      (items) => new Set(items.map((item) => item.itemId)).size === items.length,
      "Barang yang sama tidak boleh dicantumkan dua kali.",
    )
    .refine(
      (items) => items.reduce((total, item) => total + item.quantity, 0) <= MAX_ACTIVE_UNITS,
      `Total pinjaman tidak boleh melebihi ${MAX_ACTIVE_UNITS} unit.`,
    ),
  dueDate: z
    .string()
    .trim()
    .refine(isValidCalendarDate, "Format tanggal pengembalian tidak valid."),
  notes: z.string().trim().max(500, "Catatan maksimal 500 karakter.").optional(),
  fullName: optionalFullNameSchema,
});

export const returnItemsSchema = z.object({
  loanId: z.uuid("ID transaksi pinjaman tidak valid."),
  returns: z
    .array(
      z
        .object({
          loanItemId: z.uuid("ID baris barang tidak valid."),
          condition: z.enum(["good", "damaged"], {
            error: "Pilih kondisi pengembalian yang valid.",
          }),
          notes: z.string().trim().max(500, "Catatan kendala maksimal 500 karakter.").optional(),
          photoUrl: httpUrlSchema(
            "URL foto bukti tidak valid.",
            "URL foto bukti harus berupa tautan http atau https yang valid.",
          ).optional(),
        })
        .superRefine((entry, ctx) => {
          if (entry.condition === "damaged" && (!entry.notes || entry.notes.length === 0)) {
            ctx.addIssue({
              code: "custom",
              path: ["notes"],
              message: "Catatan kendala wajib diisi jika barang rusak atau bermasalah.",
            });
          }
        }),
    )
    .min(1, "Pilih minimal satu barang yang akan dikembalikan.")
    .refine(
      (entries) => new Set(entries.map((entry) => entry.loanItemId)).size === entries.length,
      "Baris barang yang sama tidak boleh dipilih dua kali.",
    ),
});

export const donateItemSchema = z.object({
  photoUrl: httpUrlSchema(
    "Foto barang wajib diunggah.",
    "URL foto barang harus berupa tautan http atau https yang valid.",
  ),
  name: z
    .string()
    .trim()
    .min(2, "Nama barang minimal 2 karakter.")
    .max(120, "Nama barang maksimal 120 karakter."),
  category: z.enum(ITEM_CATEGORIES, {
    error: "Kategori barang tidak valid.",
  }),
  quantity: z
    .number()
    .int("Jumlah unit harus berupa bilangan bulat.")
    .min(1, "Jumlah unit minimal 1.")
    .max(100, "Jumlah unit maksimal 100.")
    .default(1),
  condition: z.enum(ITEM_CONDITIONS, {
    error: "Kondisi barang tidak valid.",
  }),
  description: z.string().trim().max(500, "Deskripsi maksimal 500 karakter.").optional(),
  fullName: optionalFullNameSchema,
});
