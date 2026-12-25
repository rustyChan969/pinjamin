"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { m } from "motion/react";
import { ItemMedia, StockTag } from "@/components/catalog/ItemCard";
import { isSafeHttpImageUrl } from "@/components/catalog/filter-items";
import {
  AlertCircleIcon,
  AlertTriangleIcon,
  CameraIcon,
  CheckCircleIcon,
  ExternalLinkIcon,
  ImageAddIcon,
  PinLocationIcon,
  PlusIcon,
  SpinnerIcon,
  TrashIcon,
} from "@/components/icons";
import { DonateSuccessIllustration } from "@/components/illustrations/EditorialIllustrations";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { StepProgress } from "@/components/ui/step-progress";
import { Textarea } from "@/components/ui/textarea";
import { hasPicContactConfigured, publicEnv } from "@/lib/config/env";
import {
  ITEM_CATEGORIES,
  ITEM_CONDITIONS,
  type ItemCategory,
  type ItemCondition,
} from "@/lib/domain/constants";
import { compressImageFile } from "@/lib/images/compress";
import { createBrowserSupabaseClient } from "@/lib/supabase/client";
import { cn } from "@/lib/utils";
import type { Item } from "@/types/database";

type DonateStep = "form" | "preview" | "success";

interface FieldErrors {
  photo?: string;
  name?: string;
  category?: string;
  quantity?: string;
  condition?: string;
  description?: string;
  fullName?: string;
}

export interface DonateFormProps {
  userId: string;
  studentEmail: string;
  studentNim: string;
  studentFullName: string;
  rackLocation: string | null;
}

const MAX_QUANTITY = 100;
const MAX_LOCATION_LABEL_LENGTH = 80;
const MAX_PHOTO_URL_LENGTH = 2048;
const DONATE_STEPS = ["Isi Data", "Periksa", "Selesai"] as const;

function getSafePicContact(): {
  href: string;
  label: string;
  external: boolean;
} | null {
  if (!hasPicContactConfigured(publicEnv)) {
    return null;
  }
  const rawUrl = publicEnv.picContactUrl;
  if (rawUrl) {
    try {
      const parsed = new URL(rawUrl);
      if (parsed.protocol === "https:" || parsed.protocol === "http:") {
        return {
          href: parsed.toString(),
          label: "Hubungi PIC",
          external: true,
        };
      }
    } catch {
      // Abaikan URL tidak valid dan lanjut periksa email PIC.
    }
  }
  const rawEmail = publicEnv.picEmail;
  if (rawEmail && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(rawEmail)) {
    return {
      href: `mailto:${rawEmail}`,
      label: "Email PIC",
      external: false,
    };
  }
  return null;
}

function buildItemPhotoPath(userId: string, file: File): string {
  const ext =
    file.type === "image/png"
      ? "png"
      : file.type === "image/webp"
        ? "webp"
        : "jpg";
  const baseName = file.name
    .replace(/\.[^.]+$/, "")
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40);
  const safeBase = baseName || "donasi";
  return `${userId}/items/${Date.now()}-${safeBase}.${ext}`;
}

function parseStrictQuantity(value: string): number | null {
  const trimmed = value.trim();
  if (!/^\d+$/.test(trimmed)) {
    return null;
  }
  const parsed = Number.parseInt(trimmed, 10);
  if (!Number.isSafeInteger(parsed)) {
    return null;
  }
  return parsed;
}

export function DonateForm({
  userId,
  studentEmail,
  studentNim,
  studentFullName,
  rackLocation,
}: DonateFormProps) {
  const router = useRouter();
  const submittingRef = useRef(false);
  const stepHeadingRef = useRef<HTMLHeadingElement | null>(null);
  const prevStepRef = useRef<DonateStep>("form");

  const trimmedRackLocation = rackLocation?.trim() ?? "";
  const isRackConfigured =
    trimmedRackLocation.length > 0 &&
    trimmedRackLocation.length <= MAX_LOCATION_LABEL_LENGTH;

  const [step, setStep] = useState<DonateStep>("form");
  const [savedProfileName, setSavedProfileName] = useState(
    studentFullName.trim(),
  );
  const needsProfileName = savedProfileName.length === 0;

  const [photoUrl, setPhotoUrl] = useState<string | null>(null);
  const [photoSizeKb, setPhotoSizeKb] = useState<number | null>(null);
  const [photoError, setPhotoError] = useState<string | null>(null);
  const [isPhotoFocused, setIsPhotoFocused] = useState(false);
  const [isUploading, setIsUploading] = useState(false);

  const [name, setName] = useState("");
  const [category, setCategory] = useState<ItemCategory>(ITEM_CATEGORIES[0]);
  const [quantityInput, setQuantityInput] = useState("1");
  const [condition, setCondition] = useState<ItemCondition>(ITEM_CONDITIONS[1]);
  const [description, setDescription] = useState("");
  const [fullNameInput, setFullNameInput] = useState(studentFullName.trim());

  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [createdItem, setCreatedItem] = useState<Item | null>(null);
  const [illustKey, setIllustKey] = useState(0);

  const picContact = useMemo(() => getSafePicContact(), []);
  const formattedNim = studentNim.trim().toUpperCase();
  const displayDonorName = needsProfileName
    ? fullNameInput.trim()
    : savedProfileName;
  const parsedQuantity = parseStrictQuantity(quantityInput) ?? 1;

  useEffect(() => {
    if (prevStepRef.current !== step) {
      prevStepRef.current = step;
      stepHeadingRef.current?.focus({ preventScroll: true });
      if (typeof window !== "undefined") {
        window.scrollTo({ top: 0, behavior: "auto" });
      }
    }
  }, [step]);

  async function handlePhotoSelected(
    event: React.ChangeEvent<HTMLInputElement>,
  ) {
    const input = event.currentTarget;
    if (!isRackConfigured) {
      input.value = "";
      return;
    }
    const file = input.files?.[0] ?? null;
    if (!file) {
      return;
    }

    setIsUploading(true);
    setPhotoError(null);
    setFieldErrors((prev) => ({ ...prev, photo: undefined }));

    try {
      const compressed = await compressImageFile(file);
      const storagePath = buildItemPhotoPath(userId, compressed);
      const supabase = createBrowserSupabaseClient();

      const { error: uploadError } = await supabase.storage
        .from("item-photos")
        .upload(storagePath, compressed, {
          contentType: compressed.type,
          upsert: false,
        });

      if (uploadError) {
        throw new Error(
          "Gagal mengunggah foto barang ke penyimpanan. Periksa koneksi lalu coba lagi.",
        );
      }

      const { data: urlData } = supabase.storage
        .from("item-photos")
        .getPublicUrl(storagePath);

      const publicUrl = urlData.publicUrl.trim();
      if (
        !isSafeHttpImageUrl(publicUrl) ||
        publicUrl.length > MAX_PHOTO_URL_LENGTH
      ) {
        throw new Error(
          "Tautan foto tidak valid setelah diunggah. Silakan pilih foto lain.",
        );
      }

      setPhotoUrl(publicUrl);
      setPhotoSizeKb(Math.max(1, Math.round(compressed.size / 1024)));
      setPhotoError(null);
    } catch (error) {
      const message =
        error instanceof Error && error.message.trim().length > 0
          ? error.message
          : "Gagal memproses foto. Gunakan foto JPG, PNG, atau WebP.";
      setPhotoError(message);
    } finally {
      input.value = "";
      setIsUploading(false);
    }
  }

  function handleRemovePhoto() {
    setPhotoUrl(null);
    setPhotoSizeKb(null);
    setPhotoError(null);
  }

  function handleReviewSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitError(null);

    if (!isRackConfigured) {
      setSubmitError(
        "Layanan donasi sementara belum aktif karena lokasi rak belum ditetapkan pengelola.",
      );
      return;
    }

    if (isUploading) {
      setPhotoError("Tunggu hingga proses unggah foto selesai.");
      return;
    }

    const errors: FieldErrors = {};

    if (!photoUrl || !isSafeHttpImageUrl(photoUrl)) {
      errors.photo = "Foto barang wajib diunggah sebelum melanjutkan.";
    }

    const trimmedName = name.trim();
    if (trimmedName.length < 2) {
      errors.name = "Nama barang minimal 2 karakter.";
    } else if (trimmedName.length > 120) {
      errors.name = "Nama barang maksimal 120 karakter.";
    }

    if (!ITEM_CATEGORIES.includes(category)) {
      errors.category = "Pilih kategori barang yang tersedia.";
    }

    const qty = parseStrictQuantity(quantityInput);
    if (qty === null || qty < 1) {
      errors.quantity = "Jumlah unit minimal 1 (bilangan bulat).";
    } else if (qty > MAX_QUANTITY) {
      errors.quantity = "Jumlah unit maksimal 100.";
    }

    if (!ITEM_CONDITIONS.includes(condition)) {
      errors.condition = "Pilih kondisi barang yang tersedia.";
    }

    if (description.trim().length > 500) {
      errors.description = "Deskripsi maksimal 500 karakter.";
    }

    if (needsProfileName) {
      const trimmedFullName = fullNameInput.trim();
      if (trimmedFullName.length < 2) {
        errors.fullName = "Nama lengkap minimal 2 karakter.";
      } else if (trimmedFullName.length > 120) {
        errors.fullName = "Nama lengkap maksimal 120 karakter.";
      }
    }

    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) {
      const firstErrorId = errors.photo
        ? "donate-photo"
        : errors.name
          ? "donate-name"
          : errors.category
            ? "donate-category"
            : errors.quantity
              ? "donate-quantity"
              : errors.condition
                ? "donate-condition"
                : errors.description
                  ? "donate-description"
                  : "donate-full-name";
      document.getElementById(firstErrorId)?.focus();
      return;
    }

    setStep("preview");
  }

  async function handleConfirmDonation() {
    if (submittingRef.current || !photoUrl) {
      return;
    }

    const qty = parseStrictQuantity(quantityInput);
    if (qty === null || qty < 1 || qty > MAX_QUANTITY) {
      setFieldErrors((prev) => ({
        ...prev,
        quantity:
          qty !== null && qty > MAX_QUANTITY
            ? "Jumlah unit maksimal 100."
            : "Jumlah unit minimal 1 (bilangan bulat).",
      }));
      setStep("form");
      return;
    }

    submittingRef.current = true;
    setIsSubmitting(true);
    setSubmitError(null);

    const payload: {
      photoUrl: string;
      name: string;
      category: ItemCategory;
      quantity: number;
      condition: ItemCondition;
      description?: string;
      fullName?: string;
    } = {
      photoUrl,
      name: name.trim(),
      category,
      quantity: qty,
      condition,
    };

    const trimmedDescription = description.trim();
    if (trimmedDescription.length > 0) {
      payload.description = trimmedDescription;
    }

    if (needsProfileName) {
      const trimmedFullName = fullNameInput.trim();
      if (trimmedFullName.length > 0) {
        payload.fullName = trimmedFullName;
      }
    }

    try {
      const response = await fetch("/api/donations", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(payload),
      });

      const data = (await response.json().catch(() => null)) as
        | { item?: Item; error?: string }
        | null;

      if (!response.ok || !data?.item) {
        setSubmitError(
          data?.error ??
            "Gagal menyimpan donasi barang. Periksa koneksi lalu coba lagi.",
        );
        return;
      }

      if (needsProfileName && payload.fullName) {
        setSavedProfileName(payload.fullName);
      }

      setCreatedItem(data.item);
      setIllustKey((prev) => prev + 1);
      setStep("success");
      router.refresh();
    } catch {
      setSubmitError(
        "Tidak dapat terhubung ke server untuk menyimpan donasi. Silakan coba lagi.",
      );
    } finally {
      submittingRef.current = false;
      setIsSubmitting(false);
    }
  }

  function handleDonateAnother() {
    setPhotoUrl(null);
    setPhotoSizeKb(null);
    setPhotoError(null);
    setName("");
    setCategory(ITEM_CATEGORIES[0]);
    setQuantityInput("1");
    setCondition(ITEM_CONDITIONS[1]);
    setDescription("");
    setFullNameInput(savedProfileName);
    setFieldErrors({});
    setSubmitError(null);
    setCreatedItem(null);
    setStep("form");
  }

  const stepIndex = step === "form" ? 0 : step === "preview" ? 1 : 2;

  return (
    <div className="space-y-5">
      {step === "form" && (
        <m.div
          key="form"
          initial={{ opacity: 0, x: -10 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
          className="mx-auto max-w-2xl space-y-5"
        >
          <StepProgress steps={DONATE_STEPS} currentStep={stepIndex} />

          <header className="space-y-1.5">
            <h1
              ref={stepHeadingRef}
              tabIndex={-1}
              className="rounded-md font-heading text-2xl font-bold tracking-tight text-ink-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary sm:text-3xl"
            >
              Donasi Barang
            </h1>
            <p className="text-sm leading-relaxed text-ink-secondary">
              {isRackConfigured
                ? `Unggah foto barang yang masih layak pakai, lalu taruh barang di ${trimmedRackLocation} agar langsung tampil di katalog.`
                : "Unggah foto dan data barang layak pakai untuk berbagi dengan pengguna pinjam.in lain."}
            </p>
          </header>

          {!isRackConfigured && (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-2xl border border-status-warn-text/30 bg-status-warn-bg p-4 text-sm text-status-warn-text"
            >
              <AlertTriangleIcon className="mt-0.5 size-4 shrink-0" />
              <p className="leading-relaxed">
                Layanan donasi sementara belum aktif karena lokasi rak resmi
                belum ditetapkan pengelola. Hubungi PIC jika perlu bantuan.
              </p>
            </div>
          )}

          {submitError && (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-2xl border border-status-danger-text/30 bg-status-danger-bg p-4 text-sm text-status-danger-text"
            >
              <AlertCircleIcon className="mt-0.5 size-4 shrink-0" />
              <p className="leading-relaxed">{submitError}</p>
            </div>
          )}

          <form
            noValidate
            onSubmit={handleReviewSubmit}
            className="space-y-6 rounded-2xl border border-border bg-surface p-4 sm:p-6"
          >
            {/* Unggah foto barang */}
            <section aria-labelledby="donate-photo-heading" className="space-y-3">
              <div className="flex flex-wrap items-baseline justify-between gap-1">
                <h2
                  id="donate-photo-heading"
                  className="font-heading text-base font-bold text-ink-primary"
                >
                  Foto barang <span className="text-status-danger-text">*</span>
                </h2>
                <span
                  id="donate-photo-hint"
                  className="text-xs text-ink-secondary"
                >
                  JPG, PNG, atau WebP (dikompresi otomatis)
                </span>
              </div>

              <input
                id="donate-photo"
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={(event) => void handlePhotoSelected(event)}
                onFocus={() => setIsPhotoFocused(true)}
                onBlur={() => setIsPhotoFocused(false)}
                disabled={!isRackConfigured || isUploading}
                aria-invalid={Boolean(photoError || fieldErrors.photo)}
                aria-describedby={
                  photoError || fieldErrors.photo
                    ? "donate-photo-error"
                    : "donate-photo-hint"
                }
                className="sr-only"
              />

              {photoUrl ? (
                <div className="space-y-3">
                  <div className="overflow-hidden rounded-xl border border-border">
                    <ItemMedia
                      photoUrl={photoUrl}
                      alt={name.trim() || "Pratinjau foto barang donasi"}
                      category={category}
                      sizes="(max-width: 639px) 100vw, 600px"
                      className="aspect-[4/3] w-full"
                    />
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="flex items-center gap-1.5 text-xs font-medium text-status-ok-text">
                      <CheckCircleIcon active className="size-4 shrink-0" />
                      <span>
                        Foto siap digunakan
                        {photoSizeKb !== null && (
                          <span className="tabular-nums">
                            {" "}
                            ({photoSizeKb} KB)
                          </span>
                        )}
                      </span>
                    </p>
                    <div className="flex flex-wrap items-center gap-2">
                      <label
                        htmlFor="donate-photo"
                        className={cn(
                          "inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-border-strong bg-surface px-4 text-xs font-semibold text-ink-primary transition-colors hover:bg-surface-subtle",
                          isPhotoFocused &&
                            "outline-2 outline-offset-2 outline-primary",
                          (!isRackConfigured || isUploading) &&
                            "pointer-events-none cursor-not-allowed opacity-60",
                        )}
                      >
                        {isUploading ? (
                          <SpinnerIcon className="size-4 animate-spin" />
                        ) : (
                          <ImageAddIcon className="size-4" />
                        )}
                        {isUploading ? "Mengunggah..." : "Ganti foto"}
                      </label>
                      <Button
                        type="button"
                        variant="outline"
                        disabled={isUploading}
                        onClick={handleRemovePhoto}
                        className="h-11 min-h-[44px] rounded-xl border-border-strong px-3.5 text-xs font-semibold text-status-danger-text hover:bg-status-danger-bg hover:text-status-danger-text"
                      >
                        <TrashIcon className="size-4" />
                        Hapus foto
                      </Button>
                    </div>
                  </div>
                </div>
              ) : (
                <label
                  htmlFor="donate-photo"
                  className={cn(
                    "flex min-h-[168px] flex-col items-center justify-center gap-2.5 rounded-xl border border-dashed px-4 py-6 text-center transition-colors",
                    !isRackConfigured
                      ? "pointer-events-none cursor-not-allowed border-border bg-surface-subtle opacity-60"
                      : photoError || fieldErrors.photo
                        ? "border-status-danger-text/60 bg-status-danger-bg/40"
                        : "border-border-strong bg-surface-subtle/60 hover:border-primary hover:bg-blue-soft/60",
                    isPhotoFocused &&
                      "outline-2 outline-offset-2 outline-primary",
                    isUploading &&
                      "pointer-events-none cursor-not-allowed opacity-75",
                  )}
                >
                  <span className="flex size-11 items-center justify-center rounded-xl bg-blue-soft text-primary">
                    {isUploading ? (
                      <SpinnerIcon className="size-5 animate-spin" />
                    ) : (
                      <CameraIcon className="size-5" />
                    )}
                  </span>
                  <span className="text-sm font-semibold text-ink-primary">
                    {isUploading
                      ? "Mengompresi dan mengunggah foto..."
                      : "Ambil atau pilih foto barang"}
                  </span>
                  <span className="text-xs text-ink-secondary">
                    {isRackConfigured
                      ? "Ketuk di sini untuk membuka kamera atau galeri"
                      : "Unggah foto dinonaktifkan sementara sampai lokasi rak ditetapkan"}
                  </span>
                </label>
              )}

              {(photoError || fieldErrors.photo) && (
                <p
                  id="donate-photo-error"
                  role="alert"
                  className="flex items-start gap-1.5 text-xs font-medium text-status-danger-text"
                >
                  <AlertCircleIcon className="mt-0.5 size-3.5 shrink-0" />
                  <span>{photoError ?? fieldErrors.photo}</span>
                </p>
              )}
            </section>

            {/* Detail barang */}
            <section
              aria-labelledby="donate-detail-heading"
              className="space-y-4 border-t border-border pt-5"
            >
              <h2
                id="donate-detail-heading"
                className="font-heading text-base font-bold text-ink-primary"
              >
                Detail barang
              </h2>

              <div className="space-y-1.5">
                <Label
                  htmlFor="donate-name"
                  className="text-sm font-semibold text-ink-primary"
                >
                  Nama barang{" "}
                  <span className="text-status-danger-text">*</span>
                </Label>
                <Input
                  id="donate-name"
                  type="text"
                  maxLength={120}
                  value={name}
                  onChange={(event) => {
                    setName(event.target.value);
                    if (fieldErrors.name) {
                      setFieldErrors((prev) => ({ ...prev, name: undefined }));
                    }
                  }}
                  placeholder="Misal: Kabel HDMI, penggaris, atau payung"
                  aria-invalid={Boolean(fieldErrors.name)}
                  aria-describedby={
                    fieldErrors.name ? "donate-name-error" : undefined
                  }
                  className="h-11 min-h-[44px] rounded-xl border-border-strong bg-surface px-3 text-base md:text-sm"
                />
                {fieldErrors.name && (
                  <p
                    id="donate-name-error"
                    role="alert"
                    className="text-xs font-medium text-status-danger-text"
                  >
                    {fieldErrors.name}
                  </p>
                )}
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label
                    htmlFor="donate-category"
                    className="text-sm font-semibold text-ink-primary"
                  >
                    Kategori{" "}
                    <span className="text-status-danger-text">*</span>
                  </Label>
                  <Select
                    value={category}
                    onValueChange={(value) => {
                      if (value) {
                        setCategory(value as ItemCategory);
                        if (fieldErrors.category) {
                          setFieldErrors((prev) => ({
                            ...prev,
                            category: undefined,
                          }));
                        }
                      }
                    }}
                  >
                    <SelectTrigger
                      id="donate-category"
                      aria-invalid={Boolean(fieldErrors.category)}
                      className="h-11 min-h-[44px] w-full rounded-xl border-border-strong bg-surface px-3 text-sm text-ink-primary data-[size=default]:h-11"
                    >
                      <SelectValue placeholder="Pilih kategori" />
                    </SelectTrigger>
                    <SelectContent className="rounded-xl border border-border bg-surface p-1 shadow-overlay">
                      {ITEM_CATEGORIES.map((option) => (
                        <SelectItem
                          key={option}
                          value={option}
                          className="min-h-[44px] cursor-pointer rounded-lg px-3 py-2 text-sm text-ink-primary"
                        >
                          {option}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  {fieldErrors.category && (
                    <p
                      role="alert"
                      className="text-xs font-medium text-status-danger-text"
                    >
                      {fieldErrors.category}
                    </p>
                  )}
                </div>

                <div className="space-y-1.5">
                  <Label
                    htmlFor="donate-quantity"
                    className="text-sm font-semibold text-ink-primary"
                  >
                    Jumlah unit{" "}
                    <span className="text-status-danger-text">*</span>
                  </Label>
                  <Input
                    id="donate-quantity"
                    type="number"
                    inputMode="numeric"
                    min={1}
                    max={MAX_QUANTITY}
                    step={1}
                    value={quantityInput}
                    onChange={(event) => {
                      setQuantityInput(event.target.value);
                      if (fieldErrors.quantity) {
                        setFieldErrors((prev) => ({
                          ...prev,
                          quantity: undefined,
                        }));
                      }
                    }}
                    aria-invalid={Boolean(fieldErrors.quantity)}
                    aria-describedby={
                      fieldErrors.quantity
                        ? "donate-quantity-error"
                        : "donate-quantity-help"
                    }
                    className="h-11 min-h-[44px] rounded-xl border-border-strong bg-surface px-3 text-base tabular-nums md:text-sm"
                  />
                  {fieldErrors.quantity ? (
                    <p
                      id="donate-quantity-error"
                      role="alert"
                      className="text-xs font-medium text-status-danger-text"
                    >
                      {fieldErrors.quantity}
                    </p>
                  ) : (
                    <p
                      id="donate-quantity-help"
                      className="text-xs tabular-nums text-ink-secondary"
                    >
                      1 sampai {MAX_QUANTITY} unit per donasi.
                    </p>
                  )}
                </div>
              </div>

              <div className="space-y-1.5">
                <Label
                  htmlFor="donate-condition"
                  className="text-sm font-semibold text-ink-primary"
                >
                  Kondisi barang{" "}
                  <span className="text-status-danger-text">*</span>
                </Label>
                <Select
                  value={condition}
                  onValueChange={(value) => {
                    if (value) {
                      setCondition(value as ItemCondition);
                      if (fieldErrors.condition) {
                        setFieldErrors((prev) => ({
                          ...prev,
                          condition: undefined,
                        }));
                      }
                    }
                  }}
                >
                  <SelectTrigger
                    id="donate-condition"
                    aria-invalid={Boolean(fieldErrors.condition)}
                    className="h-11 min-h-[44px] w-full rounded-xl border-border-strong bg-surface px-3 text-sm text-ink-primary data-[size=default]:h-11"
                  >
                    <SelectValue placeholder="Pilih kondisi" />
                  </SelectTrigger>
                  <SelectContent className="rounded-xl border border-border bg-surface p-1 shadow-overlay">
                    {ITEM_CONDITIONS.map((option) => (
                      <SelectItem
                        key={option}
                        value={option}
                        className="min-h-[44px] cursor-pointer rounded-lg px-3 py-2 text-sm text-ink-primary"
                      >
                        {option}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                {fieldErrors.condition && (
                  <p
                    role="alert"
                    className="text-xs font-medium text-status-danger-text"
                  >
                    {fieldErrors.condition}
                  </p>
                )}
              </div>

              <div className="space-y-1.5">
                <Label
                  htmlFor="donate-description"
                  className="text-sm font-semibold text-ink-primary"
                >
                  Deskripsi singkat{" "}
                  <span className="font-normal text-ink-secondary">
                    (opsional)
                  </span>
                </Label>
                <Textarea
                  id="donate-description"
                  maxLength={500}
                  rows={3}
                  value={description}
                  onChange={(event) => {
                    setDescription(event.target.value);
                    if (fieldErrors.description) {
                      setFieldErrors((prev) => ({
                        ...prev,
                        description: undefined,
                      }));
                    }
                  }}
                  placeholder="Kelengkapan, ukuran, atau catatan pemakaian"
                  aria-invalid={Boolean(fieldErrors.description)}
                  aria-describedby="donate-description-help"
                  className="min-h-[96px] rounded-xl border-border-strong bg-surface px-3 py-2.5 text-base md:text-sm"
                />
                <div className="flex items-center justify-between gap-2 text-xs">
                  {fieldErrors.description ? (
                    <span
                      role="alert"
                      className="font-medium text-status-danger-text"
                    >
                      {fieldErrors.description}
                    </span>
                  ) : (
                    <span
                      id="donate-description-help"
                      className="text-ink-secondary"
                    >
                      Bantu peminjam mengetahui detail barang.
                    </span>
                  )}
                  <span className="shrink-0 tabular-nums text-ink-muted">
                    {description.length}/500
                  </span>
                </div>
              </div>
            </section>

            {/* Identitas donatur */}
            <section
              aria-labelledby="donate-identity-heading"
              className="space-y-4 border-t border-border pt-5"
            >
              <h2
                id="donate-identity-heading"
                className="font-heading text-base font-bold text-ink-primary"
              >
                Identitas donatur
              </h2>

              <div
                className={cn(
                  "grid grid-cols-1 gap-4",
                  formattedNim.length > 0 && "sm:grid-cols-2",
                )}
              >
                <div className="space-y-1.5">
                  <Label
                    htmlFor="donate-email"
                    className="text-xs font-semibold text-ink-secondary"
                  >
                    Email
                  </Label>
                  <Input
                    id="donate-email"
                    type="email"
                    value={studentEmail}
                    readOnly
                    aria-readonly="true"
                    className="h-11 min-h-[44px] rounded-xl border-border bg-surface-subtle px-3 text-sm text-ink-secondary"
                  />
                </div>
                {formattedNim.length > 0 && (
                  <div className="space-y-1.5">
                    <Label
                      htmlFor="donate-nim"
                      className="text-xs font-semibold text-ink-secondary"
                    >
                      NIM
                    </Label>
                    <Input
                      id="donate-nim"
                      type="text"
                      value={formattedNim}
                      readOnly
                      aria-readonly="true"
                      className="h-11 min-h-[44px] rounded-xl border-border bg-surface-subtle px-3 text-sm font-semibold tabular-nums text-ink-secondary"
                    />
                  </div>
                )}
              </div>

              <div className="space-y-1.5">
                <Label
                  htmlFor="donate-full-name"
                  className="text-sm font-semibold text-ink-primary"
                >
                  Nama lengkap{" "}
                  {needsProfileName && (
                    <span className="text-status-danger-text">*</span>
                  )}
                </Label>
                {needsProfileName ? (
                  <Input
                    id="donate-full-name"
                    type="text"
                    maxLength={120}
                    value={fullNameInput}
                    onChange={(event) => {
                      setFullNameInput(event.target.value);
                      if (fieldErrors.fullName) {
                        setFieldErrors((prev) => ({
                          ...prev,
                          fullName: undefined,
                        }));
                      }
                    }}
                    placeholder="Tulis nama lengkap kamu"
                    aria-invalid={Boolean(fieldErrors.fullName)}
                    aria-describedby={
                      fieldErrors.fullName
                        ? "donate-full-name-error"
                        : "donate-full-name-help"
                    }
                    className="h-11 min-h-[44px] rounded-xl border-border-strong bg-surface px-3 text-base md:text-sm"
                  />
                ) : (
                  <Input
                    id="donate-full-name"
                    type="text"
                    value={savedProfileName}
                    readOnly
                    aria-readonly="true"
                    aria-describedby="donate-full-name-help"
                    className="h-11 min-h-[44px] rounded-xl border-border bg-surface-subtle px-3 text-sm text-ink-secondary"
                  />
                )}
                {fieldErrors.fullName ? (
                  <p
                    id="donate-full-name-error"
                    role="alert"
                    className="text-xs font-medium text-status-danger-text"
                  >
                    {fieldErrors.fullName}
                  </p>
                ) : (
                  <p
                    id="donate-full-name-help"
                    className="text-xs text-ink-secondary"
                  >
                    {needsProfileName
                      ? "Nama ini akan disimpan ke profil akunmu."
                      : "Mengikuti nama yang tercatat di profil akunmu."}
                  </p>
                )}
              </div>
            </section>

            <div className="flex flex-col-reverse gap-2.5 border-t border-border pt-5 sm:flex-row sm:justify-end">
              <Link
                href="/"
                className="inline-flex min-h-[44px] items-center justify-center rounded-xl border border-border-strong bg-surface px-5 text-sm font-semibold text-ink-primary transition-colors hover:bg-surface-subtle"
              >
                Batal
              </Link>
              <Button
                type="submit"
                disabled={!isRackConfigured || isUploading}
                className="h-11 min-h-[44px] rounded-xl bg-primary px-6 text-sm font-semibold text-primary-foreground hover:bg-blue-primary-hover"
              >
                {isUploading ? (
                  <>
                    <SpinnerIcon className="size-4 animate-spin" />
                    Mengunggah foto...
                  </>
                ) : (
                  "Lanjut Periksa"
                )}
              </Button>
            </div>
          </form>
        </m.div>
      )}

      {step === "preview" && (
        <m.div
          key="preview"
          initial={{ opacity: 0, x: 12 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
          className="mx-auto max-w-3xl space-y-5"
        >
          <StepProgress steps={DONATE_STEPS} currentStep={stepIndex} />

          <header className="space-y-1.5">
            <h1
              ref={stepHeadingRef}
              tabIndex={-1}
              className="rounded-md font-heading text-2xl font-bold tracking-tight text-ink-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary sm:text-3xl"
            >
              Periksa Data Donasi
            </h1>
            <p className="text-sm leading-relaxed text-ink-secondary">
              Pastikan tampilan kartu dan rincian donasi di bawah ini sudah benar.
            </p>
          </header>

          {submitError && (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-2xl border border-status-danger-text/30 bg-status-danger-bg p-4 text-sm text-status-danger-text"
            >
              <AlertCircleIcon className="mt-0.5 size-4 shrink-0" />
              <p className="leading-relaxed">{submitError}</p>
            </div>
          )}

          <div className="grid grid-cols-1 items-start gap-6 md:grid-cols-12">
            {/* Pratinjau kartu katalog */}
            <figure
              aria-label="Pratinjau kartu katalog"
              className="mx-auto w-full max-w-[260px] space-y-2 md:col-span-5 md:mx-0 md:max-w-none"
            >
              <div className="flex h-full flex-col rounded-2xl border border-border bg-surface p-2.5">
                <div className="relative w-full">
                  <ItemMedia
                    photoUrl={photoUrl}
                    alt={name.trim()}
                    category={category}
                    sizes="(max-width: 767px) 260px, 320px"
                    className="aspect-[4/3] w-full rounded-xl border border-border/60"
                  />
                  <StockTag
                    quantityAvailable={parsedQuantity}
                    className="absolute left-2 top-2 max-w-[calc(100%-16px)] truncate"
                  />
                </div>
                <div className="mt-2.5 flex flex-col gap-0.5 px-0.5">
                  <p className="line-clamp-2 font-heading text-[15px] font-bold leading-snug text-ink-primary">
                    {name.trim()}
                  </p>
                  <p className="line-clamp-1 text-xs font-medium text-ink-secondary">
                    {category}
                  </p>
                </div>
                <div
                  aria-hidden="true"
                  className="pointer-events-none mt-3 flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-xl border border-border-strong bg-surface px-3 text-sm font-semibold text-ink-primary"
                >
                  <PlusIcon className="size-4" strokeWidth={2.1} />
                  <span>Pinjam</span>
                </div>
              </div>
              <figcaption className="text-center text-xs text-ink-secondary">
                Pratinjau tampilan kartu di katalog
              </figcaption>
            </figure>

            {/* Rincian konfirmasi */}
            <section
              aria-label="Rincian donasi"
              className="rounded-2xl border border-border bg-surface px-4 sm:px-5 md:col-span-7"
            >
              <dl className="divide-y divide-border text-sm">
                <div className="flex flex-col gap-1 py-3.5 sm:flex-row sm:justify-between sm:gap-4">
                  <dt className="text-ink-secondary">Nama barang</dt>
                  <dd className="font-semibold text-ink-primary sm:text-right">
                    {name.trim()}
                  </dd>
                </div>
                <div className="flex flex-col gap-1 py-3.5 sm:flex-row sm:justify-between sm:gap-4">
                  <dt className="text-ink-secondary">Kategori</dt>
                  <dd className="font-medium text-ink-primary sm:text-right">
                    {category}
                  </dd>
                </div>
                <div className="flex flex-col gap-1 py-3.5 sm:flex-row sm:justify-between sm:gap-4">
                  <dt className="text-ink-secondary">Jumlah unit</dt>
                  <dd className="font-semibold tabular-nums text-ink-primary sm:text-right">
                    {parsedQuantity} unit
                  </dd>
                </div>
                <div className="flex flex-col gap-1 py-3.5 sm:flex-row sm:justify-between sm:gap-4">
                  <dt className="text-ink-secondary">Kondisi</dt>
                  <dd className="font-medium text-ink-primary sm:text-right">
                    {condition}
                  </dd>
                </div>
                <div className="flex flex-col gap-1 py-3.5 sm:flex-row sm:justify-between sm:gap-4">
                  <dt className="text-ink-secondary">Lokasi rak</dt>
                  <dd className="font-medium text-ink-primary sm:text-right">
                    {trimmedRackLocation}
                  </dd>
                </div>
                <div className="flex flex-col gap-1 py-3.5 sm:flex-row sm:justify-between sm:gap-4">
                  <dt className="shrink-0 text-ink-secondary">Deskripsi</dt>
                  <dd className="whitespace-pre-line text-ink-primary sm:text-right">
                    {description.trim().length > 0
                      ? description.trim()
                      : "Tidak ada deskripsi tambahan"}
                  </dd>
                </div>
                <div className="flex flex-col gap-1 py-3.5 sm:flex-row sm:justify-between sm:gap-4">
                  <dt className="text-ink-secondary">Donatur</dt>
                  <dd className="text-ink-primary sm:text-right">
                    <span className="block font-semibold">
                      {displayDonorName}
                    </span>
                    <span className="block text-xs tabular-nums text-ink-secondary">
                      {formattedNim
                        ? `${formattedNim} (${studentEmail})`
                        : studentEmail}
                    </span>
                  </dd>
                </div>
              </dl>
            </section>
          </div>

          <div className="flex flex-col-reverse gap-2.5 pt-1 sm:flex-row sm:justify-end">
            <Button
              type="button"
              variant="outline"
              disabled={isSubmitting}
              onClick={() => {
                setSubmitError(null);
                setStep("form");
              }}
              className="h-11 min-h-[44px] rounded-xl border-border-strong bg-surface px-5 text-sm font-semibold text-ink-primary hover:bg-surface-subtle"
            >
              Edit Form
            </Button>
            <Button
              type="button"
              disabled={isSubmitting}
              onClick={() => void handleConfirmDonation()}
              className="h-11 min-h-[44px] rounded-xl bg-primary px-6 text-sm font-semibold text-primary-foreground hover:bg-blue-primary-hover"
            >
              {isSubmitting ? (
                <>
                  <SpinnerIcon className="size-4 animate-spin" />
                  Menyimpan...
                </>
              ) : (
                "Konfirmasi Donasi"
              )}
            </Button>
          </div>
        </m.div>
      )}

      {step === "success" && createdItem && (
        <m.section
          key="success"
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
          className="mx-auto max-w-xl space-y-5 rounded-2xl border border-border bg-surface p-6 text-center sm:p-8"
        >
          <StepProgress steps={DONATE_STEPS} currentStep={2} />

          <div className="flex justify-center pt-1">
            <button
              type="button"
              onClick={() => setIllustKey((prev) => prev + 1)}
              aria-label="Putar ulang animasi ilustrasi donasi"
              className="rounded-2xl transition-transform active:scale-[0.98]"
            >
              <DonateSuccessIllustration key={`${createdItem.id}-${illustKey}`} />
            </button>
          </div>

          <div className="space-y-1.5">
            <h1
              ref={stepHeadingRef}
              tabIndex={-1}
              className="rounded-md font-heading text-2xl font-bold text-ink-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            >
              Terima kasih, donasi kamu sudah tayang
            </h1>
            <p className="text-sm leading-relaxed text-ink-secondary">
              Barang sudah tercatat tersedia di katalog dan siap dipinjam.
            </p>
          </div>

          <dl className="divide-y divide-border rounded-xl border border-border bg-bg-canvas px-4 text-left text-sm">
            <div className="flex flex-wrap items-center justify-between gap-2 py-3">
              <dt className="text-ink-secondary">Barang</dt>
              <dd className="font-semibold text-ink-primary">
                {createdItem.name}
              </dd>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 py-3">
              <dt className="text-ink-secondary">Jumlah &amp; kondisi</dt>
              <dd className="font-medium text-ink-primary">
                <span className="tabular-nums">
                  {createdItem.quantity_total} unit
                </span>{" "}
                ({createdItem.condition})
              </dd>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 py-3">
              <dt className="text-ink-secondary">Kategori</dt>
              <dd className="font-medium text-ink-primary">
                {createdItem.category}
              </dd>
            </div>
          </dl>

          <div className="flex items-start gap-2.5 rounded-xl bg-blue-soft p-3.5 text-left text-xs leading-relaxed text-primary">
            <PinLocationIcon className="mt-0.5 size-4 shrink-0" />
            <p>
              Letakkan barang fisik di{" "}
              <strong className="font-semibold">
                {createdItem.location_label}
              </strong>{" "}
              agar peminjam dapat segera mengambilnya.
            </p>
          </div>

          <div className="flex flex-col gap-2.5 pt-1 sm:flex-row sm:flex-wrap sm:justify-center">
            {picContact && (
              <a
                href={picContact.href}
                target={picContact.external ? "_blank" : undefined}
                rel={picContact.external ? "noopener noreferrer" : undefined}
                className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-border-strong bg-surface px-4 text-sm font-semibold text-ink-primary transition-colors hover:bg-surface-subtle"
              >
                {picContact.label}
                {picContact.external && (
                  <ExternalLinkIcon className="size-4" />
                )}
              </a>
            )}
            <Button
              type="button"
              variant="outline"
              onClick={handleDonateAnother}
              className="h-11 min-h-[44px] rounded-xl border-border-strong bg-surface px-5 text-sm font-semibold text-ink-primary hover:bg-surface-subtle"
            >
              Donasi Barang Lain
            </Button>
            <Link
              href="/"
              className="inline-flex min-h-[44px] items-center justify-center rounded-xl bg-primary px-5 text-sm font-semibold text-primary-foreground transition-colors hover:bg-blue-primary-hover"
            >
              Kembali ke Katalog
            </Link>
          </div>
        </m.section>
      )}
    </div>
  );
}
