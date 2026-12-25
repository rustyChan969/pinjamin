"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { m } from "motion/react";
import { toast } from "sonner";
import { ItemMedia } from "@/components/catalog/ItemCard";
import {
  AlertCircleIcon,
  AlertTriangleIcon,
  BackArrowIcon,
  CalendarClockIcon,
  CameraIcon,
  CheckCircleIcon,
  ClockIcon,
  ExternalLinkIcon,
  ImageAddIcon,
  PinLocationIcon,
  RefreshIcon,
  SpinnerIcon,
  TrashIcon,
} from "@/components/icons";
import {
  EmptyLoansIllustration,
  ReturnSuccessIllustration,
} from "@/components/illustrations/EditorialIllustrations";
import { useNavBadge } from "@/components/layout/NavBadgeProvider";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { CopyCodeCard } from "@/components/ui/copy-code-card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { StepProgress } from "@/components/ui/step-progress";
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
const RETURN_STEPS = ["Isi Data", "Periksa", "Selesai"] as const;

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
        <AlertTriangleIcon className="size-3.5" />
        Terlambat {Math.abs(schedule.daysDiff)} Hari
      </span>
    );
  }

  if (schedule.status === "due_today") {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full bg-status-warn-bg px-3 py-1 text-xs font-bold text-status-warn-text">
        <CalendarClockIcon className="size-3.5" />
        Jatuh Tempo Hari Ini
      </span>
    );
  }

  if (loan.status === "partially_returned") {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full bg-blue-soft px-3 py-1 text-xs font-bold text-primary">
        <ClockIcon className="size-3.5" />
        Sebagian Dikembalikan
      </span>
    );
  }

  return (
    <span className="inline-flex items-center gap-1.5 rounded-full bg-status-ok-bg px-3 py-1 text-xs font-bold text-status-ok-text">
      <CheckCircleIcon active className="size-3.5" />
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
  const { setNavBadge } = useNavBadge();
  const [loans, setLoans] = useState<OpenLoanWithItems[]>(initialLoans);
  const [syncedInitialLoans, setSyncedInitialLoans] =
    useState<OpenLoanWithItems[]>(initialLoans);
  if (syncedInitialLoans !== initialLoans) {
    setSyncedInitialLoans(initialLoans);
    setLoans(initialLoans);
  }

  useEffect(() => {
    setNavBadge({
      activeLoansCount: loans.length,
      hasOverdue: loans.some((loan) => loan.due_date < todayWib),
    });
  }, [loans, todayWib, setNavBadge]);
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
      const noticeMessage = `Pinjaman ${cancelledCode} sudah dibatalkan dan stok barang dikembalikan ke rak.`;
      setListNotice(noticeMessage);
      toast.success(`Pinjaman ${cancelledCode} dibatalkan`);
      router.refresh();
    } catch {
      setCancelError(
        "Tidak dapat terhubung ke server untuk membatalkan pinjaman. Silakan coba lagi.",
      );
    } finally {
      setIsCancelling(false);
    }
  }

  const stepIndex = step === "form" ? 0 : step === "preview" ? 1 : 2;

  return (
    <div className="space-y-5">
      {step === "list" && (
        <m.div
          key="list"
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
          className="space-y-5"
        >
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
              <CheckCircleIcon active className="mt-0.5 size-4 shrink-0" />
              <span className="font-medium">{listNotice}</span>
            </div>
          )}

          {loadError ? (
            <section
              role="alert"
              className="rounded-2xl border border-status-danger-text/30 bg-status-danger-bg p-5"
            >
              <div className="flex items-start gap-3">
                <AlertCircleIcon className="mt-0.5 size-5 shrink-0 text-status-danger-text" />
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
                    <RefreshIcon className="size-4" />
                    Coba lagi
                  </Button>
                </div>
              </div>
            </section>
          ) : loans.length === 0 ? (
            <section className="rounded-2xl border border-border bg-surface-warm p-6 text-center sm:p-8">
              <div className="mx-auto flex justify-center">
                <EmptyLoansIllustration />
              </div>
              <h2 className="mt-4 font-heading text-xl font-bold text-ink-primary">
                Tidak ada pinjaman aktif
              </h2>
              <p className="mx-auto mt-1.5 max-w-md text-sm leading-relaxed text-ink-secondary">
                Semua tanggungan beres. Barang yang sedang kamu pinjam akan
                muncul di sini untuk dicatat pengembaliannya.
              </p>
              <div className="mt-5">
                <Link
                  href="/"
                  className="inline-flex min-h-[44px] items-center justify-center rounded-xl bg-primary px-5 text-sm font-semibold text-primary-foreground transition-colors hover:bg-blue-primary-hover"
                >
                  Lihat barang di katalog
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
                          <span className="rounded-full bg-surface-subtle px-2.5 py-0.5 text-xs font-semibold tabular-nums text-ink-secondary">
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
                          <PinLocationIcon className="size-3.5 text-primary" />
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
                        const itemCategory = line.item?.category ?? "Lainnya";
                        return (
                          <li
                            key={line.id}
                            className="flex items-center gap-3 py-3 first:pt-3 last:pb-0"
                          >
                            <ItemMedia
                              photoUrl={line.item?.photo_url ?? null}
                              alt={itemName}
                              category={itemCategory}
                              sizes="56px"
                              compactFallback
                              className="size-14 shrink-0 rounded-xl border border-border/60"
                            />
                            <div className="min-w-0 flex-1">
                              <p className="truncate font-heading text-sm font-semibold text-ink-primary">
                                {itemName}
                              </p>
                              <p className="text-xs text-ink-muted">
                                {itemCategory} (
                                <span className="tabular-nums">
                                  {line.quantity} unit
                                </span>
                                )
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
                          <ClockIcon className="size-4" />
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
                  <ExternalLinkIcon className="size-4" />
                )}
              </a>
            </section>
          )}
        </m.div>
      )}

      {step === "form" && activeLoan && (
        <m.div
          key="form"
          initial={{ opacity: 0, x: 10 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
          className="mx-auto max-w-2xl space-y-5"
        >
          <div className="space-y-3">
            <Button
              type="button"
              variant="ghost"
              onClick={backToList}
              className="-ml-2 min-h-[44px] rounded-xl px-3 font-semibold text-ink-secondary hover:text-ink-primary"
            >
              <BackArrowIcon className="size-4" />
              Kembali ke daftar pinjaman
            </Button>

            <StepProgress steps={RETURN_STEPS} currentStep={stepIndex} />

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
              <AlertCircleIcon className="mt-0.5 size-4 shrink-0" />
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
              const itemCategory = line.item?.category ?? "Lainnya";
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
                    <ItemMedia
                      photoUrl={line.item?.photo_url ?? null}
                      alt={itemName}
                      category={itemCategory}
                      sizes="56px"
                      compactFallback
                      className="size-14 shrink-0 rounded-xl border border-border/60"
                    />
                    <div className="min-w-0 flex-1 pt-0.5">
                      <label
                        htmlFor={checkboxId}
                        className="block font-heading text-base font-bold text-ink-primary"
                      >
                        {itemName}
                      </label>
                      <p className="text-xs text-ink-secondary">
                        {itemCategory} (
                        <span className="tabular-nums">
                          {line.quantity} unit
                        </span>
                        )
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
                              "flex min-h-[52px] items-center justify-between gap-2.5 rounded-2xl border px-3.5 py-2.5 text-left transition-colors",
                              !isDamaged
                                ? "border-status-ok-text/40 bg-status-ok-bg text-status-ok-text"
                                : "border-transparent bg-surface-subtle text-ink-secondary hover:bg-border/45 hover:text-ink-primary",
                            )}
                          >
                            <span className="flex items-center gap-2.5">
                              <CheckCircleIcon active={!isDamaged} className="size-4 shrink-0" />
                              <span className="text-sm font-semibold">Baik</span>
                            </span>
                            <span
                              aria-hidden="true"
                              className={cn(
                                "flex size-4 shrink-0 items-center justify-center rounded-full border",
                                !isDamaged
                                  ? "border-status-ok-text bg-status-ok-text"
                                  : "border-border-strong bg-surface",
                              )}
                            >
                              {!isDamaged && (
                                <span className="size-1.5 rounded-full bg-surface" />
                              )}
                            </span>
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
                              "flex min-h-[52px] items-center justify-between gap-2.5 rounded-2xl border px-3.5 py-2.5 text-left transition-colors",
                              isDamaged
                                ? "border-status-warn-text/40 bg-status-warn-bg text-status-warn-text"
                                : "border-transparent bg-surface-subtle text-ink-secondary hover:bg-border/45 hover:text-ink-primary",
                            )}
                          >
                            <span className="flex items-center gap-2.5">
                              <AlertTriangleIcon className="size-4 shrink-0" />
                              <span className="text-sm font-semibold">
                                Ada kendala / rusak
                              </span>
                            </span>
                            <span
                              aria-hidden="true"
                              className={cn(
                                "flex size-4 shrink-0 items-center justify-center rounded-full border",
                                isDamaged
                                  ? "border-status-warn-text bg-status-warn-text"
                                  : "border-border-strong bg-surface",
                              )}
                            >
                              {isDamaged && (
                                <span className="size-1.5 rounded-full bg-surface" />
                              )}
                            </span>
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
                            className="peer sr-only"
                          />
                          <label
                            htmlFor={photoId}
                            className={cn(
                              "inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-border-strong bg-surface-subtle px-4 text-sm font-semibold text-ink-primary transition-colors hover:bg-blue-soft hover:text-primary peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-primary",
                              draft.uploading && "pointer-events-none opacity-60",
                            )}
                          >
                            {draft.uploading ? (
                              <>
                                <SpinnerIcon className="size-4 animate-spin" />
                                Mengompresi &amp; mengunggah...
                              </>
                            ) : draft.photoUrl ? (
                              <>
                                <CameraIcon className="size-4" />
                                Ganti foto
                              </>
                            ) : (
                              <>
                                <ImageAddIcon className="size-4" />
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
                              <TrashIcon className="size-4" />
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
                            <ItemMedia
                              photoUrl={draft.photoUrl}
                              alt={`Foto bukti pengembalian ${itemName}`}
                              category={itemCategory}
                              sizes="240px"
                              className="aspect-[4/3] w-full max-w-[240px] rounded-xl border border-border"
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
              Lanjut Periksa
            </Button>
          </div>
        </m.div>
      )}

      {step === "preview" && activeLoan && (
        <m.div
          key="preview"
          initial={{ opacity: 0, x: 12 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
          className="mx-auto max-w-2xl space-y-5"
        >
          <div className="space-y-3">
            <Button
              type="button"
              variant="ghost"
              disabled={isSubmitting}
              onClick={() => {
                setSubmitError(null);
                setStep("form");
              }}
              className="-ml-2 min-h-[44px] rounded-xl px-3 font-semibold text-ink-secondary hover:text-ink-primary"
            >
              <BackArrowIcon className="size-4" />
              Edit pilihan pengembalian
            </Button>

            <StepProgress steps={RETURN_STEPS} currentStep={stepIndex} />

            <header className="space-y-1">
              <h1
                ref={stepHeadingRef}
                tabIndex={-1}
                className="rounded-md font-heading text-2xl font-bold tracking-tight text-ink-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
              >
                Periksa Pengembalian
              </h1>
              <p className="text-sm text-ink-secondary">
                Pastikan barang untuk transaksi{" "}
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
              <AlertCircleIcon className="mt-0.5 size-4 shrink-0" />
              <span className="font-medium">{submitError}</span>
            </div>
          )}

          {hasDamagedSelection && (
            <div className="flex items-start gap-2.5 rounded-2xl bg-status-warn-bg p-4 text-sm text-status-warn-text">
              <AlertTriangleIcon className="mt-0.5 size-4 shrink-0" />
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
                const itemCategory = line.item?.category ?? "Lainnya";
                const isDamaged = draft.condition === "damaged";

                return (
                  <li key={line.id} className="space-y-3 py-4 first:pt-0 last:pb-0">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="flex items-center gap-3">
                        <ItemMedia
                          photoUrl={line.item?.photo_url ?? null}
                          alt={itemName}
                          category={itemCategory}
                          sizes="56px"
                          compactFallback
                          className="size-14 shrink-0 rounded-xl border border-border/60"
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
                          <AlertTriangleIcon className="size-3.5" />
                        ) : (
                          <CheckCircleIcon active className="size-3.5" />
                        )}
                        {isDamaged ? "Ada kendala / rusak" : "Baik"}
                      </span>
                    </div>

                    {draft.notes.trim().length > 0 && (
                      <p className="text-sm leading-relaxed text-ink-secondary">
                        Catatan: {draft.notes.trim()}
                      </p>
                    )}

                    {draft.photoUrl && (
                      <ItemMedia
                        photoUrl={draft.photoUrl}
                        alt={`Foto bukti ${itemName}`}
                        category={itemCategory}
                        sizes="200px"
                        className="aspect-[4/3] w-full max-w-[200px] rounded-xl border border-border"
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
                  <SpinnerIcon className="size-4 animate-spin" />
                  Menyimpan...
                </>
              ) : (
                "Konfirmasi Pengembalian"
              )}
            </Button>
          </div>
        </m.div>
      )}

      {step === "success" && successState && (
        <m.section
          key="success"
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
          className="mx-auto max-w-xl space-y-5 rounded-2xl border border-border bg-surface p-6 text-center sm:p-8"
        >
          <StepProgress steps={RETURN_STEPS} currentStep={2} />

          <div className="flex justify-center pt-1">
            <button
              type="button"
              onClick={() => setIllustKey((prev) => prev + 1)}
              aria-label="Putar ulang animasi ilustrasi pengembalian"
              className="rounded-2xl transition-transform active:scale-[0.98]"
            >
              <ReturnSuccessIllustration
                key={`${successState.loanId}-${illustKey}`}
                damaged={successState.hasDamaged}
              />
            </button>
          </div>

          <h1
            ref={stepHeadingRef}
            tabIndex={-1}
            className="rounded-md font-heading text-2xl font-bold text-ink-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
          >
            {successState.hasDamaged
              ? "Pengembalian dicatat dan masuk karantina"
              : successState.loanStatus === "completed"
                ? "Seluruh barang berhasil dikembalikan"
                : "Pengembalian sebagian berhasil dicatat"}
          </h1>

          <CopyCodeCard
            code={successState.loanCode}
            label="Kode transaksi"
          />

          <ul className="divide-y divide-border rounded-xl border border-border bg-bg-canvas px-4 text-left">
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

          <div className="space-y-2.5 text-left">
            {successState.emailSkipped || successState.emailWarning ? (
              <div className="rounded-xl bg-status-warn-bg p-3.5 text-xs leading-relaxed text-status-warn-text">
                Pengembalian berhasil disimpan, tetapi email tanda terima belum
                terkirim saat ini. Simpan kode transaksi{" "}
                <span className="font-bold tabular-nums">
                  {successState.loanCode}
                </span>{" "}
                sebagai bukti.
              </div>
            ) : (
              <div className="rounded-xl bg-status-ok-bg p-3.5 text-xs leading-relaxed text-status-ok-text">
                Tanda terima pengembalian sedang dikirim ke email akunmu.
              </div>
            )}

            {successState.hasDamaged &&
              (successState.picAlertSkipped || successState.picAlertWarning ? (
                <div className="rounded-xl bg-status-warn-bg p-3.5 text-xs leading-relaxed text-status-warn-text">
                  Barang sudah dikarantina di sistem, tetapi notifikasi email ke
                  PIC belum terkirim. Mohon beri tahu PIC secara langsung bila
                  kondisi barang mendesak.
                </div>
              ) : (
                <div className="rounded-xl bg-blue-soft p-3.5 text-xs leading-relaxed text-primary">
                  Laporan kendala dan foto bukti (jika ada) sedang diteruskan ke
                  PIC untuk pemeriksaan.
                </div>
              ))}
          </div>

          <div className="flex flex-col gap-2.5 pt-1 sm:flex-row sm:justify-center">
            {successState.hasDamaged && picContact && (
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
              Lihat Katalog
            </Link>
          </div>
        </m.section>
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
              akan dikembalikan otomatis agar pengguna lain bisa meminjamnya.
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
              Kembali
            </Button>
            <Button
              type="button"
              disabled={isCancelling}
              onClick={() => void handleConfirmCancel()}
              className="min-h-[44px] rounded-xl bg-status-danger-text px-5 font-semibold text-surface hover:bg-status-danger-text/90"
            >
              {isCancelling ? (
                <>
                  <SpinnerIcon className="size-4 animate-spin" />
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
