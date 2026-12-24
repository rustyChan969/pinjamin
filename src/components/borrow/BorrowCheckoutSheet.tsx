"use client";

import { useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  AlertTriangle,
  CalendarClock,
  ExternalLink,
  Loader2,
  MapPin,
  Minus,
  Plus,
  RotateCcw,
  Trash2,
  X,
} from "lucide-react";
import { ItemMedia } from "@/components/catalog/ItemCard";
import { BorrowSuccessIllustration } from "@/components/illustrations/EditorialIllustrations";
import { useCart } from "@/components/layout/CartProvider";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Textarea } from "@/components/ui/textarea";
import { hasPicContactConfigured, publicEnv } from "@/lib/config/env";
import {
  CANCEL_WINDOW_MINUTES,
  MAX_ACTIVE_UNITS,
  MAX_BORROW_DAYS,
} from "@/lib/domain/constants";
import {
  addDaysToWibDate,
  getMaxDueDateWib,
  getWibDateString,
  isValidCalendarDate,
  isValidDueDateWib,
} from "@/lib/domain/dates";
import { cn } from "@/lib/utils";

type CheckoutStep = "form" | "preview" | "success";

interface BorrowSuccessData {
  loanId: string;
  loanCode: string;
  dueDate: string;
  borrowedAt: string;
  emailWarning: boolean;
  emailSkipped: boolean;
}

interface FieldErrors {
  fullName?: string;
  dueDate?: string;
  notes?: string;
}

export interface BorrowCheckoutSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  studentEmail: string | null;
  studentNim: string | null;
  studentFullName: string | null;
  hasOverdue: boolean;
  rackLocation: string | null;
}

const UNCONFIGURED_RACK_LABEL = "Lokasi rak belum dikonfigurasi";

const idFullDateFormatter = new Intl.DateTimeFormat("id-ID", {
  timeZone: "Asia/Jakarta",
  weekday: "long",
  day: "numeric",
  month: "long",
  year: "numeric",
});

const idShortDateFormatter = new Intl.DateTimeFormat("id-ID", {
  timeZone: "Asia/Jakarta",
  day: "numeric",
  month: "short",
});

function formatWibDate(wibDate: string, short = false): string {
  if (!isValidCalendarDate(wibDate)) {
    return wibDate;
  }
  const [year, month, day] = wibDate.split("-").map(Number);
  // UTC midnight corresponds to 07:00 WIB on the same calendar date.
  const date = new Date(Date.UTC(year, month - 1, day, 0, 0, 0));
  return (short ? idShortDateFormatter : idFullDateFormatter).format(date);
}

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

function getDefaultDueDate(todayWib: string): string {
  return addDaysToWibDate(todayWib, 1);
}

export function BorrowCheckoutSheet({
  open,
  onOpenChange,
  studentEmail,
  studentNim,
  studentFullName,
  hasOverdue,
  rackLocation,
}: BorrowCheckoutSheetProps) {
  const router = useRouter();
  const submittingRef = useRef(false);

  const {
    entries: cartEntries,
    totalUnits,
    distinctCount,
    lastError,
    addItem,
    decrementItem,
    removeItem,
    clearCart,
  } = useCart();

  const initialTodayWib = getWibDateString();
  const [step, setStep] = useState<CheckoutStep>("form");
  const [fullName, setFullName] = useState<string>(studentFullName ?? "");
  const [fullNameDirty, setFullNameDirty] = useState(false);
  const [dueDate, setDueDate] = useState<string>(() =>
    getDefaultDueDate(initialTodayWib),
  );
  const [notes, setNotes] = useState("");
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitErrorCode, setSubmitErrorCode] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [successData, setSuccessData] = useState<BorrowSuccessData | null>(null);
  const [replayKey, setReplayKey] = useState(0);

  // Recompute WIB bounds from current time whenever sheet is open so midnight rollover stays accurate.
  const todayWib = open ? getWibDateString() : initialTodayWib;
  const maxDueDateWib = open
    ? getMaxDueDateWib()
    : addDaysToWibDate(initialTodayWib, MAX_BORROW_DAYS);

  const effectiveFullName = fullNameDirty
    ? fullName
    : (studentFullName ?? fullName);

  const quickDates = useMemo(
    () =>
      Array.from({ length: MAX_BORROW_DAYS + 1 }, (_, offset) => {
        const value = addDaysToWibDate(todayWib, offset);
        const label =
          offset === 0 ? "Hari ini" : offset === 1 ? "Besok" : `H+${offset}`;
        return { value, label, shortDate: formatWibDate(value, true) };
      }),
    [todayWib],
  );

  const resolvedRackLocation =
    rackLocation?.trim() || UNCONFIGURED_RACK_LABEL;
  const hasRealRack = Boolean(rackLocation?.trim());
  const picContact = getSafePicContact();
  const displayNim = studentNim ? studentNim.trim().toUpperCase() : "";
  const isProfileNameMissing = (studentFullName ?? "").trim().length < 2;

  const resetCheckoutState = () => {
    const freshToday = getWibDateString();
    setStep("form");
    setFullName(studentFullName ?? "");
    setFullNameDirty(false);
    setDueDate(getDefaultDueDate(freshToday));
    setNotes("");
    setFieldErrors({});
    setSubmitError(null);
    setSubmitErrorCode(null);
    setSuccessData(null);
  };

  const handleOpenChange = (nextOpen: boolean) => {
    if (!nextOpen && isSubmitting) {
      return;
    }
    if (!nextOpen && step === "success") {
      resetCheckoutState();
    }
    onOpenChange(nextOpen);
  };

  const handleDecrementEntry = (itemId: string, quantity: number) => {
    const willEmpty = distinctCount === 1 && quantity <= 1;
    decrementItem(itemId);
    if (willEmpty && step === "form") {
      onOpenChange(false);
    }
  };

  const handleRemoveEntry = (itemId: string) => {
    const willEmpty = distinctCount === 1;
    removeItem(itemId);
    if (willEmpty && step === "form") {
      onOpenChange(false);
    }
  };

  const handlePreviewSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSubmitError(null);
    setSubmitErrorCode(null);

    if (hasOverdue) {
      setSubmitError(
        "Akun kamu masih memiliki pinjaman yang melewati batas waktu. Kembalikan barang terlambat terlebih dahulu.",
      );
      setSubmitErrorCode("OVERDUE_BLOCKED");
      return;
    }

    if (cartEntries.length === 0) {
      setSubmitError("Pilih minimal satu barang sebelum melanjutkan.");
      return;
    }

    const errors: FieldErrors = {};
    const trimmedName = effectiveFullName.trim();
    if (trimmedName.length < 2) {
      errors.fullName = "Nama lengkap wajib diisi (minimal 2 karakter).";
    } else if (trimmedName.length > 120) {
      errors.fullName = "Nama lengkap maksimal 120 karakter.";
    }

    if (dueDate.trim().length === 0) {
      errors.dueDate = "Tanggal pengembalian wajib diisi.";
    } else if (!isValidDueDateWib(dueDate)) {
      errors.dueDate = `Tanggal pengembalian harus antara hari ini dan maksimal ${MAX_BORROW_DAYS} hari ke depan (WIB).`;
    }

    if (notes.trim().length > 500) {
      errors.notes = "Catatan maksimal 500 karakter.";
    }

    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) {
      return;
    }

    setStep("preview");
  };

  const handleConfirmBorrow = async () => {
    if (submittingRef.current || cartEntries.length === 0) {
      return;
    }

    if (!isValidDueDateWib(dueDate)) {
      setFieldErrors((prev) => ({
        ...prev,
        dueDate: `Tanggal pengembalian harus antara hari ini dan maksimal ${MAX_BORROW_DAYS} hari ke depan (WIB).`,
      }));
      setStep("form");
      return;
    }

    submittingRef.current = true;
    setIsSubmitting(true);
    setSubmitError(null);
    setSubmitErrorCode(null);

    const trimmedName = effectiveFullName.trim();
    const trimmedNotes = notes.trim();

    const payload: {
      items: Array<{ itemId: string; quantity: number }>;
      dueDate: string;
      notes?: string;
      fullName?: string;
    } = {
      items: cartEntries.map((entry) => ({
        itemId: entry.itemId,
        quantity: entry.quantity,
      })),
      dueDate,
    };

    if (trimmedNotes.length > 0) {
      payload.notes = trimmedNotes;
    }
    if (trimmedName.length > 0) {
      payload.fullName = trimmedName;
    }

    try {
      const response = await fetch("/api/loans", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(payload),
      });

      let data: Record<string, unknown> = {};
      try {
        data = (await response.json()) as Record<string, unknown>;
      } catch {
        data = {};
      }

      if (!response.ok) {
        const message =
          typeof data.error === "string" && data.error.trim().length > 0
            ? data.error
            : "Tidak dapat memproses peminjaman saat ini. Silakan coba lagi.";
        const code =
          typeof data.code === "string"
            ? data.code
            : response.status === 401
              ? "UNAUTHENTICATED"
              : null;

        setSubmitError(message);
        setSubmitErrorCode(code);

        if (
          code === "INSUFFICIENT_STOCK" ||
          code === "QUOTA_EXCEEDED" ||
          code === "ITEM_NOT_FOUND"
        ) {
          router.refresh();
        }
        return;
      }

      const loanId = typeof data.loanId === "string" ? data.loanId.trim() : "";
      const loanCode =
        typeof data.loanCode === "string" ? data.loanCode.trim() : "";
      if (loanId.length === 0 || loanCode.length === 0) {
        setSubmitError(
          "Respons server tidak lengkap sehingga kode pinjaman belum dapat ditampilkan. Periksa halaman Pengembalian (/kembalikan) sebelum mencoba meminjam ulang agar tidak tercatat ganda.",
        );
        setSubmitErrorCode(null);
        return;
      }

      const returnedDueDate =
        typeof data.dueDate === "string" ? data.dueDate : dueDate;
      const borrowedAt =
        typeof data.borrowedAt === "string" ? data.borrowedAt : "";
      const emailWarning = data.emailWarning === true;
      const emailSkipped = data.emailSkipped === true;

      setSuccessData({
        loanId,
        loanCode,
        dueDate: returnedDueDate,
        borrowedAt,
        emailWarning,
        emailSkipped,
      });
      setReplayKey((current) => current + 1);
      setStep("success");
      clearCart();
      router.refresh();
    } catch {
      setSubmitError(
        "Koneksi bermasalah saat mencatat peminjaman. Periksa jaringan lalu coba lagi.",
      );
      setSubmitErrorCode(null);
    } finally {
      submittingRef.current = false;
      setIsSubmitting(false);
    }
  };

  const titleText =
    step === "form"
      ? "Form Peminjaman"
      : step === "preview"
        ? "Periksa Data Peminjaman"
        : "Peminjaman Berhasil";

  const descriptionText =
    step === "form"
      ? `${totalUnits}/${MAX_ACTIVE_UNITS} unit dipilih (${distinctCount} jenis barang)`
      : step === "preview"
        ? "Apakah data peminjaman di bawah ini sudah benar?"
        : hasRealRack
          ? "Barang siap diambil sesuai lokasi rak di bawah ini."
          : "Peminjamanmu sudah tercatat di sistem.";

  return (
    <Sheet open={open} onOpenChange={handleOpenChange}>
      <SheetContent
        side="bottom"
        showCloseButton={false}
        className="mx-auto max-h-[90dvh] w-full max-w-xl gap-0 overflow-hidden rounded-t-3xl border-t border-border bg-surface p-0 shadow-overlay"
      >
        <div
          aria-hidden="true"
          className="mx-auto mt-2.5 h-1.5 w-10 shrink-0 rounded-full bg-border-strong"
        />

        <SheetHeader className="flex-row items-start justify-between gap-3 border-b border-border px-5 pb-3 pt-3 text-left">
          <div className="min-w-0 flex-1">
            <SheetTitle className="font-heading text-xl font-bold leading-tight text-ink-primary">
              {titleText}
            </SheetTitle>
            <SheetDescription className="mt-0.5 text-xs text-ink-secondary tabular-nums">
              {descriptionText}
            </SheetDescription>
          </div>
          <SheetClose
            render={
              <button
                type="button"
                disabled={isSubmitting}
                aria-label="Tutup form peminjaman"
                className="-mr-2 -mt-1 inline-flex size-11 shrink-0 items-center justify-center rounded-full text-ink-secondary transition-colors hover:bg-surface-subtle hover:text-ink-primary disabled:opacity-50"
              />
            }
          >
            <X aria-hidden="true" className="size-5" />
          </SheetClose>
        </SheetHeader>

        {step === "form" && (
          <form
            key="form"
            onSubmit={handlePreviewSubmit}
            noValidate
            className="flex min-h-0 flex-1 flex-col"
          >
            <div className="flex-1 space-y-5 overflow-y-auto overscroll-contain px-5 py-4">
              {hasOverdue && (
                <div
                  role="alert"
                  className="flex flex-col gap-2 rounded-2xl border border-status-danger-text/30 bg-status-danger-bg p-3.5 text-xs text-status-danger-text"
                >
                  <div className="flex items-start gap-2">
                    <AlertTriangle
                      aria-hidden="true"
                      className="mt-0.5 size-4 shrink-0"
                    />
                    <span className="font-semibold leading-relaxed">
                      Peminjaman baru diblokir karena masih ada barang yang
                      melewati batas waktu.
                    </span>
                  </div>
                  <Link
                    href="/kembalikan"
                    onClick={() => handleOpenChange(false)}
                    className="inline-flex min-h-[44px] w-fit items-center rounded-xl border border-status-danger-text/35 bg-surface px-3.5 font-bold text-status-danger-text transition-colors hover:bg-status-danger-text hover:text-surface"
                  >
                    Ke halaman Kembalikan
                  </Link>
                </div>
              )}

              {submitError && (
                <div
                  role="alert"
                  className="flex items-start gap-2 rounded-xl border border-status-danger-text/25 bg-status-danger-bg px-3.5 py-2.5 text-xs font-medium text-status-danger-text"
                >
                  <AlertCircle
                    aria-hidden="true"
                    className="mt-0.5 size-4 shrink-0"
                  />
                  <span>{submitError}</span>
                </div>
              )}

              {lastError && (
                <div
                  role="alert"
                  className="flex items-start gap-2 rounded-xl border border-status-danger-text/25 bg-status-danger-bg px-3.5 py-2.5 text-xs font-medium text-status-danger-text"
                >
                  <AlertCircle
                    aria-hidden="true"
                    className="mt-0.5 size-4 shrink-0"
                  />
                  <span>{lastError.message}</span>
                </div>
              )}

              <section aria-label="Barang terpilih" className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="font-heading text-sm font-bold text-ink-primary">
                    Barang yang dipinjam
                  </h3>
                  <span className="text-xs font-semibold tabular-nums text-ink-secondary">
                    {totalUnits}/{MAX_ACTIVE_UNITS} unit
                  </span>
                </div>

                <ul className="divide-y divide-border rounded-2xl border border-border bg-surface">
                  {cartEntries.map((entry) => (
                    <li
                      key={entry.itemId}
                      className="flex flex-col gap-2.5 p-3 sm:flex-row sm:items-center sm:gap-3"
                    >
                      <div className="flex min-w-0 flex-1 items-center gap-3">
                        <ItemMedia
                          photoUrl={entry.photoUrl}
                          alt={entry.name}
                          sizes="56px"
                          iconClassName="size-5"
                          className="size-14 shrink-0 rounded-xl border border-border/60"
                        />
                        <div className="min-w-0 flex-1">
                          <p className="line-clamp-2 font-heading text-sm font-bold text-ink-primary">
                            {entry.name}
                          </p>
                          <p className="truncate text-xs text-ink-secondary tabular-nums">
                            {entry.category} · sisa {entry.quantityAvailable}
                          </p>
                        </div>
                      </div>
                      <div className="flex shrink-0 items-center justify-end gap-1.5 sm:justify-start">
                        <button
                          type="button"
                          onClick={() =>
                            handleDecrementEntry(entry.itemId, entry.quantity)
                          }
                          aria-label={`Kurangi jumlah ${entry.name}`}
                          className="inline-flex size-11 items-center justify-center rounded-xl border border-border text-ink-primary transition-colors hover:bg-surface-subtle"
                        >
                          <Minus aria-hidden="true" className="size-4" />
                        </button>
                        <span className="min-w-6 text-center text-sm font-bold tabular-nums text-ink-primary">
                          {entry.quantity}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            addItem({
                              itemId: entry.itemId,
                              name: entry.name,
                              category: entry.category,
                              photoUrl: entry.photoUrl,
                              quantityAvailable: entry.quantityAvailable,
                            })
                          }
                          aria-label={`Tambah jumlah ${entry.name}`}
                          className="inline-flex size-11 items-center justify-center rounded-xl border border-border text-ink-primary transition-colors hover:bg-surface-subtle"
                        >
                          <Plus aria-hidden="true" className="size-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleRemoveEntry(entry.itemId)}
                          aria-label={`Hapus ${entry.name} dari daftar pinjam`}
                          className="inline-flex size-11 items-center justify-center rounded-xl text-ink-secondary transition-colors hover:bg-status-danger-bg hover:text-status-danger-text"
                        >
                          <Trash2 aria-hidden="true" className="size-4" />
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>
              </section>

              <section aria-label="Identitas peminjam" className="space-y-3">
                <h3 className="font-heading text-sm font-bold text-ink-primary">
                  Identitas peminjam
                </h3>

                <div
                  className={cn(
                    "grid grid-cols-1 gap-3",
                    displayNim.length > 0 && "sm:grid-cols-2",
                  )}
                >
                  <div className="space-y-1.5">
                    <Label
                      htmlFor="borrow-email"
                      className="text-xs font-semibold text-ink-secondary"
                    >
                      Email
                    </Label>
                    <Input
                      id="borrow-email"
                      type="email"
                      value={studentEmail ?? ""}
                      readOnly
                      aria-readonly="true"
                      className="min-h-[44px] rounded-xl border-border bg-surface-subtle px-3 text-sm text-ink-secondary"
                    />
                  </div>
                  {displayNim.length > 0 && (
                    <div className="space-y-1.5">
                      <Label
                        htmlFor="borrow-nim"
                        className="text-xs font-semibold text-ink-secondary"
                      >
                        NIM
                      </Label>
                      <Input
                        id="borrow-nim"
                        type="text"
                        value={displayNim}
                        readOnly
                        aria-readonly="true"
                        className="min-h-[44px] rounded-xl border-border bg-surface-subtle px-3 text-sm font-semibold tabular-nums text-ink-secondary"
                      />
                    </div>
                  )}
                </div>

                <div className="space-y-1.5">
                  <Label
                    htmlFor="borrow-full-name"
                    className="text-xs font-semibold text-ink-primary"
                  >
                    Nama lengkap{" "}
                    <span
                      aria-hidden="true"
                      className="text-status-danger-text"
                    >
                      *
                    </span>
                  </Label>
                  <Input
                    id="borrow-full-name"
                    type="text"
                    required
                    maxLength={120}
                    autoComplete="name"
                    value={effectiveFullName}
                    onChange={(event) => {
                      setFullNameDirty(true);
                      setFullName(event.target.value);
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
                        ? "borrow-full-name-error"
                        : isProfileNameMissing
                          ? "borrow-full-name-hint"
                          : undefined
                    }
                    className="min-h-[44px] scroll-mb-6 rounded-xl border-border-strong bg-surface px-3 text-base text-ink-primary md:text-sm"
                  />
                  {fieldErrors.fullName ? (
                    <p
                      id="borrow-full-name-error"
                      role="alert"
                      className="text-xs font-medium text-status-danger-text"
                    >
                      {fieldErrors.fullName}
                    </p>
                  ) : isProfileNameMissing ? (
                    <p
                      id="borrow-full-name-hint"
                      className="text-xs text-ink-muted"
                    >
                      Wajib diisi untuk pertama kali agar tersimpan di profil
                      akunmu.
                    </p>
                  ) : null}
                </div>
              </section>

              <section aria-label="Jadwal pengembalian" className="space-y-2.5">
                <div className="space-y-1.5">
                  <Label
                    htmlFor="borrow-due-date"
                    className="text-xs font-semibold text-ink-primary"
                  >
                    Tanggal pengembalian (WIB){" "}
                    <span
                      aria-hidden="true"
                      className="text-status-danger-text"
                    >
                      *
                    </span>
                  </Label>
                  <Input
                    id="borrow-due-date"
                    type="date"
                    required
                    min={todayWib}
                    max={maxDueDateWib}
                    value={dueDate}
                    onChange={(event) => {
                      setDueDate(event.target.value);
                      if (fieldErrors.dueDate) {
                        setFieldErrors((prev) => ({
                          ...prev,
                          dueDate: undefined,
                        }));
                      }
                    }}
                    aria-invalid={Boolean(fieldErrors.dueDate)}
                    aria-describedby={
                      fieldErrors.dueDate
                        ? "borrow-due-date-error"
                        : "borrow-due-date-hint"
                    }
                    className="min-h-[44px] scroll-mb-6 rounded-xl border-border-strong bg-surface px-3 text-base font-semibold tabular-nums text-ink-primary md:text-sm"
                  />
                  <div
                    role="group"
                    aria-label="Pilihan cepat tanggal pengembalian"
                    className="grid grid-cols-2 gap-2 pt-1 sm:grid-cols-4"
                  >
                    {quickDates.map((option) => {
                      const active = dueDate === option.value;
                      return (
                        <button
                          key={option.value}
                          type="button"
                          aria-pressed={active}
                          onClick={() => {
                            setDueDate(option.value);
                            if (fieldErrors.dueDate) {
                              setFieldErrors((prev) => ({
                                ...prev,
                                dueDate: undefined,
                              }));
                            }
                          }}
                          className={cn(
                            "flex min-h-[44px] flex-col items-center justify-center rounded-xl border px-2 py-1 text-center transition-colors",
                            active
                              ? "border-primary bg-blue-soft text-primary"
                              : "border-border bg-surface text-ink-secondary hover:bg-surface-subtle hover:text-ink-primary",
                          )}
                        >
                          <span className="text-xs font-bold leading-tight">
                            {option.label}
                          </span>
                          <span className="text-[11px] leading-tight tabular-nums">
                            {option.shortDate}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                  {fieldErrors.dueDate ? (
                    <p
                      id="borrow-due-date-error"
                      role="alert"
                      className="text-xs font-medium text-status-danger-text"
                    >
                      {fieldErrors.dueDate}
                    </p>
                  ) : (
                    <p
                      id="borrow-due-date-hint"
                      className="text-xs text-ink-muted tabular-nums"
                    >
                      Batas maksimal {MAX_BORROW_DAYS} hari (sampai{" "}
                      {formatWibDate(maxDueDateWib)}).
                    </p>
                  )}
                </div>

                <div className="space-y-1.5 pt-1">
                  <div className="flex items-center justify-between gap-2">
                    <Label
                      htmlFor="borrow-notes"
                      className="text-xs font-semibold text-ink-primary"
                    >
                      Catatan (opsional)
                    </Label>
                    <span className="text-[11px] tabular-nums text-ink-muted">
                      {notes.length}/500
                    </span>
                  </div>
                  <Textarea
                    id="borrow-notes"
                    maxLength={500}
                    rows={2}
                    value={notes}
                    onChange={(event) => {
                      setNotes(event.target.value);
                      if (fieldErrors.notes) {
                        setFieldErrors((prev) => ({
                          ...prev,
                          notes: undefined,
                        }));
                      }
                    }}
                    placeholder="Misal: dipakai untuk praktikum atau kegiatan kampus"
                    aria-invalid={Boolean(fieldErrors.notes)}
                    aria-describedby={
                      fieldErrors.notes ? "borrow-notes-error" : undefined
                    }
                    className="min-h-[68px] scroll-mb-6 rounded-xl border-border-strong bg-surface px-3 py-2 text-base text-ink-primary md:text-sm"
                  />
                  {fieldErrors.notes && (
                    <p
                      id="borrow-notes-error"
                      role="alert"
                      className="text-xs font-medium text-status-danger-text"
                    >
                      {fieldErrors.notes}
                    </p>
                  )}
                </div>
              </section>
            </div>

            <SheetFooter className="border-t border-border bg-surface px-5 pb-[calc(16px+env(safe-area-inset-bottom))] pt-3">
              <Button
                type="submit"
                disabled={hasOverdue || cartEntries.length === 0}
                className="min-h-[48px] w-full rounded-xl text-sm font-semibold hover:bg-blue-primary-hover"
              >
                Pratinjau Peminjaman
              </Button>
            </SheetFooter>
          </form>
        )}

        {step === "preview" && (
          <>
            <div
              key="preview"
              className="flex-1 space-y-4 overflow-y-auto overscroll-contain px-5 py-4"
            >
              {submitError && (
                <div
                  role="alert"
                  className="flex flex-col gap-2 rounded-2xl border border-status-danger-text/30 bg-status-danger-bg p-3.5 text-xs text-status-danger-text"
                >
                  <div className="flex items-start gap-2">
                    <AlertCircle
                      aria-hidden="true"
                      className="mt-0.5 size-4 shrink-0"
                    />
                    <span className="font-medium leading-relaxed">
                      {submitError}
                    </span>
                  </div>
                  {submitErrorCode === "OVERDUE_BLOCKED" && (
                    <Link
                      href="/kembalikan"
                      onClick={() => handleOpenChange(false)}
                      className="inline-flex min-h-[44px] w-fit items-center rounded-xl border border-status-danger-text/35 bg-surface px-3.5 font-bold text-status-danger-text hover:bg-status-danger-text hover:text-surface"
                    >
                      Ke halaman Kembalikan
                    </Link>
                  )}
                  {submitErrorCode === "UNAUTHENTICATED" && (
                    <Link
                      href="/masuk?next=%2F%3Fcheckout%3D1"
                      onClick={() => handleOpenChange(false)}
                      className="inline-flex min-h-[44px] w-fit items-center rounded-xl border border-status-danger-text/35 bg-surface px-3.5 font-bold text-status-danger-text hover:bg-status-danger-text hover:text-surface"
                    >
                      Masuk kembali
                    </Link>
                  )}
                </div>
              )}

              {cartEntries.length === 0 ? (
                <div
                  role="status"
                  className="rounded-2xl border border-border bg-surface-warm p-4 text-sm text-ink-secondary"
                >
                  Daftar pinjam saat ini kosong. Kembali ke katalog untuk
                  memilih barang.
                </div>
              ) : (
                <section aria-label="Daftar barang yang akan dipinjam">
                  <h3 className="font-heading text-sm font-bold text-ink-primary">
                    Ringkasan barang
                  </h3>
                  <ul className="mt-2 divide-y divide-border rounded-2xl border border-border bg-surface">
                    {cartEntries.map((entry) => (
                      <li
                        key={entry.itemId}
                        className="flex items-center justify-between gap-3 px-4 py-3 text-sm"
                      >
                        <div className="min-w-0">
                          <p className="font-semibold text-ink-primary">
                            {entry.name}
                          </p>
                          <p className="text-xs text-ink-muted">
                            {entry.category}
                          </p>
                        </div>
                        <span className="shrink-0 font-bold tabular-nums text-ink-primary">
                          {entry.quantity} unit
                        </span>
                      </li>
                    ))}
                    <li className="flex items-center justify-between bg-surface-subtle px-4 py-2.5 text-sm font-bold text-ink-primary">
                      <span>Total unit</span>
                      <span className="tabular-nums">{totalUnits} unit</span>
                    </li>
                  </ul>
                </section>
              )}

              <dl className="divide-y divide-border border-y border-border text-sm">
                <div className="flex items-start justify-between gap-4 py-2.5">
                  <dt className="shrink-0 text-ink-secondary">Nama lengkap</dt>
                  <dd className="text-right font-semibold text-ink-primary">
                    {effectiveFullName.trim()}
                  </dd>
                </div>
                {displayNim.length > 0 && (
                  <div className="flex items-start justify-between gap-4 py-2.5">
                    <dt className="shrink-0 text-ink-secondary">NIM</dt>
                    <dd className="text-right font-semibold tabular-nums text-ink-primary">
                      {displayNim}
                    </dd>
                  </div>
                )}
                <div className="flex items-start justify-between gap-4 py-2.5">
                  <dt className="shrink-0 text-ink-secondary">Email</dt>
                  <dd className="break-all text-right font-medium text-ink-primary">
                    {studentEmail ?? ""}
                  </dd>
                </div>
                <div className="flex items-start justify-between gap-4 py-2.5">
                  <dt className="shrink-0 text-ink-secondary">Batas kembali</dt>
                  <dd className="text-right font-bold tabular-nums text-primary">
                    {formatWibDate(dueDate)} (WIB)
                  </dd>
                </div>
                <div className="flex items-start justify-between gap-4 py-2.5">
                  <dt className="shrink-0 text-ink-secondary">Lokasi rak</dt>
                  <dd className="text-right font-medium text-ink-primary">
                    {resolvedRackLocation}
                  </dd>
                </div>
                {notes.trim().length > 0 && (
                  <div className="flex items-start justify-between gap-4 py-2.5">
                    <dt className="shrink-0 text-ink-secondary">Catatan</dt>
                    <dd className="whitespace-pre-line text-right text-ink-primary">
                      {notes.trim()}
                    </dd>
                  </div>
                )}
              </dl>

              <div className="space-y-1.5 rounded-2xl border border-blue-soft-border bg-blue-soft px-4 py-3 text-xs leading-relaxed text-ink-secondary">
                <p className="flex items-start gap-2 font-medium text-ink-primary">
                  <CalendarClock
                    aria-hidden="true"
                    className="mt-0.5 size-4 shrink-0 text-primary"
                  />
                  <span>
                    Pengingat email dikirim pada H-1 (pinjaman 2 hari atau
                    lebih), Hari-H, dan susulan harian jika terlambat.
                  </span>
                </p>
                <p className="pl-6 tabular-nums">
                  Salah pilih atau barang tidak ditemukan di rak? Kamu bisa
                  membatalkan mandiri dalam {CANCEL_WINDOW_MINUTES} menit
                  melalui menu Kembalikan.
                </p>
              </div>
            </div>

            <SheetFooter className="grid grid-cols-1 gap-2 border-t border-border bg-surface px-5 pb-[calc(16px+env(safe-area-inset-bottom))] pt-3 sm:grid-cols-2">
              <Button
                type="button"
                variant="outline"
                disabled={isSubmitting}
                onClick={() => {
                  setSubmitError(null);
                  setSubmitErrorCode(null);
                  setStep("form");
                }}
                className="min-h-[48px] w-full rounded-xl border-border-strong bg-surface text-sm font-semibold text-ink-primary hover:bg-surface-subtle"
              >
                Edit Form
              </Button>
              <Button
                type="button"
                disabled={isSubmitting || cartEntries.length === 0}
                onClick={handleConfirmBorrow}
                className="min-h-[48px] w-full gap-2 rounded-xl text-sm font-semibold hover:bg-blue-primary-hover"
              >
                {isSubmitting && (
                  <Loader2
                    aria-hidden="true"
                    className="size-4 animate-spin"
                  />
                )}
                <span>
                  {isSubmitting ? "Memproses..." : "Konfirmasi Pinjam"}
                </span>
              </Button>
            </SheetFooter>
          </>
        )}

        {step === "success" && successData && (
          <>
            <div
              key="success"
              className="flex-1 space-y-4 overflow-y-auto overscroll-contain px-5 py-5"
            >
              <div className="flex flex-col items-center gap-2">
                <BorrowSuccessIllustration key={replayKey} />
                <button
                  type="button"
                  onClick={() => setReplayKey((current) => current + 1)}
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl px-3 text-xs font-semibold text-ink-secondary transition-colors hover:bg-surface-subtle hover:text-ink-primary"
                >
                  <RotateCcw aria-hidden="true" className="size-3.5" />
                  <span>Putar ulang</span>
                </button>
              </div>

              <div className="rounded-2xl border border-blue-soft-border bg-blue-soft px-4 py-3 text-center">
                <p className="text-xs font-medium text-ink-secondary">
                  Kode transaksi peminjaman
                </p>
                <p className="mt-1 font-heading text-2xl font-extrabold tracking-tight tabular-nums text-primary">
                  {successData.loanCode}
                </p>
              </div>

              {successData.emailSkipped ? (
                <div
                  role="status"
                  className="flex items-start gap-2 rounded-2xl border border-status-warn-text/30 bg-status-warn-bg px-3.5 py-3 text-xs leading-relaxed text-status-warn-text"
                >
                  <AlertTriangle
                    aria-hidden="true"
                    className="mt-0.5 size-4 shrink-0"
                  />
                  <span>
                    Email konfirmasi tidak dikirim pada mode pengembangan
                    (layanan email belum diaktifkan). Simpan kode transaksi di
                    atas sebagai bukti.
                  </span>
                </div>
              ) : successData.emailWarning ? (
                <div
                  role="status"
                  className="flex items-start gap-2 rounded-2xl border border-status-warn-text/30 bg-status-warn-bg px-3.5 py-3 text-xs leading-relaxed text-status-warn-text"
                >
                  <AlertTriangle
                    aria-hidden="true"
                    className="mt-0.5 size-4 shrink-0"
                  />
                  <span>
                    Peminjamanmu sudah tercatat, tetapi email konfirmasi belum
                    berhasil dikirim saat ini. Simpan kode transaksi di atas
                    sebagai bukti.
                  </span>
                </div>
              ) : (
                studentEmail && (
                  <p className="text-center text-xs text-ink-secondary">
                    Konfirmasi peminjaman telah dikirim ke{" "}
                    <span className="font-semibold text-ink-primary">
                      {studentEmail}
                    </span>
                    .
                  </p>
                )
              )}

              <dl className="divide-y divide-border border-y border-border text-sm">
                <div className="flex items-start justify-between gap-4 py-2.5">
                  <dt className="shrink-0 text-ink-secondary">Batas kembali</dt>
                  <dd className="text-right font-bold tabular-nums text-primary">
                    {formatWibDate(successData.dueDate)} (WIB)
                  </dd>
                </div>
                <div className="flex items-start justify-between gap-4 py-2.5">
                  <dt className="shrink-0 text-ink-secondary">Lokasi rak</dt>
                  <dd className="flex items-center justify-end gap-1.5 text-right font-medium text-ink-primary">
                    <MapPin
                      aria-hidden="true"
                      className="size-3.5 shrink-0 text-primary"
                    />
                    <span>{resolvedRackLocation}</span>
                  </dd>
                </div>
              </dl>

              <p className="text-xs leading-relaxed text-ink-secondary">
                Salah pilih atau barang tidak tersedia di rak? Kamu dapat
                membatalkan peminjaman dalam{" "}
                <span className="font-semibold tabular-nums text-ink-primary">
                  {CANCEL_WINDOW_MINUTES} menit
                </span>{" "}
                melalui halaman{" "}
                <Link
                  href="/kembalikan"
                  onClick={() => handleOpenChange(false)}
                  className="font-semibold text-primary underline underline-offset-4 hover:text-blue-primary-hover"
                >
                  Kembalikan
                </Link>
                .
              </p>

              {picContact && (
                <a
                  href={picContact.href}
                  target={picContact.external ? "_blank" : undefined}
                  rel={picContact.external ? "noopener noreferrer" : undefined}
                  className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-border-strong bg-surface px-4 text-sm font-semibold text-ink-primary transition-colors hover:bg-surface-subtle"
                >
                  <span>{picContact.label}</span>
                  {picContact.external && (
                    <ExternalLink aria-hidden="true" className="size-4" />
                  )}
                </a>
              )}
            </div>

            <SheetFooter className="border-t border-border bg-surface px-5 pb-[calc(16px+env(safe-area-inset-bottom))] pt-3">
              <Button
                type="button"
                onClick={() => handleOpenChange(false)}
                className="min-h-[48px] w-full rounded-xl text-sm font-semibold hover:bg-blue-primary-hover"
              >
                Kembali ke Katalog
              </Button>
            </SheetFooter>
          </>
        )}
      </SheetContent>
    </Sheet>
  );
}
