"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  CalendarClock,
  Camera,
  CheckCircle2,
  Clock,
  ExternalLink,
  ImagePlus,
  Loader2,
  MapPin,
  Package,
  RefreshCw,
  RotateCcw,
  Trash2,
} from "lucide-react";
import { ReturnSuccessIllustration } from "@/components/illustrations/EditorialIllustrations";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { hasPicContactConfigured, publicEnv } from "@/lib/config/env";
import {
  CANCEL_WINDOW_MINUTES,
  type ReturnCondition,
} from "@/lib/domain/constants";
import {
  classifyLoanSchedule,
  isValidCalendarDate,
  isWithinCancelWindow,
} from "@/lib/domain/dates";
import { compressImageFile } from "@/lib/images/compress";
import { createBrowserSupabaseClient } from "@/lib/supabase/client";
import { cn } from "@/lib/utils";
import type {
  Loan,
  LoanItem,
  ReturnedLoanItemSummary,
} from "@/types/database";

export interface OpenLoanItemDetail extends LoanItem {
  item: {
    id: string;
    name: string;
    category: string;
    photo_url: string | null;
    location_label: string;
    locker_slot_code: string | null;
  } | null;
}

export interface OpenLoanWithItems extends Loan {
  loan_items: OpenLoanItemDetail[];
}

export interface ReturnManagerProps {
  initialLoans: OpenLoanWithItems[];
  userId: string;
  todayWib: string;
  rackLocation: string | null;
  loadError: string | null;
  initialNowMs?: number;
}

type ReturnStep = "list" | "form" | "preview" | "success";

interface ItemDraft {
  selected: boolean;
  condition: ReturnCondition;
  notes: string;
  photoUrl: string | null;
  photoSizeKb: number | null;
  photoError: string | null;
  uploading: boolean;
}

interface ReturnSuccessState {
  loanId: string;
  loanCode: string;
  loanStatus: "partially_returned" | "completed";
  hasDamaged: boolean;
  returnedItems: ReturnedLoanItemSummary[];
  emailWarning: boolean;
  emailSkipped: boolean;
  picAlertWarning: boolean;
  picAlertSkipped: boolean;
}

const MS_PER_MINUTE = 60_000;
const CANCEL_WINDOW_MS = CANCEL_WINDOW_MINUTES * MS_PER_MINUTE;

const idFullDateFormatter = new Intl.DateTimeFormat("id-ID", {
  timeZone: "Asia/Jakarta",
  weekday: "long",
  day: "numeric",
  month: "long",
  year: "numeric",
});

const idDateTimeFormatter = new Intl.DateTimeFormat("id-ID", {
  timeZone: "Asia/Jakarta",
  day: "numeric",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
});

function formatWibDate(wibDate: string): string {
  if (!isValidCalendarDate(wibDate)) {
    return wibDate;
  }
  const [year, month, day] = wibDate.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day, 0, 0, 0));
  return idFullDateFormatter.format(date);
}

function formatWibDateTime(isoString: string): string {
  const ms = Date.parse(isoString);
  if (Number.isNaN(ms)) {
    return isoString;
  }
  return `${idDateTimeFormatter.format(new Date(ms))} WIB`;
}

function sanitizeHttpUrl(url: string | null | undefined): string | null {
  if (!url) {
    return null;
  }
  const trimmed = url.trim();
  if (!trimmed) {
    return null;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      return null;
    }
    return parsed.toString();
  } catch {
    return null;
  }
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
    const safeUrl = sanitizeHttpUrl(rawUrl);
    if (safeUrl) {
      return {
        href: safeUrl,
        label: "Hubungi PIC",
        external: true,
      };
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

function getCancelRemainingMs(borrowedAtIso: string, nowMs: number): number {
  const borrowedMs = Date.parse(borrowedAtIso);
  if (Number.isNaN(borrowedMs)) {
    return 0;
  }
  return borrowedMs + CANCEL_WINDOW_MS - nowMs;
}

function formatCountdown(remainingMs: number): string {
  const totalSeconds = Math.max(0, Math.ceil(remainingMs / 1000));
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
}

function canCancelLoan(loan: OpenLoanWithItems, nowMs: number): boolean {
  if (loan.status !== "active") {
    return false;
  }
  const hasReturnedItem = loan.loan_items.some(
    (line) => line.return_status === "returned",
  );
  if (hasReturnedItem) {
    return false;
  }
  return (
    isWithinCancelWindow(loan.borrowed_at, new Date(nowMs)) &&
    getCancelRemainingMs(loan.borrowed_at, nowMs) > 0
  );
}

function buildReturnPhotoPath(userId: string, loanId: string, file: File): string {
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
  const safeBase = baseName || "bukti";
  return `${userId}/returns/${loanId}/${Date.now()}-${safeBase}.${ext}`;
}

function createInitialDrafts(loan: OpenLoanWithItems): Record<string, ItemDraft> {
  const drafts: Record<string, ItemDraft> = {};
  for (const line of loan.loan_items) {
    if (line.return_status === "borrowed") {
      drafts[line.id] = {
        selected: true,
        condition: "good",
        notes: "",
        photoUrl: null,
        photoSizeKb: null,
        photoError: null,
        uploading: false,
      };
    }
  }
  return drafts;
}

function ItemThumbnail({
  photoUrl,
  alt,
}: {
  photoUrl: string | null | undefined;
  alt: string;
}) {
  const safeUrl = sanitizeHttpUrl(photoUrl);
  if (!safeUrl) {
    return (
      <div
        aria-hidden="true"
        className="flex size-14 shrink-0 items-center justify-center rounded-xl bg-surface-subtle text-ink-muted"
      >
        <Package className="size-5" />
      </div>
    );
  }
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={safeUrl}
      alt={alt}
      width={56}
      height={56}
      className="size-14 shrink-0 rounded-xl bg-surface-subtle object-cover"
    />
  );
}

function ScheduleBadge({
  loan,
  todayWib,
}: {
  loan: OpenLoanWithItems;
  todayWib: string;
}) {
  const schedule = classifyLoanSchedule(loan.due_date, todayWib);

  if (schedule.status === "overdue") {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full bg-status-danger-bg px-3 py-1 text-xs font-bold tabular-nums text-status-danger-text">
        <AlertTriangle aria-hidden="true" className="size-3.5" />
        Terlambat {Math.abs(schedule.daysDiff)} Hari
      </span>
    );
  }

  if (schedule.status === "due_today") {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full bg-status-warn-bg px-3 py-1 text-xs font-bold text-status-warn-text">
        <CalendarClock aria-hidden="true" className="size-3.5" />
        Jatuh Tempo Hari Ini
      </span>
    );
  }

  if (loan.status === "partially_returned") {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full bg-blue-soft px-3 py-1 text-xs font-bold text-primary">
        <Clock aria-hidden="true" className="size-3.5" />
        Sebagian Dikembalikan
      </span>
    );
  }

  return (
    <span className="inline-flex items-center gap-1.5 rounded-full bg-status-ok-bg px-3 py-1 text-xs font-bold text-status-ok-text">
      <CheckCircle2 aria-hidden="true" className="size-3.5" />
      Aktif
    </span>
  );
}

export function ReturnManager({
  initialLoans,
  userId,
  todayWib,
  rackLocation,
  loadError,
  initialNowMs,
}: ReturnManagerProps) {
  const router = useRouter();
  const [loans, setLoans] = useState<OpenLoanWithItems[]>(initialLoans);
  const [syncedInitialLoans, setSyncedInitialLoans] =
    useState<OpenLoanWithItems[]>(initialLoans);
  if (syncedInitialLoans !== initialLoans) {
    setSyncedInitialLoans(initialLoans);
    setLoans(initialLoans);
  }
  const [step, setStep] = useState<ReturnStep>("list");
  const [selectedLoanId, setSelectedLoanId] = useState<string | null>(null);
  const [drafts, setDrafts] = useState<Record<string, ItemDraft>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [successState, setSuccessState] = useState<ReturnSuccessState | null>(null);
  const [illustKey, setIllustKey] = useState(0);

  const [nowMs, setNowMs] = useState<number>(() => initialNowMs ?? Date.now());
  const [cancelTarget, setCancelTarget] = useState<OpenLoanWithItems | null>(null);
  const [isCancelling, setIsCancelling] = useState(false);
  const [cancelError, setCancelError] = useState<string | null>(null);
  const [listNotice, setListNotice] = useState<string | null>(null);

  const stepHeadingRef = useRef<HTMLHeadingElement | null>(null);
  const prevStepRef = useRef<ReturnStep>("list");
  const picContact = useMemo(() => getSafePicContact(), []);

  const hasCancelableCandidate = useMemo(
    () => loans.some((loan) => canCancelLoan(loan, nowMs)),
    [loans, nowMs],
  );

  useEffect(() => {
    if (!hasCancelableCandidate) {
      return;
    }
    const timerId = window.setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => window.clearInterval(timerId);
  }, [hasCancelableCandidate]);

  useEffect(() => {
    if (prevStepRef.current !== step) {
      prevStepRef.current = step;
      stepHeadingRef.current?.focus({ preventScroll: true });
      if (typeof window !== "undefined") {
        window.scrollTo({ top: 0, behavior: "auto" });
      }
    }
  }, [step]);

  const activeLoan = useMemo(
    () => loans.find((loan) => loan.id === selectedLoanId) ?? null,
    [loans, selectedLoanId],
  );

  const borrowableLines = useMemo(
    () =>
      activeLoan
        ? activeLoan.loan_items.filter((line) => line.return_status === "borrowed")
        : [],
    [activeLoan],
  );

  const selectedEntries = useMemo(
    () =>
      borrowableLines.filter((line) => drafts[line.id]?.selected === true),
    [borrowableLines, drafts],
  );

  const isAnyPhotoUploading = useMemo(
    () => selectedEntries.some((line) => drafts[line.id]?.uploading === true),
    [selectedEntries, drafts],
  );

  const hasDamagedSelection = useMemo(
    () => selectedEntries.some((line) => drafts[line.id]?.condition === "damaged"),
    [selectedEntries, drafts],
  );

  function startReturnFlow(loan: OpenLoanWithItems) {
    setSelectedLoanId(loan.id);
    setDrafts(createInitialDrafts(loan));
    setFormError(null);
    setSubmitError(null);
    setListNotice(null);
    setStep("form");
  }

  function backToList() {
    setStep("list");
    setSelectedLoanId(null);
    setDrafts({});
    setFormError(null);
    setSubmitError(null);
  }

  function updateDraft(
    loanItemId: string,
    updater: (current: ItemDraft) => ItemDraft,
  ) {
    setDrafts((prev) => {
      const current = prev[loanItemId];
      if (!current) {
        return prev;
      }
      return {
        ...prev,
        [loanItemId]: updater(current),
      };
    });
  }

  async function handlePhotoUpload(
    loanId: string,
    loanItemId: string,
    file: File | null,
  ) {
    if (!file) {
      return;
    }

    updateDraft(loanItemId, (current) => ({
      ...current,
      uploading: true,
      photoError: null,
    }));

    try {
      const compressed = await compressImageFile(file);
      const storagePath = buildReturnPhotoPath(userId, loanId, compressed);
      const supabase = createBrowserSupabaseClient();

      const { error: uploadError } = await supabase.storage
        .from("item-photos")
        .upload(storagePath, compressed, {
          contentType: compressed.type,
          upsert: false,
        });

      if (uploadError) {
        throw new Error(
          "Gagal mengunggah foto bukti ke penyimpanan. Periksa koneksi internet kamu lalu coba lagi.",
        );
      }

      const { data: urlData } = supabase.storage
        .from("item-photos")
        .getPublicUrl(storagePath);

      const safePublicUrl = sanitizeHttpUrl(urlData.publicUrl);
      if (!safePublicUrl) {
        throw new Error(
          "Tautan foto bukti tidak valid setelah diunggah. Silakan coba unggah ulang.",
        );
      }

      updateDraft(loanItemId, (current) => ({
        ...current,
        uploading: false,
        photoUrl: safePublicUrl,
        photoSizeKb: Math.max(1, Math.round(compressed.size / 1024)),
        photoError: null,
      }));
    } catch (error) {
      const message =
        error instanceof Error && error.message.trim().length > 0
          ? error.message
          : "Gagal memproses foto bukti. Coba pilih foto JPG, PNG, atau WebP lain.";
      updateDraft(loanItemId, (current) => ({
        ...current,
        uploading: false,
        photoError: message,
      }));
    }
  }

  function handleProceedToPreview() {
    setFormError(null);
    setSubmitError(null);

    if (selectedEntries.length === 0) {
      setFormError("Pilih minimal satu barang yang ingin dikembalikan.");
      return;
    }

    if (isAnyPhotoUploading) {
      setFormError("Tunggu hingga proses unggah foto bukti selesai.");
      return;
    }

    for (const line of selectedEntries) {
      const draft = drafts[line.id];
      if (!draft) {
        continue;
      }
      if (draft.condition === "damaged" && draft.notes.trim().length === 0) {
        const itemLabel = line.item?.name ?? "barang ini";
        setFormError(
          `Catatan kendala wajib diisi untuk "${itemLabel}" karena ditandai rusak atau bermasalah.`,
        );
        return;
      }
    }

    setStep("preview");
  }

  async function handleConfirmReturn() {
    if (!activeLoan || isSubmitting) {
      return;
    }

    setIsSubmitting(true);
    setSubmitError(null);

    try {
      const returnsPayload = selectedEntries.map((line) => {
        const draft = drafts[line.id];
        const trimmedNotes = draft?.notes.trim() ?? "";
        const trimmedPhotoUrl = draft?.photoUrl?.trim() ?? "";
        return {
          loanItemId: line.id,
          condition: draft?.condition ?? "good",
          notes: trimmedNotes.length > 0 ? trimmedNotes : undefined,
          photoUrl: trimmedPhotoUrl.length > 0 ? trimmedPhotoUrl : undefined,
        };
      });

      const response = await fetch(`/api/loans/${activeLoan.id}/return`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ returns: returnsPayload }),
      });

      const data = (await response.json().catch(() => null)) as
        | {
            error?: string;
            loanId?: string;
            loanCode?: string | null;
            loanStatus?: "partially_returned" | "completed";
            hasDamaged?: boolean;
            returnedItems?: ReturnedLoanItemSummary[];
            emailWarning?: boolean;
            emailSkipped?: boolean;
            picAlertWarning?: boolean;
            picAlertSkipped?: boolean;
          }
        | null;

      if (!response.ok || !data?.loanStatus || !Array.isArray(data.returnedItems)) {
        setSubmitError(
          data?.error ??
            "Pengembalian gagal disimpan. Periksa koneksi lalu coba lagi.",
        );
        return;
      }

      const returnedMap = new Map(
        data.returnedItems.map((entry) => [entry.loan_item_id, entry]),
      );

      setLoans((prev) => {
        if (data.loanStatus === "completed") {
          return prev.filter((loan) => loan.id !== activeLoan.id);
        }
        return prev.map((loan) => {
          if (loan.id !== activeLoan.id) {
            return loan;
          }
          return {
            ...loan,
            status: "partially_returned",
            loan_items: loan.loan_items.map((line) => {
              const returned = returnedMap.get(line.id);
              if (!returned) {
                return line;
              }
              return {
                ...line,
                return_status: "returned",
                return_condition: returned.condition,
                return_notes: returned.notes,
                return_photo_url: returned.photo_url,
                returned_at: returned.returned_at,
              };
            }),
          };
        });
      });

      setSuccessState({
        loanId: activeLoan.id,
        loanCode: data.loanCode ?? activeLoan.loan_code,
        loanStatus: data.loanStatus,
        hasDamaged: Boolean(data.hasDamaged),
        returnedItems: data.returnedItems,
        emailWarning: Boolean(data.emailWarning),
        emailSkipped: Boolean(data.emailSkipped),
        picAlertWarning: Boolean(data.picAlertWarning),
        picAlertSkipped: Boolean(data.picAlertSkipped),
      });
      setIllustKey((prev) => prev + 1);
      setStep("success");
      router.refresh();
    } catch {
      setSubmitError(
        "Tidak dapat terhubung ke server untuk mencatat pengembalian. Silakan coba lagi.",
      );
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleConfirmCancel() {
    if (!cancelTarget || isCancelling) {
      return;
    }

    setIsCancelling(true);
    setCancelError(null);

    try {
      const response = await fetch(`/api/loans/${cancelTarget.id}/cancel`, {
        method: "POST",
      });
      const data = (await response.json().catch(() => null)) as
        | { error?: string; loanCode?: string; code?: string }
        | null;

      if (!response.ok) {
        setCancelError(
          data?.error ?? "Gagal membatalkan pinjaman. Silakan coba lagi.",
        );
        if (
          data?.code === "CANCEL_WINDOW_EXPIRED" ||
          data?.code === "LOAN_ALREADY_RETURNED" ||
          data?.code === "LOAN_ALREADY_CANCELLED"
        ) {
          setNowMs(Date.now());
          router.refresh();
        }
        return;
      }

      const cancelledCode = data?.loanCode ?? cancelTarget.loan_code;
      setLoans((prev) => prev.filter((loan) => loan.id !== cancelTarget.id));
      setCancelTarget(null);
      setListNotice(
        `Pinjaman ${cancelledCode} sudah dibatalkan dan stok barang dikembalikan ke rak.`,
      );
      router.refresh();
    } catch {
      setCancelError(
        "Tidak dapat terhubung ke server untuk membatalkan pinjaman. Silakan coba lagi.",
      );
    } finally {
      setIsCancelling(false);
    }
  }

  return (
    <div key={step} className="space-y-5">
      {step === "list" && (
        <>
          <header className="space-y-1.5">
            <h1
              ref={stepHeadingRef}
              tabIndex={-1}
              className="rounded-md font-heading text-2xl font-bold tracking-tight text-ink-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary sm:text-3xl"
            >
              Kembalikan Barang
            </h1>
            <p className="text-sm leading-relaxed text-ink-secondary">
              {rackLocation
                ? `Taruh barang kembali di ${rackLocation}, lalu catat pengembalian di sini.`
                : "Pilih transaksi aktif untuk mengembalikan barang atau membatalkan dalam 15 menit pertama."}
            </p>
          </header>

          {listNotice && (
            <div
              role="status"
              className="flex items-start gap-2.5 rounded-2xl border border-status-ok-text/25 bg-status-ok-bg p-4 text-sm text-status-ok-text"
            >
              <CheckCircle2
                aria-hidden="true"
                className="mt-0.5 size-4 shrink-0"
              />
              <span className="font-medium">{listNotice}</span>
            </div>
          )}

          {loadError ? (
            <section
              role="alert"
              className="rounded-2xl border border-status-danger-text/30 bg-status-danger-bg p-5"
            >
              <div className="flex items-start gap-3">
                <AlertCircle
                  aria-hidden="true"
                  className="mt-0.5 size-5 shrink-0 text-status-danger-text"
                />
                <div className="space-y-3">
                  <h2 className="font-heading text-lg font-bold text-ink-primary">
                    Gagal memuat pinjaman aktif
                  </h2>
                  <p className="text-sm leading-relaxed text-ink-secondary">
                    {loadError}
                  </p>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => router.refresh()}
                    className="min-h-[44px] rounded-xl border-border-strong bg-surface px-4 font-semibold"
                  >
                    <RefreshCw aria-hidden="true" className="size-4" />
                    Coba lagi
                  </Button>
                </div>
              </div>
            </section>
          ) : loans.length === 0 ? (
            <section className="rounded-2xl border border-border bg-surface-warm p-6 text-center sm:p-8">
              <div className="mx-auto flex size-12 items-center justify-center rounded-2xl bg-blue-soft text-primary">
                <Package aria-hidden="true" className="size-6" />
              </div>
              <h2 className="mt-4 font-heading text-xl font-bold text-ink-primary">
                Belum ada pinjaman aktif
              </h2>
              <p className="mx-auto mt-1.5 max-w-md text-sm leading-relaxed text-ink-secondary">
                Saat kamu meminjam barang dari rak, transaksi akan muncul di
                halaman ini untuk pencatatan pengembalian atau pembatalan 15
                menit pertama.
              </p>
              <div className="mt-5">
                <Link
                  href="/"
                  className="inline-flex min-h-[44px] items-center justify-center rounded-xl bg-primary px-5 text-sm font-semibold text-primary-foreground transition-colors hover:bg-blue-primary-hover"
                >
                  Jelajahi katalog
                </Link>
              </div>
            </section>
          ) : (
            <div className="space-y-4">
              {loans.map((loan) => {
                const eligibleForCancel = canCancelLoan(loan, nowMs);
                const remainingMs = eligibleForCancel
                  ? getCancelRemainingMs(loan.borrowed_at, nowMs)
                  : 0;
                const borrowedUnits = loan.loan_items
                  .filter((line) => line.return_status === "borrowed")
                  .reduce((sum, line) => sum + line.quantity, 0);

                return (
                  <article
                    key={loan.id}
                    className="rounded-2xl border border-border bg-surface p-4 sm:p-5"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <h2 className="font-heading text-lg font-bold tabular-nums text-ink-primary">
                            {loan.loan_code}
                          </h2>
                          <span className="text-xs font-medium tabular-nums text-ink-muted">
                            {borrowedUnits} unit belum kembali
                          </span>
                        </div>
                        <p className="text-xs text-ink-secondary">
                          Dipinjam{" "}
                          <span className="tabular-nums">
                            {formatWibDateTime(loan.borrowed_at)}
                          </span>
                        </p>
                      </div>
                      <ScheduleBadge loan={loan} todayWib={todayWib} />
                    </div>

                    <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-ink-secondary">
                      <span>
                        Batas kembali:{" "}
                        <strong className="font-semibold tabular-nums text-ink-primary">
                          {formatWibDate(loan.due_date)}
                        </strong>
                      </span>
                      {rackLocation && (
                        <span className="inline-flex items-center gap-1 text-xs text-ink-muted">
                          <MapPin aria-hidden="true" className="size-3.5" />
                          {rackLocation}
                        </span>
                      )}
                    </div>

                    {loan.notes && (
                      <p className="mt-2 text-xs leading-relaxed text-ink-secondary">
                        Catatan pinjaman: {loan.notes}
                      </p>
                    )}

                    <ul className="mt-4 divide-y divide-border border-t border-border">
                      {loan.loan_items.map((line) => {
                        const isReturned = line.return_status === "returned";
                        const itemName =
                          line.item?.name ?? "Barang tidak tersedia";
                        return (
                          <li
                            key={line.id}
                            className="flex items-center gap-3 py-3 first:pt-3 last:pb-0"
                          >
                            <ItemThumbnail
                              photoUrl={line.item?.photo_url}
                              alt={itemName}
                            />
                            <div className="min-w-0 flex-1">
                              <p className="truncate font-heading text-sm font-semibold text-ink-primary">
                                {itemName}
                              </p>
                              <p className="text-xs text-ink-muted">
                                {line.item?.category ?? "Inventaris"} ·{" "}
                                <span className="tabular-nums">
                                  {line.quantity} unit
                                </span>
                              </p>
                              {isReturned && (
                                <p
                                  className={cn(
                                    "mt-1 text-xs font-semibold",
                                    line.return_condition === "damaged"
                                      ? "text-status-warn-text"
                                      : "text-status-ok-text",
                                  )}
                                >
                                  Sudah dikembalikan (
                                  {line.return_condition === "damaged"
                                    ? "Ada kendala"
                                    : "Baik"}
                                  )
                                </p>
                              )}
                            </div>
                          </li>
                        );
                      })}
                    </ul>

                    <div className="mt-4 flex flex-col gap-2.5 border-t border-border pt-4 sm:flex-row sm:items-center sm:justify-end">
                      {eligibleForCancel && (
                        <Button
                          type="button"
                          variant="outline"
                          onClick={() => {
                            setCancelError(null);
                            setCancelTarget(loan);
                          }}
                          className="min-h-[44px] w-full rounded-xl border-border-strong px-4 font-semibold text-ink-primary sm:w-auto"
                        >
                          <Clock aria-hidden="true" className="size-4" />
                          <span className="tabular-nums">
                            Batalkan ({formatCountdown(remainingMs)})
                          </span>
                        </Button>
                      )}
                      <Button
                        type="button"
                        onClick={() => startReturnFlow(loan)}
                        className="min-h-[44px] w-full rounded-xl bg-primary px-5 font-semibold text-primary-foreground hover:bg-blue-primary-hover sm:w-auto"
                      >
                        Kembalikan barang
                      </Button>
                    </div>
                  </article>
                );
              })}
            </div>
          )}

          {picContact && (
            <section className="flex flex-col gap-3 rounded-2xl border border-border bg-surface p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
              <div className="space-y-0.5">
                <h2 className="font-heading text-base font-bold text-ink-primary">
                  Butuh bantuan soal pengembalian?
                </h2>
                <p className="text-sm text-ink-secondary">
                  Jika barang tidak ditemukan di rak atau mengalami kendala,
                  hubungi PIC pinjam.in.
                </p>
              </div>
              <a
                href={picContact.href}
                target={picContact.external ? "_blank" : undefined}
                rel={picContact.external ? "noopener noreferrer" : undefined}
                className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-2 rounded-xl border border-border-strong bg-surface-subtle px-4 text-sm font-semibold text-ink-primary transition-colors hover:bg-blue-soft hover:text-primary"
              >
                {picContact.label}
                {picContact.external && (
                  <ExternalLink aria-hidden="true" className="size-4" />
                )}
              </a>
            </section>
          )}
        </>
      )}

      {step === "form" && activeLoan && (
        <>
          <div className="space-y-3">
            <Button
              type="button"
              variant="ghost"
              onClick={backToList}
              className="min-h-[44px] -ml-2 rounded-xl px-3 font-semibold text-ink-secondary hover:text-ink-primary"
            >
              <ArrowLeft aria-hidden="true" className="size-4" />
              Kembali ke daftar pinjaman
            </Button>

            <header className="space-y-1">
              <h1
                ref={stepHeadingRef}
                tabIndex={-1}
                className="rounded-md font-heading text-2xl font-bold tracking-tight text-ink-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
              >
                Pengembalian{" "}
                <span className="tabular-nums">{activeLoan.loan_code}</span>
              </h1>
              <p className="text-sm text-ink-secondary">
                Pilih barang yang sudah ditaruh di rak, lalu laporkan kondisinya
                dengan jujur.
              </p>
            </header>
          </div>

          {formError && (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-2xl border border-status-danger-text/30 bg-status-danger-bg p-4 text-sm text-status-danger-text"
            >
              <AlertCircle
                aria-hidden="true"
                className="mt-0.5 size-4 shrink-0"
              />
              <span className="font-medium">{formError}</span>
            </div>
          )}

          <div className="space-y-4">
            {borrowableLines.map((line) => {
              const draft = drafts[line.id];
              if (!draft) {
                return null;
              }
              const itemName = line.item?.name ?? "Barang tidak tersedia";
              const checkboxId = `return-select-${line.id}`;
              const notesId = `return-notes-${line.id}`;
              const photoId = `return-photo-${line.id}`;
              const isDamaged = draft.condition === "damaged";

              return (
                <section
                  key={line.id}
                  className={cn(
                    "rounded-2xl border bg-surface p-4 transition-colors sm:p-5",
                    draft.selected ? "border-primary" : "border-border",
                  )}
                >
                  <div className="flex items-start gap-3">
                    <div className="flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center">
                      <Checkbox
                        id={checkboxId}
                        checked={draft.selected}
                        onCheckedChange={(checked) =>
                          updateDraft(line.id, (current) => ({
                            ...current,
                            selected: Boolean(checked),
                          }))
                        }
                      />
                    </div>
                    <ItemThumbnail
                      photoUrl={line.item?.photo_url}
                      alt={itemName}
                    />
                    <div className="min-w-0 flex-1 pt-0.5">
                      <label
                        htmlFor={checkboxId}
                        className="block font-heading text-base font-bold text-ink-primary"
                      >
                        {itemName}
                      </label>
                      <p className="text-xs text-ink-secondary">
                        {line.item?.category ?? "Inventaris"} ·{" "}
                        <span className="tabular-nums">
                          {line.quantity} unit
                        </span>
                      </p>
                    </div>
                  </div>

                  {draft.selected && (
                    <div className="mt-4 space-y-4 border-t border-border pt-4">
                      <fieldset className="space-y-2">
                        <legend className="text-sm font-semibold text-ink-primary">
                          Kondisi saat dikembalikan
                        </legend>
                        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                          <button
                            type="button"
                            aria-pressed={!isDamaged}
                            onClick={() =>
                              updateDraft(line.id, (current) => ({
                                ...current,
                                condition: "good",
                              }))
                            }
                            className={cn(
                              "flex min-h-[44px] items-center justify-center gap-2 rounded-xl border px-3 py-2.5 text-sm font-semibold transition-colors",
                              !isDamaged
                                ? "border-status-ok-text bg-status-ok-bg text-status-ok-text"
                                : "border-border-strong bg-surface text-ink-secondary hover:bg-surface-subtle",
                            )}
                          >
                            <CheckCircle2 aria-hidden="true" className="size-4" />
                            Baik
                          </button>
                          <button
                            type="button"
                            aria-pressed={isDamaged}
                            onClick={() =>
                              updateDraft(line.id, (current) => ({
                                ...current,
                                condition: "damaged",
                              }))
                            }
                            className={cn(
                              "flex min-h-[44px] items-center justify-center gap-2 rounded-xl border px-3 py-2.5 text-sm font-semibold transition-colors",
                              isDamaged
                                ? "border-status-warn-text bg-status-warn-bg text-status-warn-text"
                                : "border-border-strong bg-surface text-ink-secondary hover:bg-surface-subtle",
                            )}
                          >
                            <AlertTriangle
                              aria-hidden="true"
                              className="size-4"
                            />
                            Ada kendala / kerusakan
                          </button>
                        </div>
                      </fieldset>

                      {isDamaged && (
                        <p className="rounded-xl bg-status-warn-bg px-3.5 py-2.5 text-xs leading-relaxed text-status-warn-text">
                          Barang yang berkendala akan otomatis dikarantina agar
                          tidak dipinjam ulang sebelum diperiksa PIC.
                        </p>
                      )}

                      <div className="space-y-1.5">
                        <Label htmlFor={notesId} className="text-sm font-semibold">
                          {isDamaged
                            ? "Catatan kendala (wajib)"
                            : "Catatan tambahan (opsional)"}
                        </Label>
                        <Textarea
                          id={notesId}
                          value={draft.notes}
                          maxLength={500}
                          required={isDamaged}
                          onChange={(event) =>
                            updateDraft(line.id, (current) => ({
                              ...current,
                              notes: event.target.value,
                            }))
                          }
                          placeholder={
                            isDamaged
                              ? "Jelaskan bagian yang rusak atau kendala yang ditemukan..."
                              : "Tulis catatan singkat jika diperlukan..."
                          }
                          className="min-h-24 rounded-xl border-border-strong bg-surface text-base md:text-sm"
                        />
                        <p className="text-right text-xs tabular-nums text-ink-muted">
                          {draft.notes.length}/500
                        </p>
                      </div>

                      <div className="space-y-2">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-sm font-semibold text-ink-primary">
                            Foto bukti (opsional)
                          </span>
                          <span className="text-xs text-ink-muted">
                            JPG, PNG, atau WebP
                          </span>
                        </div>

                        <div className="flex flex-wrap items-center gap-2.5">
                          <input
                            id={photoId}
                            type="file"
                            accept="image/jpeg,image/png,image/webp"
                            disabled={draft.uploading}
                            onChange={(event) => {
                              const file = event.target.files?.[0] ?? null;
                              void handlePhotoUpload(activeLoan.id, line.id, file);
                              event.target.value = "";
                            }}
                            className="sr-only peer"
                          />
                          <label
                            htmlFor={photoId}
                            className={cn(
                              "inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-border-strong bg-surface-subtle px-4 text-sm font-semibold text-ink-primary transition-colors hover:bg-blue-soft hover:text-primary peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-primary",
                              draft.uploading && "opacity-60 pointer-events-none",
                            )}
                          >
                            {draft.uploading ? (
                              <>
                                <Loader2
                                  aria-hidden="true"
                                  className="size-4 animate-spin"
                                />
                                Mengompresi &amp; mengunggah...
                              </>
                            ) : draft.photoUrl ? (
                              <>
                                <Camera aria-hidden="true" className="size-4" />
                                Ganti foto
                              </>
                            ) : (
                              <>
                                <ImagePlus
                                  aria-hidden="true"
                                  className="size-4"
                                />
                                Unggah foto bukti
                              </>
                            )}
                          </label>

                          {draft.photoUrl && !draft.uploading && (
                            <Button
                              type="button"
                              variant="outline"
                              onClick={() =>
                                updateDraft(line.id, (current) => ({
                                  ...current,
                                  photoUrl: null,
                                  photoSizeKb: null,
                                  photoError: null,
                                }))
                              }
                              className="min-h-[44px] rounded-xl border-border-strong px-3 font-semibold text-ink-secondary"
                            >
                              <Trash2 aria-hidden="true" className="size-4" />
                              Hapus foto
                            </Button>
                          )}
                        </div>

                        {draft.photoError && (
                          <p
                            role="alert"
                            className="text-xs font-medium text-status-danger-text"
                          >
                            {draft.photoError}
                          </p>
                        )}

                        {draft.photoUrl && (
                          <div className="pt-1">
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img
                              src={draft.photoUrl}
                              alt={`Foto bukti pengembalian ${itemName}`}
                              width={320}
                              height={240}
                              className="aspect-[4/3] w-full max-w-[240px] rounded-xl border border-border bg-surface-subtle object-cover"
                            />
                            {draft.photoSizeKb !== null && (
                              <p className="mt-1 text-xs tabular-nums text-ink-muted">
                                Foto terunggah ({draft.photoSizeKb} KB setelah
                                kompresi)
                              </p>
                            )}
                          </div>
                        )}
                      </div>
                    </div>
                  )}
                </section>
              );
            })}
          </div>

          <div className="flex flex-col-reverse gap-2.5 pt-2 sm:flex-row sm:justify-end">
            <Button
              type="button"
              variant="outline"
              onClick={backToList}
              className="min-h-[44px] rounded-xl border-border-strong px-5 font-semibold"
            >
              Batal
            </Button>
            <Button
              type="button"
              disabled={isAnyPhotoUploading}
              onClick={handleProceedToPreview}
              className="min-h-[44px] rounded-xl bg-primary px-6 font-semibold text-primary-foreground hover:bg-blue-primary-hover"
            >
              Periksa ringkasan
            </Button>
          </div>
        </>
      )}

      {step === "preview" && activeLoan && (
        <>
          <div className="space-y-3">
            <Button
              type="button"
              variant="ghost"
              disabled={isSubmitting}
              onClick={() => {
                setSubmitError(null);
                setStep("form");
              }}
              className="min-h-[44px] -ml-2 rounded-xl px-3 font-semibold text-ink-secondary hover:text-ink-primary"
            >
              <ArrowLeft aria-hidden="true" className="size-4" />
              Edit pilihan pengembalian
            </Button>

            <header className="space-y-1">
              <h1
                ref={stepHeadingRef}
                tabIndex={-1}
                className="rounded-md font-heading text-2xl font-bold tracking-tight text-ink-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
              >
                Konfirmasi Pengembalian
              </h1>
              <p className="text-sm text-ink-secondary">
                Pastikan barang yang dipilih untuk transaksi{" "}
                <strong className="font-semibold tabular-nums text-ink-primary">
                  {activeLoan.loan_code}
                </strong>{" "}
                sudah benar dan sudah berada di rak.
              </p>
            </header>
          </div>

          {submitError && (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-2xl border border-status-danger-text/30 bg-status-danger-bg p-4 text-sm text-status-danger-text"
            >
              <AlertCircle
                aria-hidden="true"
                className="mt-0.5 size-4 shrink-0"
              />
              <span className="font-medium">{submitError}</span>
            </div>
          )}

          {hasDamagedSelection && (
            <div className="flex items-start gap-2.5 rounded-2xl bg-status-warn-bg p-4 text-sm text-status-warn-text">
              <AlertTriangle
                aria-hidden="true"
                className="mt-0.5 size-4 shrink-0"
              />
              <p>
                Ada barang yang ditandai berkendala. Unit tersebut akan masuk
                karantina dan laporan akan diteruskan ke PIC pinjam.in.
              </p>
            </div>
          )}

          {selectedEntries.length < borrowableLines.length && (
            <p className="rounded-2xl bg-blue-soft p-4 text-sm text-primary">
              Ini adalah pengembalian sebagian. Barang yang tidak dicentang
              tetap tercatat sebagai pinjaman aktif hingga kamu mengembalikannya.
            </p>
          )}

          <section className="rounded-2xl border border-border bg-surface p-4 sm:p-5">
            <ul className="divide-y divide-border">
              {selectedEntries.map((line) => {
                const draft = drafts[line.id];
                if (!draft) {
                  return null;
                }
                const itemName = line.item?.name ?? "Barang tidak tersedia";
                const isDamaged = draft.condition === "damaged";

                return (
                  <li key={line.id} className="space-y-3 py-4 first:pt-0 last:pb-0">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="flex items-center gap-3">
                        <ItemThumbnail
                          photoUrl={line.item?.photo_url}
                          alt={itemName}
                        />
                        <div>
                          <p className="font-heading text-base font-bold text-ink-primary">
                            {itemName}
                          </p>
                          <p className="text-xs tabular-nums text-ink-secondary">
                            {line.quantity} unit
                          </p>
                        </div>
                      </div>
                      <span
                        className={cn(
                          "inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold",
                          isDamaged
                            ? "bg-status-warn-bg text-status-warn-text"
                            : "bg-status-ok-bg text-status-ok-text",
                        )}
                      >
                        {isDamaged ? (
                          <AlertTriangle aria-hidden="true" className="size-3.5" />
                        ) : (
                          <CheckCircle2 aria-hidden="true" className="size-3.5" />
                        )}
                        {isDamaged ? "Ada kendala / kerusakan" : "Baik"}
                      </span>
                    </div>

                    {draft.notes.trim().length > 0 && (
                      <p className="text-sm leading-relaxed text-ink-secondary">
                        Catatan: {draft.notes.trim()}
                      </p>
                    )}

                    {draft.photoUrl && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={draft.photoUrl}
                        alt={`Foto bukti ${itemName}`}
                        width={240}
                        height={180}
                        className="aspect-[4/3] w-full max-w-[200px] rounded-xl border border-border bg-surface-subtle object-cover"
                      />
                    )}
                  </li>
                );
              })}
            </ul>
          </section>

          <div className="flex flex-col-reverse gap-2.5 pt-2 sm:flex-row sm:justify-end">
            <Button
              type="button"
              variant="outline"
              disabled={isSubmitting}
              onClick={() => {
                setSubmitError(null);
                setStep("form");
              }}
              className="min-h-[44px] rounded-xl border-border-strong px-5 font-semibold"
            >
              Edit
            </Button>
            <Button
              type="button"
              disabled={isSubmitting}
              onClick={() => void handleConfirmReturn()}
              className="min-h-[44px] rounded-xl bg-primary px-6 font-semibold text-primary-foreground hover:bg-blue-primary-hover"
            >
              {isSubmitting ? (
                <>
                  <Loader2 aria-hidden="true" className="size-4 animate-spin" />
                  Menyimpan...
                </>
              ) : (
                "Konfirmasi Pengembalian"
              )}
            </Button>
          </div>
        </>
      )}

      {step === "success" && successState && (
        <section className="mx-auto max-w-xl rounded-2xl border border-border bg-surface p-6 text-center sm:p-8">
          <div className="mx-auto flex flex-col items-center gap-3">
            <ReturnSuccessIllustration
              key={`${successState.loanId}-${illustKey}`}
              damaged={successState.hasDamaged}
            />
            <Button
              type="button"
              variant="ghost"
              onClick={() => setIllustKey((prev) => prev + 1)}
              className="min-h-[44px] rounded-xl px-3 text-xs font-semibold text-ink-secondary hover:text-ink-primary"
            >
              <RotateCcw aria-hidden="true" className="size-3.5" />
              Putar ulang
            </Button>
          </div>

          <h1
            ref={stepHeadingRef}
            tabIndex={-1}
            className="mt-2 rounded-md font-heading text-2xl font-bold text-ink-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
          >
            {successState.hasDamaged
              ? "Pengembalian dicatat dan ditandai karantina"
              : successState.loanStatus === "completed"
                ? "Seluruh barang berhasil dikembalikan"
                : "Pengembalian sebagian berhasil dicatat"}
          </h1>
          <p className="mt-2 text-sm text-ink-secondary">
            Kode transaksi:{" "}
            <strong className="font-semibold tabular-nums text-ink-primary">
              {successState.loanCode}
            </strong>
          </p>

          <ul className="mt-5 divide-y divide-border rounded-xl border border-border bg-bg-canvas px-4 text-left">
            {successState.returnedItems.map((item) => (
              <li
                key={item.loan_item_id}
                className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm"
              >
                <span className="font-semibold text-ink-primary">
                  {item.item_name}{" "}
                  <span className="font-normal tabular-nums text-ink-secondary">
                    ({item.quantity} unit)
                  </span>
                </span>
                <span
                  className={cn(
                    "text-xs font-bold",
                    item.condition === "damaged"
                      ? "text-status-warn-text"
                      : "text-status-ok-text",
                  )}
                >
                  {item.condition === "damaged"
                    ? "Karantina (kendala)"
                    : "Baik"}
                </span>
              </li>
            ))}
          </ul>

          <div className="mt-5 space-y-2.5 text-left">
            {successState.emailSkipped ? (
              <div className="rounded-xl bg-status-warn-bg p-3.5 text-xs leading-relaxed text-status-warn-text">
                Email tanda terima tidak dikirim di lingkungan pengembangan ini
                karena layanan email belum dikonfigurasi. Simpan kode transaksi{" "}
                <span className="font-bold tabular-nums">
                  {successState.loanCode}
                </span>{" "}
                sebagai bukti.
              </div>
            ) : successState.emailWarning ? (
              <div className="rounded-xl bg-status-warn-bg p-3.5 text-xs leading-relaxed text-status-warn-text">
                Pengembalian berhasil disimpan, tetapi email tanda terima gagal
                dikirim. Simpan kode transaksi{" "}
                <span className="font-bold tabular-nums">
                  {successState.loanCode}
                </span>{" "}
                sebagai bukti.
              </div>
            ) : (
              <div className="rounded-xl bg-status-ok-bg p-3.5 text-xs leading-relaxed text-status-ok-text">
                Tanda terima pengembalian sudah dikirim ke email kampus kamu.
              </div>
            )}

            {successState.hasDamaged &&
              (successState.picAlertSkipped ? (
                <div className="rounded-xl bg-status-warn-bg p-3.5 text-xs leading-relaxed text-status-warn-text">
                  Notifikasi email ke PIC dilewati di lingkungan pengembangan
                  ini. Hubungi PIC secara langsung bila kondisi barang mendesak.
                </div>
              ) : successState.picAlertWarning ? (
                <div className="rounded-xl bg-status-warn-bg p-3.5 text-xs leading-relaxed text-status-warn-text">
                  Barang sudah dikarantina di sistem, tetapi email laporan ke
                  PIC belum terkirim. Mohon beri tahu PIC secara langsung.
                </div>
              ) : (
                <div className="rounded-xl bg-blue-soft p-3.5 text-xs leading-relaxed text-primary">
                  Laporan kendala dan foto bukti (jika ada) sudah diteruskan ke
                  PIC untuk pemeriksaan.
                </div>
              ))}
          </div>

          <div className="mt-6 flex flex-col gap-2.5 sm:flex-row sm:justify-center">
            {successState.hasDamaged && picContact && (
              <a
                href={picContact.href}
                target={picContact.external ? "_blank" : undefined}
                rel={picContact.external ? "noopener noreferrer" : undefined}
                className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-border-strong bg-surface px-4 text-sm font-semibold text-ink-primary transition-colors hover:bg-surface-subtle"
              >
                {picContact.label}
                {picContact.external && (
                  <ExternalLink aria-hidden="true" className="size-4" />
                )}
              </a>
            )}
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                setSuccessState(null);
                backToList();
              }}
              className="min-h-[44px] rounded-xl border-border-strong px-5 font-semibold"
            >
              Kembali ke daftar pinjaman
            </Button>
            <Link
              href="/"
              className="inline-flex min-h-[44px] items-center justify-center rounded-xl bg-primary px-5 text-sm font-semibold text-primary-foreground transition-colors hover:bg-blue-primary-hover"
            >
              Buka Katalog
            </Link>
          </div>
        </section>
      )}

      <Dialog
        open={cancelTarget !== null}
        onOpenChange={(open) => {
          if (!open && !isCancelling) {
            setCancelTarget(null);
            setCancelError(null);
          }
        }}
      >
        <DialogContent className="rounded-2xl border border-border bg-surface p-5 sm:max-w-md">
          <DialogHeader className="space-y-2">
            <DialogTitle className="font-heading text-lg font-bold text-ink-primary">
              Batalkan pinjaman{" "}
              <span className="tabular-nums">{cancelTarget?.loan_code}</span>?
            </DialogTitle>
            <DialogDescription className="text-sm leading-relaxed text-ink-secondary">
              Pastikan kamu belum membawa barang keluar dari rak. Stok barang
              akan dikembalikan otomatis agar mahasiswa lain bisa meminjamnya.
            </DialogDescription>
          </DialogHeader>

          {cancelError && (
            <div
              role="alert"
              className="rounded-xl border border-status-danger-text/30 bg-status-danger-bg p-3 text-xs font-medium text-status-danger-text"
            >
              {cancelError}
            </div>
          )}

          <DialogFooter className="mx-0 mb-0 mt-2 flex flex-col-reverse gap-2 border-0 bg-transparent p-0 sm:flex-row sm:justify-end">
            <Button
              type="button"
              variant="outline"
              disabled={isCancelling}
              onClick={() => {
                setCancelTarget(null);
                setCancelError(null);
              }}
              className="min-h-[44px] rounded-xl border-border-strong px-4 font-semibold"
            >
              Tidak jadi
            </Button>
            <Button
              type="button"
              variant="destructive"
              disabled={isCancelling}
              onClick={() => void handleConfirmCancel()}
              className="min-h-[44px] rounded-xl px-4 font-semibold"
            >
              {isCancelling ? (
                <>
                  <Loader2 aria-hidden="true" className="size-4 animate-spin" />
                  Membatalkan...
                </>
              ) : (
                "Ya, batalkan pinjaman"
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
