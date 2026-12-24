"use client";

import { useId, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Loader2,
  LogOut,
  Package,
} from "lucide-react";
import { HelpRackCard } from "@/components/account/HelpRackCard";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { publicEnv } from "@/lib/config/env";
import {
  FULL_NAME_MAX_LENGTH,
  MAX_ACTIVE_UNITS,
  type ItemCategory,
  type ItemCondition,
  type ReturnCondition,
} from "@/lib/domain/constants";
import { isValidCalendarDate } from "@/lib/domain/dates";
import { createBrowserSupabaseClient } from "@/lib/supabase/client";
import { cn } from "@/lib/utils";
import type { ItemStatus } from "@/types/database";

export interface CompletedLoanItemSummary {
  id: string;
  name: string | null;
  quantity: number;
  return_condition: ReturnCondition | null;
}

export interface CompletedLoanSummary {
  id: string;
  loan_code: string;
  status: "completed" | "cancelled";
  due_date: string;
  borrowed_at: string;
  completed_at: string | null;
  cancelled_at: string | null;
  items: CompletedLoanItemSummary[];
}

export interface DonatedItemSummary {
  id: string;
  name: string;
  category: ItemCategory;
  condition: ItemCondition;
  quantity_total: number;
  quantity_available: number;
  status: ItemStatus;
  created_at: string;
}

export interface AccountViewProps {
  email: string;
  nim: string;
  initialFullName: string;
  activeLoansCount: number;
  activeUnitsCount: number;
  hasOverdue: boolean;
  openLoansError: string | null;
  completedLoans: CompletedLoanSummary[];
  completedLoansError: string | null;
  donations: DonatedItemSummary[];
  donationsError: string | null;
  rackLocation: string | null;
  picContactUrl: string | null;
  picEmail: string | null;
}

const wibDateFormatter = new Intl.DateTimeFormat("id-ID", {
  timeZone: "Asia/Jakarta",
  day: "numeric",
  month: "short",
  year: "numeric",
});

const calendarDateFormatter = new Intl.DateTimeFormat("id-ID", {
  timeZone: "UTC",
  day: "numeric",
  month: "short",
  year: "numeric",
});

function formatCalendarDate(dateString: string): string {
  if (!isValidCalendarDate(dateString)) {
    return dateString;
  }
  const [year, month, day] = dateString.split("-").map(Number);
  return calendarDateFormatter.format(new Date(Date.UTC(year, month - 1, day)));
}

function formatWibTimestamp(isoString: string): string {
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) {
    return isoString;
  }
  return wibDateFormatter.format(date);
}

function getInitials(fullName: string, nim: string, email: string): string {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }
  if (parts.length === 1) {
    return parts[0].slice(0, 2).toUpperCase();
  }
  const trimmedNim = nim.trim();
  if (trimmedNim.length > 0) {
    return trimmedNim.slice(0, 2).toUpperCase();
  }
  return email.trim().slice(0, 2).toUpperCase() || "PJ";
}

function getDonationStatusMeta(status: ItemStatus): {
  label: string;
  className: string;
} {
  if (status === "published") {
    return {
      label: "Tayang",
      className: "bg-status-ok-bg text-status-ok-text",
    };
  }
  if (status === "pending_review") {
    return {
      label: "Menunggu tinjauan",
      className: "bg-status-warn-bg text-status-warn-text",
    };
  }
  return {
    label: "Diarsipkan",
    className: "bg-surface-subtle text-ink-secondary",
  };
}

function getLoanStatusMeta(status: "completed" | "cancelled"): {
  label: string;
  className: string;
} {
  if (status === "completed") {
    return {
      label: "Selesai",
      className: "bg-status-ok-bg text-status-ok-text",
    };
  }
  return {
    label: "Dibatalkan",
    className: "bg-surface-subtle text-ink-secondary",
  };
}

async function readJsonSafe(response: Response): Promise<Record<string, unknown>> {
  try {
    const data = await response.json();
    if (typeof data === "object" && data !== null && !Array.isArray(data)) {
      return data as Record<string, unknown>;
    }
  } catch {
    // Non-JSON response.
  }
  return {};
}

export function AccountView({
  email,
  nim,
  initialFullName,
  activeLoansCount,
  activeUnitsCount,
  hasOverdue,
  openLoansError,
  completedLoans,
  completedLoansError,
  donations,
  donationsError,
  rackLocation,
  picContactUrl,
  picEmail,
}: AccountViewProps) {
  const router = useRouter();
  const fullNameInputId = useId();
  const fullNameHintId = useId();
  const profileHeadingId = useId();
  const loanHistoryHeadingId = useId();
  const donationHistoryHeadingId = useId();

  const normalizedNim = nim.trim().toUpperCase();
  const hasSupabaseConfig = Boolean(
    publicEnv.supabaseUrl && publicEnv.supabasePublishableKey,
  );

  const [savedFullName, setSavedFullName] = useState(initialFullName.trim());
  const [fullNameInput, setFullNameInput] = useState(initialFullName);
  const [savingName, setSavingName] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saveSuccess, setSaveSuccess] = useState<string | null>(null);

  const [signingOut, setSigningOut] = useState(false);
  const [signOutError, setSignOutError] = useState<string | null>(null);

  const trimmedDraft = fullNameInput.trim();
  const isNameUnchanged = trimmedDraft === savedFullName;
  const initials = getInitials(savedFullName, normalizedNim, email);
  const quotaPercent = Math.min(
    100,
    Math.round((activeUnitsCount / MAX_ACTIVE_UNITS) * 100),
  );

  async function handleSaveName(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaveError(null);
    setSaveSuccess(null);

    if (trimmedDraft.length < 2) {
      setSaveError("Nama lengkap minimal 2 karakter.");
      return;
    }
    if (trimmedDraft.length > FULL_NAME_MAX_LENGTH) {
      setSaveError(`Nama lengkap maksimal ${FULL_NAME_MAX_LENGTH} karakter.`);
      return;
    }

    setSavingName(true);
    try {
      const response = await fetch("/api/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ fullName: trimmedDraft }),
      });

      const data = await readJsonSafe(response);
      if (!response.ok) {
        const message =
          typeof data.error === "string" && data.error.trim().length > 0
            ? data.error
            : "Gagal menyimpan nama lengkap. Silakan coba lagi.";
        setSaveError(message);
        return;
      }

      const persistedName =
        typeof data.fullName === "string" ? data.fullName.trim() : trimmedDraft;
      setSavedFullName(persistedName);
      setFullNameInput(persistedName);
      setSaveSuccess("Nama lengkap berhasil disimpan.");
      router.refresh();
    } catch {
      setSaveError(
        "Tidak dapat terhubung ke server untuk menyimpan nama. Silakan coba lagi.",
      );
    } finally {
      setSavingName(false);
    }
  }

  async function handleSignOut() {
    setSignOutError(null);

    if (!hasSupabaseConfig) {
      setSignOutError(
        "Konfigurasi Supabase belum lengkap sehingga sesi tidak dapat diakhiri.",
      );
      return;
    }

    setSigningOut(true);
    let supabase: ReturnType<typeof createBrowserSupabaseClient> | null = null;
    try {
      supabase = createBrowserSupabaseClient();
      const { error } = await supabase.auth.signOut();
      if (error) {
        const { error: localError } = await supabase.auth.signOut({
          scope: "local",
        });
        if (localError) {
          setSignOutError("Gagal keluar dari akun. Silakan coba lagi.");
          setSigningOut(false);
          return;
        }
      }
      router.push("/");
      router.refresh();
    } catch {
      if (supabase) {
        try {
          const { error: localError } = await supabase.auth.signOut({
            scope: "local",
          });
          if (!localError) {
            router.push("/");
            router.refresh();
            return;
          }
        } catch {
          // Secondary local sign-out also failed; show error below.
        }
      }
      setSignOutError("Gagal keluar dari akun. Silakan coba lagi.");
      setSigningOut(false);
    }
  }

  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <section
        aria-labelledby={profileHeadingId}
        className="rounded-2xl border border-border bg-surface p-5 sm:p-6"
      >
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="flex min-w-0 items-center gap-3.5">
            <div
              aria-hidden="true"
              className="flex size-12 shrink-0 items-center justify-center rounded-2xl bg-blue-soft font-heading text-lg font-bold text-primary"
            >
              {initials}
            </div>
            <div className="min-w-0 space-y-0.5">
              <h1
                id={profileHeadingId}
                className={cn(
                  "truncate font-heading text-xl font-bold tracking-tight sm:text-2xl",
                  savedFullName ? "text-ink-primary" : "text-ink-secondary",
                )}
              >
                {savedFullName || "Belum diisi"}
              </h1>
              <p className="truncate text-sm text-ink-secondary">{email}</p>
              {normalizedNim.length > 0 && (
                <p className="text-xs font-semibold tabular-nums text-ink-muted">
                  NIM {normalizedNim}
                </p>
              )}
            </div>
          </div>

          <Button
            type="button"
            variant="outline"
            onClick={handleSignOut}
            disabled={signingOut}
            className="min-h-[44px] shrink-0 gap-2 self-start rounded-xl border-border-strong bg-surface px-4 text-sm font-semibold text-ink-primary hover:bg-surface-subtle"
          >
            {signingOut ? (
              <Loader2 aria-hidden="true" className="size-4 animate-spin" />
            ) : (
              <LogOut aria-hidden="true" className="size-4" />
            )}
            <span>{signingOut ? "Keluar..." : "Keluar"}</span>
          </Button>
        </div>

        {signOutError && (
          <Alert className="mt-4 border-status-danger-text/30 bg-status-danger-bg text-status-danger-text">
            <AlertCircle aria-hidden="true" />
            <AlertDescription className="text-status-danger-text">
              {signOutError}
            </AlertDescription>
          </Alert>
        )}

        <div className="mt-5 border-t border-border pt-4">
          {openLoansError ? (
            <Alert className="border-status-danger-text/30 bg-status-danger-bg text-status-danger-text">
              <AlertCircle aria-hidden="true" />
              <AlertDescription className="text-status-danger-text">
                {openLoansError}
              </AlertDescription>
            </Alert>
          ) : (
            <div className="space-y-2.5">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <span className="text-sm font-medium text-ink-secondary">
                  Kuota pinjaman aktif
                </span>
                <span className="font-heading text-base font-bold tabular-nums text-ink-primary">
                  {activeUnitsCount} / {MAX_ACTIVE_UNITS} unit
                </span>
              </div>

              <div
                role="progressbar"
                aria-label="Kuota unit pinjaman aktif"
                aria-valuemin={0}
                aria-valuemax={MAX_ACTIVE_UNITS}
                aria-valuenow={Math.min(activeUnitsCount, MAX_ACTIVE_UNITS)}
                className="h-2 w-full overflow-hidden rounded-full bg-surface-subtle"
              >
                <div
                  className={cn(
                    "h-full rounded-full transition-all",
                    hasOverdue ? "bg-status-danger-text" : "bg-primary",
                  )}
                  style={{ width: `${quotaPercent}%` }}
                />
              </div>

              {hasOverdue ? (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-status-danger-bg px-3.5 py-2.5 text-sm text-status-danger-text">
                  <div className="flex items-start gap-2">
                    <AlertTriangle
                      aria-hidden="true"
                      className="mt-0.5 size-4 shrink-0"
                    />
                    <span className="font-medium">
                      Ada pinjaman melewati jatuh tempo. Kembalikan terlebih
                      dahulu sebelum meminjam lagi.
                    </span>
                  </div>
                  <Link
                    href="/kembalikan"
                    className="inline-flex min-h-[44px] items-center rounded-lg px-2 text-sm font-semibold text-status-danger-text underline underline-offset-4"
                  >
                    Kelola pengembalian
                  </Link>
                </div>
              ) : activeLoansCount > 0 ? (
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs text-ink-secondary">
                    <span className="font-semibold tabular-nums text-ink-primary">
                      {activeLoansCount}
                    </span>{" "}
                    transaksi pinjaman sedang berjalan.
                  </p>
                  <Link
                    href="/kembalikan"
                    className="inline-flex min-h-[44px] items-center text-xs font-semibold text-primary hover:underline"
                  >
                    Lihat pinjaman aktif
                  </Link>
                </div>
              ) : (
                <p className="text-xs text-ink-muted">
                  Tidak ada pinjaman aktif saat ini.
                </p>
              )}
            </div>
          )}
        </div>

        <form
          onSubmit={handleSaveName}
          noValidate
          className="mt-5 space-y-3 border-t border-border pt-4"
        >
          <div className="space-y-1.5">
            <Label
              htmlFor={fullNameInputId}
              className="text-sm font-semibold text-ink-primary"
            >
              Nama lengkap
            </Label>
            <div className="flex flex-col gap-2.5 sm:flex-row">
              <Input
                id={fullNameInputId}
                type="text"
                autoComplete="name"
                value={fullNameInput}
                onChange={(event) => {
                  setFullNameInput(event.target.value);
                  if (saveError) {
                    setSaveError(null);
                  }
                  if (saveSuccess) {
                    setSaveSuccess(null);
                  }
                }}
                placeholder="Tulis nama lengkap kamu"
                minLength={2}
                maxLength={FULL_NAME_MAX_LENGTH}
                disabled={savingName}
                aria-describedby={fullNameHintId}
                className="min-h-[44px] flex-1 rounded-xl border-border-strong bg-surface px-3.5 text-base text-ink-primary placeholder:text-ink-muted md:text-sm"
              />
              <Button
                type="submit"
                disabled={savingName || isNameUnchanged}
                className="min-h-[44px] shrink-0 gap-2 rounded-xl bg-primary px-5 text-sm font-semibold text-primary-foreground hover:bg-blue-primary-hover"
              >
                {savingName ? (
                  <Loader2 aria-hidden="true" className="size-4 animate-spin" />
                ) : null}
                <span>{savingName ? "Menyimpan..." : "Simpan nama"}</span>
              </Button>
            </div>
            <p id={fullNameHintId} className="text-xs text-ink-muted">
              Digunakan pada catatan peminjaman, donasi, dan email konfirmasi.
            </p>
          </div>

          {saveError && (
            <Alert className="border-status-danger-text/30 bg-status-danger-bg text-status-danger-text">
              <AlertCircle aria-hidden="true" />
              <AlertDescription className="text-status-danger-text">
                {saveError}
              </AlertDescription>
            </Alert>
          )}

          {saveSuccess && (
            <div
              role="status"
              aria-live="polite"
              className="flex items-center gap-2 rounded-xl bg-status-ok-bg px-3.5 py-2.5 text-sm font-medium text-status-ok-text"
            >
              <CheckCircle2 aria-hidden="true" className="size-4 shrink-0" />
              <span>{saveSuccess}</span>
            </div>
          )}
        </form>
      </section>

      <section
        aria-labelledby={loanHistoryHeadingId}
        className="rounded-2xl border border-border bg-surface p-5 sm:p-6"
      >
        <div className="flex items-baseline justify-between gap-2">
          <h2
            id={loanHistoryHeadingId}
            className="font-heading text-lg font-bold text-ink-primary"
          >
            Riwayat Pinjaman Selesai
          </h2>
          {!completedLoansError && completedLoans.length > 0 && (
            <span className="text-xs font-medium tabular-nums text-ink-muted">
              {completedLoans.length} terakhir
            </span>
          )}
        </div>

        {completedLoansError ? (
          <Alert className="mt-4 border-status-danger-text/30 bg-status-danger-bg text-status-danger-text">
            <AlertCircle aria-hidden="true" />
            <AlertDescription className="text-status-danger-text">
              {completedLoansError}
            </AlertDescription>
          </Alert>
        ) : completedLoans.length === 0 ? (
          <div className="mt-4 rounded-xl bg-surface-warm p-4 text-sm text-ink-secondary">
            <p>Belum ada riwayat pinjaman yang selesai atau dibatalkan.</p>
            <Link
              href="/"
              className="mt-2 inline-flex min-h-[44px] items-center font-semibold text-primary hover:underline"
            >
              Lihat katalog barang
            </Link>
          </div>
        ) : (
          <ul className="mt-3 divide-y divide-border">
            {completedLoans.map((loan) => {
              const statusMeta = getLoanStatusMeta(loan.status);
              const itemsText =
                loan.items.length > 0
                  ? loan.items
                      .map((entry) => {
                        const label = entry.name ?? "Barang tidak lagi tersedia";
                        return entry.quantity > 1
                          ? `${label} (${entry.quantity})`
                          : label;
                      })
                      .join(", ")
                  : "Rincian barang tidak tersedia";
              const closedAt =
                loan.status === "cancelled"
                  ? loan.cancelled_at
                  : loan.completed_at;
              const hasDamagedReturn = loan.items.some(
                (entry) => entry.return_condition === "damaged",
              );

              return (
                <li key={loan.id} className="space-y-1.5 py-3.5 first:pt-2 last:pb-1">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-heading text-sm font-bold tabular-nums text-ink-primary">
                      {loan.loan_code}
                    </span>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {hasDamagedReturn && (
                        <Badge className="bg-status-warn-bg text-status-warn-text">
                          Ada kendala
                        </Badge>
                      )}
                      <Badge className={statusMeta.className}>
                        {statusMeta.label}
                      </Badge>
                    </div>
                  </div>
                  <p className="text-sm text-ink-primary">{itemsText}</p>
                  <p className="text-xs tabular-nums text-ink-muted">
                    Dipinjam {formatWibTimestamp(loan.borrowed_at)} · Jatuh
                    tempo {formatCalendarDate(loan.due_date)}
                    {closedAt
                      ? ` · ${loan.status === "cancelled" ? "Dibatalkan" : "Selesai"} ${formatWibTimestamp(closedAt)}`
                      : ""}
                  </p>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <section
        aria-labelledby={donationHistoryHeadingId}
        className="rounded-2xl border border-border bg-surface p-5 sm:p-6"
      >
        <div className="flex items-baseline justify-between gap-2">
          <h2
            id={donationHistoryHeadingId}
            className="font-heading text-lg font-bold text-ink-primary"
          >
            Riwayat Donasi
          </h2>
          {!donationsError && donations.length > 0 && (
            <span className="text-xs font-medium tabular-nums text-ink-muted">
              {donations.length} terakhir
            </span>
          )}
        </div>

        {donationsError ? (
          <Alert className="mt-4 border-status-danger-text/30 bg-status-danger-bg text-status-danger-text">
            <AlertCircle aria-hidden="true" />
            <AlertDescription className="text-status-danger-text">
              {donationsError}
            </AlertDescription>
          </Alert>
        ) : donations.length === 0 ? (
          <div className="mt-4 rounded-xl bg-surface-warm p-4 text-sm text-ink-secondary">
            <div className="flex items-start gap-2.5">
              <Package
                aria-hidden="true"
                className="mt-0.5 size-4 shrink-0 text-ink-secondary"
              />
              <div>
                <p>Belum ada barang yang kamu donasikan.</p>
                <Link
                  href="/donasi"
                  className="mt-1 inline-flex min-h-[44px] items-center font-semibold text-primary hover:underline"
                >
                  Donasi barang sekarang
                </Link>
              </div>
            </div>
          </div>
        ) : (
          <ul className="mt-3 divide-y divide-border">
            {donations.map((item) => {
              const statusMeta = getDonationStatusMeta(item.status);
              return (
                <li key={item.id} className="space-y-1.5 py-3.5 first:pt-2 last:pb-1">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-heading text-sm font-bold text-ink-primary">
                      {item.name}
                    </span>
                    <Badge className={statusMeta.className}>
                      {statusMeta.label}
                    </Badge>
                  </div>
                  <p className="text-xs text-ink-secondary">
                    {item.category} · {item.condition} ·{" "}
                    <span className="tabular-nums">
                      {item.quantity_total} unit
                    </span>
                  </p>
                  <p className="text-xs tabular-nums text-ink-muted">
                    Dicatat {formatWibTimestamp(item.created_at)}
                  </p>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <HelpRackCard
        rackLocation={rackLocation}
        picContactUrl={picContactUrl}
        picEmail={picEmail}
      />
    </div>
  );
}
