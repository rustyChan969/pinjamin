"use client";

import { useEffect, useId, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { AnimatePresence, m } from "motion/react";
import {
  AlertCircleIcon,
  CheckCircleIcon,
  MailIcon,
  RefreshIcon,
  SpinnerIcon,
} from "@/components/icons";
import { AuthBrandMark } from "@/components/illustrations/EditorialIllustrations";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";
import { publicEnv } from "@/lib/config/env";
import {
  isValidEmail,
  normalizeEmail,
  otpRequestSchema,
  otpVerifySchema,
  sanitizeNextPath,
} from "@/lib/domain/validation";
import { createBrowserSupabaseClient } from "@/lib/supabase/client";
import { cn } from "@/lib/utils";

export interface LoginCardProps {
  nextPath?: string;
  initialError?: string | null;
  heading?: string;
  description?: string;
  compact?: boolean;
}

type OtpStep = "email" | "verify";
type PendingAction = "google" | "send" | "resend" | "verify" | null;

const RESEND_COOLDOWN_SECONDS = 60;

function mapInitialError(errorCode: string | null | undefined): string | null {
  if (!errorCode) {
    return null;
  }
  if (errorCode === "invalid_domain") {
    return "Akun harus memiliki alamat email yang valid untuk masuk.";
  }
  if (errorCode === "auth_failed") {
    return "Proses masuk belum berhasil. Silakan coba lagi.";
  }
  return null;
}

async function readJsonError(response: Response, fallback: string): Promise<string> {
  try {
    const data = (await response.json()) as { error?: unknown };
    if (typeof data?.error === "string" && data.error.trim().length > 0) {
      return data.error;
    }
  } catch {
    // Non-JSON error response; fall back to honest generic message.
  }
  return fallback;
}

function GoogleMark() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      className="size-[18px] shrink-0"
      fill="currentColor"
    >
      <path d="M21.8 12.23c0-.68-.06-1.36-.18-2.02H12v3.83h5.5a4.7 4.7 0 0 1-2.04 3.09v2.56h3.3c1.93-1.78 3.04-4.4 3.04-7.46Z" />
      <path d="M12 22c2.76 0 5.07-.91 6.76-2.47l-3.3-2.56c-.91.61-2.08.98-3.46.98-2.66 0-4.92-1.8-5.73-4.21H2.86v2.64A10 10 0 0 0 12 22Z" />
      <path d="M6.27 13.74A6 6 0 0 1 5.95 12c0-.6.11-1.19.32-1.74V7.62H2.86A10 10 0 0 0 2 12c0 1.61.39 3.14 1.07 4.38l3.2-2.64Z" />
      <path d="M12 6.05c1.5 0 2.85.52 3.91 1.53l2.93-2.93C17.07 2.99 14.76 2 12 2A10 10 0 0 0 2.86 7.62l3.41 2.64C7.08 7.85 9.34 6.05 12 6.05Z" />
    </svg>
  );
}

export function LoginCard({
  nextPath = "/",
  initialError = null,
  heading = "Masuk ke pinjam.in",
  description = "Masuk dengan Google atau kode OTP 6 digit ke email aktif kamu.",
  compact = false,
}: LoginCardProps) {
  const router = useRouter();
  const headingId = useId();
  const emailInputId = useId();
  const otpInputId = useId();
  const emailHintId = useId();
  const otpHintId = useId();

  const safeNext = sanitizeNextPath(nextPath);
  const hasSupabaseConfig = Boolean(
    publicEnv.supabaseUrl && publicEnv.supabasePublishableKey,
  );

  const [step, setStep] = useState<OtpStep>("email");
  const [emailInput, setEmailInput] = useState("");
  const [targetEmail, setTargetEmail] = useState("");
  const [otpCode, setOtpCode] = useState("");
  const [pendingAction, setPendingAction] = useState<PendingAction>(null);
  const [resendCooldown, setResendCooldown] = useState(0);
  const [errorMessage, setErrorMessage] = useState<string | null>(() =>
    mapInitialError(initialError),
  );
  const [infoMessage, setInfoMessage] = useState<string | null>(null);

  useEffect(() => {
    if (resendCooldown <= 0) {
      return;
    }
    const timer = window.setInterval(() => {
      setResendCooldown((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [resendCooldown]);

  const isBusy = pendingAction !== null;

  async function handleGoogleSignIn() {
    setErrorMessage(null);
    setInfoMessage(null);

    if (!hasSupabaseConfig) {
      setErrorMessage(
        "Layanan masuk sementara belum aktif. Hubungi pengelola untuk bantuan.",
      );
      return;
    }

    setPendingAction("google");
    try {
      const supabase = createBrowserSupabaseClient();
      const redirectTo = `${window.location.origin}/auth/callback?next=${encodeURIComponent(safeNext)}`;
      const { error } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: {
          redirectTo,
        },
      });
      if (error) {
        setErrorMessage(
          "Proses masuk dengan Google belum berhasil. Silakan coba lagi.",
        );
        setPendingAction(null);
      }
    } catch {
      setErrorMessage(
        "Proses masuk dengan Google belum berhasil. Silakan coba lagi.",
      );
      setPendingAction(null);
    }
  }

  async function requestOtp(rawEmail: string, mode: "send" | "resend") {
    setErrorMessage(null);
    setInfoMessage(null);

    if (!hasSupabaseConfig) {
      setErrorMessage(
        "Layanan kode OTP sementara belum aktif. Hubungi pengelola untuk bantuan.",
      );
      return;
    }

    const normalized = normalizeEmail(rawEmail);
    if (!isValidEmail(normalized)) {
      setErrorMessage("Masukkan alamat email yang valid.");
      return;
    }

    const parsed = otpRequestSchema.safeParse({ email: normalized });
    if (!parsed.success) {
      setErrorMessage(
        parsed.error.issues[0]?.message ?? "Masukkan alamat email yang valid.",
      );
      return;
    }

    setPendingAction(mode);
    try {
      const response = await fetch("/api/auth/otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "send", email: parsed.data.email }),
      });

      if (!response.ok) {
        const message = await readJsonError(
          response,
          "Kode OTP belum dapat dikirim saat ini. Silakan coba lagi beberapa saat lagi.",
        );
        setErrorMessage(message);
        return;
      }

      setTargetEmail(parsed.data.email);
      setStep("verify");
      if (mode === "send") {
        setOtpCode("");
      }
      setResendCooldown(RESEND_COOLDOWN_SECONDS);
      setInfoMessage(
        mode === "resend"
          ? `Kode OTP baru telah dikirim ke ${parsed.data.email}.`
          : `Kode OTP 6 digit telah dikirim ke ${parsed.data.email}.`,
      );
    } catch {
      setErrorMessage(
        "Tidak dapat terhubung ke layanan OTP. Periksa koneksi lalu coba lagi.",
      );
    } finally {
      setPendingAction(null);
    }
  }

  async function handleSendSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    await requestOtp(emailInput, "send");
  }

  async function handleVerifySubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);
    setInfoMessage(null);

    if (!hasSupabaseConfig) {
      setErrorMessage(
        "Layanan verifikasi OTP sementara belum aktif. Hubungi pengelola untuk bantuan.",
      );
      return;
    }

    const parsed = otpVerifySchema.safeParse({
      email: targetEmail,
      token: otpCode,
    });
    if (!parsed.success) {
      setErrorMessage(
        parsed.error.issues[0]?.message ??
          "Kode OTP harus terdiri dari 6 digit angka.",
      );
      return;
    }

    setPendingAction("verify");
    try {
      const response = await fetch("/api/auth/otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "verify",
          email: parsed.data.email,
          token: parsed.data.token,
        }),
      });

      if (!response.ok) {
        const message = await readJsonError(
          response,
          "Kode OTP salah atau sudah kedaluwarsa. Silakan periksa kembali atau kirim ulang kode.",
        );
        setErrorMessage(message);
        setPendingAction(null);
        return;
      }

      router.push(safeNext);
      router.refresh();
    } catch {
      setErrorMessage(
        "Tidak dapat terhubung ke layanan verifikasi. Periksa koneksi lalu coba lagi.",
      );
      setPendingAction(null);
    }
  }

  function handleChangeEmail() {
    setStep("email");
    setOtpCode("");
    setErrorMessage(null);
    setInfoMessage(null);
  }

  return (
    <section
      aria-labelledby={headingId}
      className={cn(
        "mx-auto w-full max-w-md rounded-3xl border border-border bg-surface",
        compact ? "p-5" : "p-6 sm:p-7",
      )}
    >
      <div className={cn(compact ? "space-y-2" : "space-y-3")}>
        <AuthBrandMark />
        <div className="space-y-1">
          <h1
            id={headingId}
            className={cn(
              "font-heading font-bold tracking-tight text-ink-primary",
              compact ? "text-xl" : "text-2xl",
            )}
          >
            {heading}
          </h1>
          <p className="text-sm leading-relaxed text-ink-secondary">
            {description}
          </p>
        </div>
      </div>

      {!hasSupabaseConfig && (
        <Alert className="mt-4 border-status-danger-text/30 bg-status-danger-bg text-status-danger-text">
          <AlertCircleIcon className="size-4" />
          <AlertDescription className="text-ink-secondary">
            Layanan masuk sementara belum tersedia. Hubungi pengelola untuk
            bantuan lebih lanjut.
          </AlertDescription>
        </Alert>
      )}

      {errorMessage && (
        <Alert className="mt-4 border-status-danger-text/30 bg-status-danger-bg text-status-danger-text">
          <AlertCircleIcon className="size-4" />
          <AlertDescription className="text-status-danger-text">
            {errorMessage}
          </AlertDescription>
        </Alert>
      )}

      {infoMessage && (
        <div
          role="status"
          aria-live="polite"
          className="mt-4 flex items-start gap-2.5 rounded-xl border border-blue-soft-border bg-blue-soft px-3.5 py-2.5 text-sm text-ink-primary"
        >
          <CheckCircleIcon active className="mt-0.5 size-4 shrink-0 text-primary" />
          <p className="leading-relaxed">{infoMessage}</p>
        </div>
      )}

      <div className={cn(compact ? "mt-5" : "mt-6")}>
        <Button
          type="button"
          onClick={handleGoogleSignIn}
          disabled={isBusy || !hasSupabaseConfig}
          className="min-h-[48px] w-full gap-2.5 rounded-xl bg-primary px-4 text-sm font-semibold text-primary-foreground hover:bg-blue-primary-hover"
        >
          {pendingAction === "google" ? (
            <SpinnerIcon className="size-4 animate-spin" />
          ) : (
            <GoogleMark />
          )}
          <span>
            {pendingAction === "google"
              ? "Mengarahkan ke Google..."
              : "Masuk dengan Google"}
          </span>
        </Button>
      </div>

      <div className="my-5 flex items-center gap-3">
        <Separator className="flex-1" />
        <span className="shrink-0 text-xs font-medium text-ink-muted">
          atau pakai kode OTP email
        </span>
        <Separator className="flex-1" />
      </div>

      <AnimatePresence mode="wait" initial={false}>
        {step === "email" ? (
          <m.form
            key="otp-email"
            initial={{ opacity: 0, x: -14 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -14 }}
            transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
            onSubmit={handleSendSubmit}
            noValidate
            className="space-y-4"
          >
            <div className="space-y-2">
              <Label
                htmlFor={emailInputId}
                className="text-sm font-semibold text-ink-primary"
              >
                Alamat email
              </Label>
              <Input
                id={emailInputId}
                type="email"
                inputMode="email"
                autoComplete="email"
                value={emailInput}
                onChange={(event) => {
                  setEmailInput(event.target.value);
                  if (errorMessage) {
                    setErrorMessage(null);
                  }
                }}
                placeholder="nama@email.com"
                disabled={isBusy}
                required
                aria-describedby={emailHintId}
                className="min-h-[44px] rounded-xl border-border-strong bg-surface px-3.5 text-base text-ink-primary placeholder:text-ink-muted md:text-sm"
              />
              <p id={emailHintId} className="text-xs leading-relaxed text-ink-muted">
                Kode OTP dan pengingat dikirim ke email ini. Email
                @student.ums.ac.id otomatis mencatat NIM.
              </p>
            </div>

            <Button
              type="submit"
              variant="outline"
              disabled={isBusy || !hasSupabaseConfig}
              className="min-h-[46px] w-full gap-2 rounded-xl border-border-strong bg-surface-subtle/60 px-4 text-sm font-semibold text-ink-primary hover:bg-surface-subtle"
            >
              {pendingAction === "send" ? (
                <SpinnerIcon className="size-4 animate-spin" />
              ) : (
                <MailIcon className="size-4" />
              )}
              <span>
                {pendingAction === "send"
                  ? "Mengirim kode OTP..."
                  : "Kirim kode OTP"}
              </span>
            </Button>
          </m.form>
        ) : (
          <m.form
            key="otp-verify"
            initial={{ opacity: 0, x: 14 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: 14 }}
            transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
            onSubmit={handleVerifySubmit}
            noValidate
            className="space-y-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-surface-subtle px-3.5 py-2.5">
              <div className="min-w-0">
                <p className="text-xs font-medium text-ink-secondary">
                  Kode dikirim ke
                </p>
                <p className="truncate text-sm font-semibold text-ink-primary">
                  {targetEmail}
                </p>
              </div>
              <button
                type="button"
                onClick={handleChangeEmail}
                disabled={isBusy}
                className="inline-flex min-h-[44px] shrink-0 items-center rounded-lg px-2 text-xs font-semibold text-primary hover:bg-blue-soft disabled:opacity-50"
              >
                Ganti email
              </button>
            </div>

            <div className="space-y-2">
              <Label
                htmlFor={otpInputId}
                className="text-sm font-semibold text-ink-primary"
              >
                Kode OTP 6 digit
              </Label>
              <Input
                id={otpInputId}
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                value={otpCode}
                onChange={(event) => {
                  const digitsOnly = event.target.value
                    .replace(/\D/g, "")
                    .slice(0, 6);
                  setOtpCode(digitsOnly);
                  if (errorMessage) {
                    setErrorMessage(null);
                  }
                }}
                placeholder="Masukkan 6 digit angka"
                disabled={isBusy}
                required
                aria-describedby={otpHintId}
                className="min-h-[44px] rounded-xl border-border-strong bg-surface px-3.5 text-base font-semibold tracking-widest tabular-nums text-ink-primary placeholder:text-sm placeholder:font-normal placeholder:tracking-normal placeholder:text-ink-muted"
              />
              <p id={otpHintId} className="text-xs leading-relaxed text-ink-muted">
                Periksa kotak masuk atau folder spam email kamu.
              </p>
            </div>

            <Button
              type="submit"
              disabled={isBusy || !hasSupabaseConfig || otpCode.length !== 6}
              className="min-h-[46px] w-full gap-2 rounded-xl bg-primary px-4 text-sm font-semibold text-primary-foreground hover:bg-blue-primary-hover"
            >
              {pendingAction === "verify" ? (
                <SpinnerIcon className="size-4 animate-spin" />
              ) : null}
              <span>
                {pendingAction === "verify"
                  ? "Memverifikasi kode..."
                  : "Verifikasi & Masuk"}
              </span>
            </Button>

            <Button
              type="button"
              variant="outline"
              disabled={isBusy || resendCooldown > 0 || !hasSupabaseConfig}
              onClick={() => void requestOtp(targetEmail, "resend")}
              className="min-h-[44px] w-full gap-2 rounded-xl border-border-strong bg-surface px-4 text-sm font-semibold text-ink-primary hover:bg-surface-subtle"
            >
              {pendingAction === "resend" ? (
                <SpinnerIcon className="size-4 animate-spin" />
              ) : (
                <RefreshIcon className="size-4" />
              )}
              <span className="tabular-nums">
                {pendingAction === "resend"
                  ? "Mengirim ulang kode..."
                  : resendCooldown > 0
                    ? `Kirim ulang kode OTP (${resendCooldown} detik)`
                    : "Kirim ulang kode OTP"}
              </span>
            </Button>
          </m.form>
        )}
      </AnimatePresence>
    </section>
  );
}
