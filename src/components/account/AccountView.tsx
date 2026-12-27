"use client";

import { useId, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { HelpRackCard } from "@/components/account/HelpRackCard";
import {
  AlertCircleIcon,
  AlertTriangleIcon,
  CheckCircleIcon,
  ChevronDownIcon,
  HistoryIcon,
  SignOutIcon,
  SpinnerIcon,
} from "@/components/icons";
import { useNavBadge } from "@/components/layout/NavBadgeProvider";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { publicEnv } from "@/lib/config/env";
import { FULL_NAME_MAX_LENGTH, MAX_ACTIVE_UNITS } from "@/lib/domain/constants";
import { createBrowserSupabaseClient } from "@/lib/supabase/client";
import { cn } from "@/lib/utils";

export interface AccountViewProps {
  email: string;
  nim: string;
  initialFullName: string;
  activeLoansCount: number;
  activeUnitsCount: number;
  hasOverdue: boolean;
  openLoansError: string | null;
  rackLocation: string | null;
  picContactUrl: string | null;
  picEmail: string | null;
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
  rackLocation,
  picContactUrl,
  picEmail,
}: AccountViewProps) {
  const router = useRouter();
  const { resetNavBadge } = useNavBadge();
  const fullNameInputId = useId();
  const fullNameHintId = useId();
  const profileHeadingId = useId();
  const fullNameInputRef = useRef<HTMLInputElement>(null);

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

  function focusNameField() {
    fullNameInputRef.current?.scrollIntoView({
      behavior: "smooth",
      block: "center",
    });
    fullNameInputRef.current?.focus({ preventScroll: true });
  }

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
      toast.success("Nama lengkap berhasil disimpan");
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
        "Layanan sesi sementara belum tersedia sehingga akun tidak dapat keluar.",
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
      resetNavBadge();
      router.push("/");
      router.refresh();
    } catch {
      if (supabase) {
        try {
          const { error: localError } = await supabase.auth.signOut({
            scope: "local",
          });
          if (!localError) {
            resetNavBadge();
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
    <div className="mx-auto max-w-2xl space-y-6">
      {/* Kartu Identitas & Kuota Aktif */}
      <section
        aria-labelledby={profileHeadingId}
        className="relative overflow-hidden rounded-3xl bg-primary p-5 text-primary-foreground shadow-overlay sm:p-6"
      >
        <svg
          aria-hidden="true"
          viewBox="0 0 240 160"
          fill="none"
          className="pointer-events-none absolute -right-6 -top-6 h-44 w-56 opacity-15"
        >
          <rect x="20" y="16" width="60" height="60" rx="10" stroke="white" strokeWidth="2" />
          <rect x="92" y="16" width="60" height="60" rx="10" stroke="white" strokeWidth="2" />
          <rect x="164" y="16" width="60" height="60" rx="10" stroke="white" strokeWidth="2" />
          <rect x="92" y="88" width="60" height="60" rx="10" stroke="white" strokeWidth="2" />
          <rect x="164" y="88" width="60" height="60" rx="10" stroke="white" strokeWidth="2" />
        </svg>

        <div className="relative flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="flex min-w-0 items-center gap-3.5">
            <div
              aria-hidden="true"
              className="flex size-14 shrink-0 items-center justify-center rounded-2xl bg-surface font-heading text-xl font-extrabold text-primary"
            >
              {initials}
            </div>
            <div className="min-w-0 space-y-0.5">
              {savedFullName ? (
                <h1
                  id={profileHeadingId}
                  className="truncate font-heading text-xl font-bold tracking-tight text-surface sm:text-2xl"
                >
                  {savedFullName}
                </h1>
              ) : (
                <h1 id={profileHeadingId} className="truncate">
                  <button
                    type="button"
                    onClick={focusNameField}
                    className="inline-flex min-h-[44px] items-center rounded-lg text-left font-heading text-xl font-bold tracking-tight text-surface underline decoration-white/60 underline-offset-4 transition-opacity hover:opacity-90 sm:text-2xl"
                  >
                    Lengkapi nama kamu
                  </button>
                </h1>
              )}
              <p className="truncate text-sm text-blue-on-dark-muted">{email}</p>
              {normalizedNim.length > 0 && (
                <p className="pt-0.5 text-xs font-semibold tabular-nums text-blue-on-dark-muted">
                  NIM {normalizedNim}
                </p>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={handleSignOut}
            disabled={signingOut}
            className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-2 self-start rounded-xl border border-white/40 bg-white/15 px-4 text-sm font-semibold text-surface transition-colors hover:bg-white/25 disabled:opacity-60"
          >
            {signingOut ? (
              <SpinnerIcon className="size-4 animate-spin" />
            ) : (
              <SignOutIcon className="size-4" />
            )}
            <span>{signingOut ? "Keluar..." : "Keluar"}</span>
          </button>
        </div>

        {signOutError && (
          <div
            role="alert"
            className="relative mt-4 flex items-start gap-2 rounded-xl bg-status-danger-bg px-3.5 py-2.5 text-xs font-semibold text-status-danger-text"
          >
            <AlertCircleIcon className="mt-0.5 size-4 shrink-0" />
            <span>{signOutError}</span>
          </div>
        )}

        <div className="relative mt-5 border-t border-white/25 pt-4">
          {openLoansError ? (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-xl bg-status-danger-bg px-3.5 py-2.5 text-xs font-semibold text-status-danger-text"
            >
              <AlertCircleIcon className="mt-0.5 size-4 shrink-0" />
              <span>{openLoansError}</span>
            </div>
          ) : (
            <div className="space-y-2.5">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <span className="text-xs font-medium text-blue-on-dark-muted">
                  Kuota pinjaman aktif
                </span>
                <span className="font-heading text-base font-bold tabular-nums text-surface">
                  {activeUnitsCount} / {MAX_ACTIVE_UNITS} unit
                </span>
              </div>

              <div
                role="progressbar"
                aria-label="Kuota unit pinjaman aktif"
                aria-valuemin={0}
                aria-valuemax={MAX_ACTIVE_UNITS}
                aria-valuenow={Math.min(activeUnitsCount, MAX_ACTIVE_UNITS)}
                className="h-2.5 w-full overflow-hidden rounded-full bg-ink-primary/35 ring-1 ring-white/40"
              >
                <div
                  className={cn(
                    "h-full rounded-full transition-all duration-300",
                    hasOverdue ? "bg-illust-amber" : "bg-surface",
                  )}
                  style={{ width: `${quotaPercent}%` }}
                />
              </div>

              {hasOverdue ? (
                <div className="mt-2 flex flex-wrap items-center justify-between gap-2 rounded-xl bg-status-danger-bg px-3.5 py-2.5 text-xs font-semibold text-status-danger-text">
                  <div className="flex items-start gap-2">
                    <AlertTriangleIcon className="mt-0.5 size-4 shrink-0" />
                    <span>
                      Ada pinjaman melewati jatuh tempo. Kembalikan terlebih
                      dahulu sebelum meminjam lagi.
                    </span>
                  </div>
                  <Link
                    href="/kembalikan"
                    className="inline-flex min-h-[44px] items-center rounded-lg px-2 font-bold text-status-danger-text underline underline-offset-4"
                  >
                    Kelola pengembalian
                  </Link>
                </div>
              ) : activeLoansCount > 0 ? (
                <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                  <p className="text-xs text-blue-on-dark-muted">
                    <span className="font-bold tabular-nums text-surface">
                      {activeLoansCount}
                    </span>{" "}
                    transaksi pinjaman sedang berjalan.
                  </p>
                  <Link
                    href="/kembalikan"
                    className="inline-flex min-h-[44px] items-center text-xs font-bold text-surface underline underline-offset-4 hover:text-blue-on-dark-muted"
                  >
                    Lihat pinjaman aktif
                  </Link>
                </div>
              ) : (
                <p className="text-xs text-blue-on-dark-muted">
                  Tidak ada pinjaman aktif. Kuota penuh siap digunakan.
                </p>
              )}
            </div>
          )}
        </div>
      </section>

      {/* Pengaturan Nama Profil */}
      <section className="space-y-2.5">
        <h2 className="px-1 font-heading text-base font-bold text-ink-primary">
          Data Profil
        </h2>
        <form
          onSubmit={handleSaveName}
          noValidate
          className="space-y-3 rounded-2xl border border-border bg-surface p-4 sm:p-5"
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
                ref={fullNameInputRef}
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
                  <SpinnerIcon className="size-4 animate-spin" />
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
              <AlertCircleIcon className="size-4" />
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
              <CheckCircleIcon active className="size-4 shrink-0" />
              <span>{saveSuccess}</span>
            </div>
          )}
        </form>
      </section>

      {/* Pintasan Riwayat */}
      <section aria-label="Riwayat transaksi">
        <Link
          href="/riwayat"
          className="group flex min-h-[60px] items-center justify-between gap-3 rounded-2xl border border-border bg-surface px-4 py-3.5 transition-colors hover:border-primary/40 hover:bg-blue-soft/40 sm:px-5"
        >
          <span className="flex min-w-0 items-center gap-3">
            <span
              aria-hidden="true"
              className="inline-flex size-10 shrink-0 items-center justify-center rounded-xl bg-blue-soft text-primary"
            >
              <HistoryIcon active className="size-5" />
            </span>
            <span className="min-w-0">
              <span className="block font-heading text-sm font-bold text-ink-primary">
                Riwayat Pinjaman &amp; Donasi
              </span>
              <span className="block text-xs text-ink-secondary">
                Lihat catatan pinjaman selesai, dibatalkan, dan barang donasi.
              </span>
            </span>
          </span>
          <ChevronDownIcon className="size-4 shrink-0 -rotate-90 text-ink-secondary transition-transform group-hover:translate-x-0.5 group-hover:text-primary" />
        </Link>
      </section>

      <HelpRackCard
        rackLocation={rackLocation}
        picContactUrl={picContactUrl}
        picEmail={picEmail}
      />
    </div>
  );
}
