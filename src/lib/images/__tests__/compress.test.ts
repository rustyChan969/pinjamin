import { beforeEach, describe, expect, it, vi } from "vitest";

const mockImageCompression = vi.fn();

vi.mock("browser-image-compression", () => ({
  default: (...args: unknown[]) => mockImageCompression(...args),
}));

import { compressImageFile } from "@/lib/images/compress";

describe("compressImageFile", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("rejects application/pdf files with an Indonesian error message", async () => {
    const pdfFile = new File(["%PDF-1.4"], "dokumen.pdf", {
      type: "application/pdf",
    });

    await expect(compressImageFile(pdfFile)).rejects.toThrow(/JPG|PNG|WebP/i);
    expect(mockImageCompression).not.toHaveBeenCalled();
  });

  it("rejects unsupported image mime types outside JPEG, PNG, and WebP", async () => {
    const gifFile = new File(["GIF89a"], "animasi.gif", {
      type: "image/gif",
    });
    const svgFile = new File(["<svg></svg>"], "vektor.svg", {
      type: "image/svg+xml",
    });
    const emptyTypeFile = new File(["data"], "tanpa-tipe", {
      type: "",
    });

    await expect(compressImageFile(gifFile)).rejects.toThrow(/JPG|PNG|WebP/i);
    await expect(compressImageFile(svgFile)).rejects.toThrow(/JPG|PNG|WebP/i);
    await expect(compressImageFile(emptyTypeFile)).rejects.toThrow(/JPG|PNG|WebP/i);
    expect(mockImageCompression).not.toHaveBeenCalled();
  });

  it("rejects an empty image file", async () => {
    const emptyFile = new File([], "kosong.jpg", { type: "image/jpeg" });

    await expect(compressImageFile(emptyFile)).rejects.toThrow(/kosong/i);
    expect(mockImageCompression).not.toHaveBeenCalled();
  });

  it("compresses a valid image/jpeg using expected options", async () => {
    const rawFile = new File(["jpeg-content"], "bukti.jpg", {
      type: "image/jpeg",
    });
    const compressedFile = new File(["small"], "bukti.jpg", {
      type: "image/jpeg",
    });
    mockImageCompression.mockResolvedValue(compressedFile);

    const result = await compressImageFile(rawFile);

    expect(mockImageCompression).toHaveBeenCalledTimes(1);
    expect(mockImageCompression).toHaveBeenCalledWith(rawFile, {
      maxSizeMB: 0.3,
      maxWidthOrHeight: 1200,
      useWebWorker: true,
    });
    expect(result).toBe(compressedFile);
  });

  it("wraps a returned Blob into a File preserving name and mime type", async () => {
    const rawFile = new File(["png-content"], "foto.png", {
      type: "image/png",
    });
    const blobResult = new Blob(["small-png"], { type: "image/png" });
    mockImageCompression.mockResolvedValue(blobResult);

    const result = await compressImageFile(rawFile);

    expect(result).toBeInstanceOf(File);
    expect(result.name).toBe("foto.png");
    expect(result.type).toBe("image/png");
  });

  it("accepts image/webp files", async () => {
    const webpFile = new File(["webp-content"], "foto.webp", {
      type: "image/webp",
    });
    const compressedFile = new File(["small-webp"], "foto.webp", {
      type: "image/webp",
    });
    mockImageCompression.mockResolvedValue(compressedFile);

    const result = await compressImageFile(webpFile);

    expect(result).toBe(compressedFile);
    expect(mockImageCompression).toHaveBeenCalledWith(webpFile, {
      maxSizeMB: 0.3,
      maxWidthOrHeight: 1200,
      useWebWorker: true,
    });
  });

  it("rejects if compressed file still exceeds 1MB storage limit", async () => {
    const rawFile = new File(["huge-content"], "besar.jpg", {
      type: "image/jpeg",
    });
    const oversized = new File(
      [new Uint8Array(1_048_577)],
      "besar.jpg",
      { type: "image/jpeg" },
    );
    mockImageCompression.mockResolvedValue(oversized);

    await expect(compressImageFile(rawFile)).rejects.toThrow(/1\s?MB/i);
  });
});
