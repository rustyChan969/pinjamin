export const ALLOWED_IMAGE_MIME_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
] as const;

const ALLOWED_IMAGE_MIME_SET = new Set<string>(ALLOWED_IMAGE_MIME_TYPES);
const MAX_UPLOAD_BYTES = 1_048_576;

const COMPRESSION_OPTIONS = {
  maxSizeMB: 0.3,
  maxWidthOrHeight: 1200,
  useWebWorker: true,
} as const;

export async function compressImageFile(file: File): Promise<File> {
  const normalizedType = file.type.trim().toLowerCase();

  if (!ALLOWED_IMAGE_MIME_SET.has(normalizedType)) {
    throw new Error(
      "Format file tidak didukung. Gunakan foto JPG, PNG, atau WebP.",
    );
  }

  if (file.size === 0) {
    throw new Error("File foto kosong. Pilih foto lain yang valid.");
  }

  const { default: imageCompression } = await import(
    "browser-image-compression"
  );
  const compressed: File | Blob = await imageCompression(
    file,
    COMPRESSION_OPTIONS,
  );
  const result =
    compressed instanceof File
      ? compressed
      : new File([compressed], file.name, {
          type: compressed.type || normalizedType,
          lastModified: Date.now(),
        });

  if (result.size > MAX_UPLOAD_BYTES) {
    throw new Error(
      "Ukuran foto masih melebihi 1 MB setelah dikompresi. Coba ambil foto dengan resolusi lebih kecil.",
    );
  }

  return result;
}
