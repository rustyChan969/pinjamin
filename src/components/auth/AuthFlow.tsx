"use client";

import { useEffect, useId, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AnimatePresence, m } from "motion/react";
import { MascotEyes, type MascotMood } from "@/components/auth/MascotEyes";
import {
  MascotSpeechBubble,
  type SpeechBubbleTone,
} from "@/components/auth/MascotSpeechBubble";
import { OtpPinInput } from "@/components/auth/OtpPinInput";
import {
  BackArrowIcon,
  IdCardIcon,
  MailIcon,
  SpinnerIcon,
} from "@/components/icons";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";
import { publicEnv } from "@/lib/config/env";
import {
  isValidEmail,
  isValidUmsNim,
  normalizeEmail,
  otpRequestSchema,
  otpVerifySchema,
  sanitizeNextPath,
} from "@/lib/domain/validation";
import { createBrowserSupabaseClient } from "@/lib/supabase/client";
import { cn } from "@/lib/utils";

export type AuthStep = "email" | "otp" | "nim";

export interface AuthFlowProps {
  nextPath?: string;
  initialError?: string | null;
  initialStep?: "email" | "nim";
  initialEmail?: string | null;
}

type PendingAction = "google" | "send" | "resend" | "verify" | "nim" | null;

const RESEND_COOLDOWN_SECONDS = 60;

function mapInitialError(errorCode: string | null | undefined): string | null {
  if (!errorCode) {
    return null;
  }
  if (errorCode === "invalid_domain") {
    return "Akun harus punya alamat email yang valid untuk masuk.";
  }
  if (errorCode === "auth_failed") {
    return "Proses masuk belum berhasil nih. Coba ulangi sebentar ya.";
  }
  return null;
}

function getContextualGreeting(safeNext: string): string {
  if (safeNext.includes("checkout=1")) {
    return "Sebentar lagi siap diambil! Masuk dulu yuk biar pinjamanmu tercatat.";
  }
  if (safeNext.startsWith("/donasi")) {
    return "Mau titip barang untuk dipinjam? Masuk dulu yuk.";
  }
  if (safeNext.startsWith("/kembalikan")) {
    return "Mau catat pengembalian? Masuk dulu yuk.";
  }
  if (safeNext.startsWith("/riwayat")) {
    return "Mau cek catatan pinjaman dan donasimu? Masuk dulu yuk.";
  }
  return "Lagi cari barang apa nih? Masuk dulu yuk biar pinjamanmu tercatat.";
}

async function readJsonError(
  response: Response,
  fallback: string,
): Promise<string> {
  try {
    const data = (await response.json()) as { error?: unknown };
    if (typeof data?.error === "string" && data.error.trim().length > 0) {
      return data.error;
    }
  } catch {
    // Non-JSON response; use fallback.
  }
  return fallback;
}

function GoogleMark() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      className="size-[18px] shrink-0 text-ink-primary"
      fill="currentColor"
    >
      <path d="M21.8 12.23c0-.68-.06-1.36-.18-2.02H12v3.83h5.5a4.7 4.7 0 0 1-2.04 3.09v2.56h3.3c1.93-1.78 3.04-4.4 3.04-7.46Z" />
      <path d="M12 22c2.76 0 5.07-.91 6.76-2.47l-3.3-2.56c-.91.61-2.08.98-3.46.98-2.66 0-4.92-1.8-5.73-4.21H2.86v2.64A10 10 0 0 0 12 22Z" />
      <path d="M6.27 13.74A6 6 0 0 1 5.95 12c0-.6.11-1.19.32-1.74V7.62H2.86A10 10 0 0 0 2 12c0 1.61.39 3.14 1.07 4.38l3.2-2.64Z" />
      <path d="M12 6.05c1.5 0 2.85.52 3.91 1.53l2.93-2.93C17.07 2.99 14.76 2 12 2A10 10 0 0 0 2.86 7.62l3.41 2.64C7.08 7.85 9.34 6.05 12 6.05Z" />
    </svg>
  );
}

export function AuthFlow({
  nextPath = "/",
  initialError = null,
  initialStep = "email",
  initialEmail = null,
}: AuthFlowProps) {
  const router = useRouter();
  const emailInputId = useId();
  const otpInputId = useId();
  const nimInputId = useId();
  const nimHintId = useId();

  const safeNext = sanitizeNextPath(nextPath);
  const hasSupabaseConfig = Boolean(
    publicEnv.supabaseUrl && publicEnv.supabasePublishableKey,
  );

  const [step, setStep] = useState<AuthStep>(initialStep);
  const [emailInput, setEmailInput] = useState(initialEmail ?? "");
  const [targetEmail, setTargetEmail] = useState(initialEmail ?? "");
  const [otpCode, setOtpCode] = useState("");
  const [nimInput, setNimInput] = useState("");
  const [pendingAction, setPendingAction] = useState<PendingAction>(null);
  const [resendCooldown, setResendCooldown] = useState(0);
  const [errorMessage, setErrorMessage] = useState<string | null>(() =>
    mapInitialError(initialError),
  );
  const [otpResent, setOtpResent] = useState(false);
  const [otpShakeSeq, setOtpShakeSeq] = useState(0);
  const [isSuccessRedirecting, setIsSuccessRedirecting] = useState(false);

  const [focusedField, setFocusedField] = useState<
    "email" | "otp" | "nim" | null
  >(null);
  const [focusedOtpSlot, setFocusedOtpSlot] = useState<number | null>(null);

  useEffect(() => {
    if (resendCooldown <= 0) {
      return;
    }
    const timer = window.setInterval(() => {
      setResendCooldown((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [resendCooldown]);

  const isBusy = pendingAction !== null || isSuccessRedirecting;

  // Hitung arah tatapan pupil maskot mengikuti input pengguna
  let lookX = 0;
  let lookY = 0;
  if (focusedField === "email") {
    const ratio = Math.min(1, emailInput.length / 26);
    lookX = ratio * 1.4 - 0.7;
    lookY = 0.6;
  } else if (focusedField === "otp" || step === "otp") {
    const activeSlot = focusedOtpSlot ?? Math.min(otpCode.length, 5);
    lookX = (activeSlot / 5) * 1.4 - 0.7;
    lookY = 0.8;
  } else if (focusedField === "nim" || step === "nim") {
    const ratio = Math.min(1, nimInput.length / 10);
    lookX = ratio * 1.2 - 0.6;
    lookY = 0.65;
  }

  // Tentukan mood maskot & isi speech bubble (satu-satunya saluran pesan)
  let mascotMood: MascotMood = "idle";
  let bubbleTone: SpeechBubbleTone = "default";
  let bubbleMessage = getContextualGreeting(safeNext);
  let bubbleHighlight: string | null = null;
  let bubbleSuffix: string | null = null;

  if (!hasSupabaseConfig) {
    mascotMood = "error";
    bubbleTone = "error";
    bubbleMessage =
      "Layanan masuk sementara belum aktif nih. Hubungi pengelola untuk bantuan ya.";
  } else if (isSuccessRedirecting) {
    mascotMood = "success";
    bubbleTone = "success";
    bubbleMessage =
      step === "nim"
        ? "Sip, NIM kamu sudah tersimpan! Mengantar balik ke halaman tujuan..."
        : "Berhasil masuk! Mengantar kamu kembali sekarang...";
  } else if (pendingAction === "google") {
    mascotMood = "loading";
    bubbleTone = "info";
    bubbleMessage = "Sebentar ya, lagi mengarahkan kamu ke akun Google...";
  } else if (pendingAction === "send" || pendingAction === "resend") {
    mascotMood = "loading";
    bubbleTone = "info";
    bubbleMessage = "Bentar ya, lagi kirim kode OTP 6 digit ke email kamu...";
  } else if (pendingAction === "verify") {
    mascotMood = "loading";
    bubbleTone = "info";
    bubbleMessage = "Lagi mengecek kode OTP kamu sebentar ya...";
  } else if (pendingAction === "nim") {
    mascotMood = "loading";
    bubbleTone = "info";
    bubbleMessage = "Lagi menyimpan NIM mahasiswa ke profil kamu...";
  } else if (errorMessage) {
    mascotMood = "error";
    bubbleTone = "error";
    bubbleMessage = errorMessage;
  } else if (step === "otp") {
    mascotMood = "otp";
    bubbleTone = "info";
    bubbleMessage = otpResent
      ? "Kode baru udah meluncur ke"
      : "Kode 6 digit udah meluncur ke";
    bubbleHighlight = targetEmail;
    bubbleSuffix = ". Cek inbox ya!";
  } else if (step === "nim") {
    mascotMood = "nim";
    bubbleTone = "default";
    bubbleMessage =
      "Satu langkah lagi! Tulis NIM kamu ya biar tercatat sebagai mahasiswa UMS.";
  } else if (focusedField === "email") {
    mascotMood = "typing";
  }

  async function handleGoogleSignIn() {
    setErrorMessage(null);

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
          "Proses masuk dengan Google belum berhasil nih. Coba lagi ya.",
        );
        setPendingAction(null);
      }
    } catch {
      setErrorMessage(
        "Proses masuk dengan Google belum berhasil nih. Coba lagi ya.",
      );
      setPendingAction(null);
    }
  }

  async function requestOtp(rawEmail: string, mode: "send" | "resend") {
    setErrorMessage(null);

    if (!hasSupabaseConfig) {
      setErrorMessage(
        "Layanan kode OTP sementara belum aktif. Hubungi pengelola untuk bantuan.",
      );
      return;
    }

    const normalized = normalizeEmail(rawEmail);
    if (!isValidEmail(normalized)) {
      setErrorMessage(
        "Format emailnya belum pas nih. Coba cek ulang alamat email kamu ya.",
      );
      return;
    }

    const parsed = otpRequestSchema.safeParse({ email: normalized });
    if (!parsed.success) {
      setErrorMessage(
        parsed.error.issues[0]?.message ??
          "Format emailnya belum pas nih. Coba cek ulang ya.",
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
          "Kode OTP belum bisa dikirim sekarang. Coba sebentar lagi ya.",
        );
        setErrorMessage(message);
        return;
      }

      setTargetEmail(parsed.data.email);
      setStep("otp");
      setOtpResent(mode === "resend");
      if (mode === "send") {
        setOtpCode("");
      }
      setResendCooldown(RESEND_COOLDOWN_SECONDS);
    } catch {
      setErrorMessage(
        "Gagal terhubung ke layanan OTP. Cek koneksi internetmu lalu coba lagi ya.",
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
      setOtpShakeSeq((prev) => prev + 1);
      setErrorMessage("Isi lengkap 6 digit angka kode OTP-nya dulu ya.");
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
          "Kodenya belum cocok nih, coba cek lagi atau kirim ulang ya.",
        );
        setOtpShakeSeq((prev) => prev + 1);
        setErrorMessage(message);
        setPendingAction(null);
        return;
      }

      const data = (await response.json().catch(() => ({}))) as {
        needsNim?: boolean;
      };

      if (data.needsNim === true) {
        setPendingAction(null);
        setErrorMessage(null);
        setStep("nim");
        return;
      }

      setPendingAction(null);
      setIsSuccessRedirecting(true);
      router.push(safeNext);
      router.refresh();
    } catch {
      setOtpShakeSeq((prev) => prev + 1);
      setErrorMessage(
        "Gagal terhubung ke server verifikasi. Cek koneksi lalu coba lagi ya.",
      );
      setPendingAction(null);
    }
  }

  async function handleNimSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);

    const trimmed = nimInput.trim();
    if (!isValidUmsNim(trimmed)) {
      setErrorMessage(
        "Format NIM harus 1 huruf diikuti 9 angka ya, contohnya L200260001.",
      );
      return;
    }

    setPendingAction("nim");
    try {
      const response = await fetch("/api/profile/nim", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ nim: trimmed }),
      });

      if (!response.ok) {
        const message = await readJsonError(
          response,
          "NIM belum berhasil disimpan. Coba cek formatnya lalu ulangi ya.",
        );
        setErrorMessage(message);
        setPendingAction(null);
        return;
      }

      setPendingAction(null);
      setIsSuccessRedirecting(true);
      router.push(safeNext);
      router.refresh();
    } catch {
      setErrorMessage(
        "Gagal terhubung ke server saat menyimpan NIM. Coba lagi ya.",
      );
      setPendingAction(null);
    }
  }

  function handleChangeEmail() {
    setStep("email");
    setOtpCode("");
    setOtpResent(false);
    setErrorMessage(null);
  }

  const srHeadingText =
    step === "email"
      ? "Masuk ke pinjam.in"
      : step === "otp"
        ? "Verifikasi kode OTP"
        : "Lengkapi NIM Mahasiswa";

  return (
    <div className="flex min-h-dvh w-full flex-col bg-primary sm:items-center sm:justify-center sm:bg-bg-canvas sm:px-4 sm:py-8">
      <h1 className="sr-only">{srHeadingText}</h1>

      <div className="flex min-h-dvh w-full flex-col bg-primary sm:min-h-[760px] sm:max-w-[420px] sm:overflow-hidden sm:rounded-[32px] sm:shadow-overlay">
        {/* Top bar di atas panggung Royal Blue */}
        <header className="flex items-center justify-between gap-3 px-4 pt-[max(14px,env(safe-area-inset-top))] pb-2 sm:px-5 sm:pt-5">
          <Link
            href="/"
            className="-ml-2 inline-flex min-h-[44px] items-center gap-1.5 rounded-xl px-2.5 text-sm font-semibold text-surface transition-colors hover:bg-surface/15"
          >
            <BackArrowIcon className="size-4" />
            <span>Kembali ke katalog</span>
          </Link>

          <span
            aria-hidden="true"
            className="font-heading text-xl font-extrabold tracking-tight text-surface"
          >
            pinjam
            <span className="text-auth-wordmark-accent">.in</span>
          </span>
        </header>

        {/* Panggung Maskot & Speech Bubble (Option A v2) */}
        <div className="flex flex-1 flex-col items-center justify-center gap-3 px-5 pb-6 pt-2">
          <MascotEyes
            mood={mascotMood}
            lookX={lookX}
            lookY={lookY}
            className="w-[244px] max-w-[76%] sm:w-[258px]"
          />

          <MascotSpeechBubble
            message={bubbleMessage}
            highlight={bubbleHighlight}
            suffix={bubbleSuffix}
            tone={bubbleTone}
          />
        </div>

        {/* White Bottom Sheet Ringkas (hanya form inti, tanpa pill atau alert box) */}
        <section
          aria-label="Formulir masuk"
          className="rounded-t-[28px] bg-surface px-5 pb-[max(24px,env(safe-area-inset-bottom))] pt-6 shadow-overlay sm:px-6 sm:pb-6"
        >
          <AnimatePresence mode="wait" initial={false}>
            {step === "email" && (
              <m.div
                key="step-email"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                transition={{ duration: 0.18 }}
                className="space-y-4"
              >
                <form
                  onSubmit={handleSendSubmit}
                  noValidate
                  className="space-y-3.5"
                >
                  <div className="space-y-1.5">
                    <Label
                      htmlFor={emailInputId}
                      className="text-sm font-semibold text-ink-primary"
                    >
                      Alamat email
                    </Label>
                    <div className="relative flex items-center">
                      <MailIcon className="pointer-events-none absolute left-3.5 size-[18px] text-ink-muted" />
                      <Input
                        id={emailInputId}
                        type="email"
                        inputMode="email"
                        autoComplete="email"
                        value={emailInput}
                        onFocus={() => setFocusedField("email")}
                        onBlur={() => setFocusedField(null)}
                        onChange={(event) => {
                          setEmailInput(event.target.value);
                          if (errorMessage) {
                            setErrorMessage(null);
                          }
                        }}
                        placeholder="nama@student.ums.ac.id"
                        disabled={isBusy}
                        required
                        aria-invalid={Boolean(errorMessage)}
                        className="min-h-[48px] rounded-xl border-border-strong bg-surface pl-10 pr-3.5 text-base text-ink-primary placeholder:text-ink-muted md:text-sm"
                      />
                    </div>
                  </div>

                  <Button
                    type="submit"
                    disabled={isBusy || !hasSupabaseConfig}
                    className="min-h-[48px] w-full gap-2 rounded-xl bg-primary px-4 text-sm font-semibold text-primary-foreground hover:bg-blue-primary-hover"
                  >
                    {pendingAction === "send" ? (
                      <SpinnerIcon className="size-4 animate-spin" />
                    ) : null}
                    <span>
                      {pendingAction === "send"
                        ? "Mengirim kode OTP..."
                        : "Kirim kode OTP"}
                    </span>
                  </Button>
                </form>

                <div className="flex items-center gap-3">
                  <Separator className="flex-1" />
                  <span className="shrink-0 text-xs font-medium text-ink-muted">
                    atau
                  </span>
                  <Separator className="flex-1" />
                </div>

                <div className="space-y-2.5">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={handleGoogleSignIn}
                    disabled={isBusy || !hasSupabaseConfig}
                    className="min-h-[48px] w-full gap-2.5 rounded-xl border-border-strong bg-surface px-4 text-sm font-semibold text-ink-primary hover:bg-surface-subtle"
                  >
                    {pendingAction === "google" ? (
                      <SpinnerIcon className="size-4 animate-spin" />
                    ) : (
                      <GoogleMark />
                    )}
                    <span>
                      {pendingAction === "google"
                        ? "Mengarahkan ke Google..."
                        : "Lanjut dengan Google"}
                    </span>
                  </Button>

                  <p className="text-center text-xs leading-relaxed text-ink-muted">
                    Gmail pribadi pakai Google. Akun @student.ums.ac.id pakai
                    OTP.
                  </p>
                </div>
              </m.div>
            )}

            {step === "otp" && (
              <m.form
                key="step-otp"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                transition={{ duration: 0.18 }}
                onSubmit={handleVerifySubmit}
                noValidate
                className="space-y-4"
              >
                <div className="space-y-2">
                  <Label
                    htmlFor={otpInputId}
                    className="text-sm font-semibold text-ink-primary"
                  >
                    Kode OTP 6 digit
                  </Label>
                  <OtpPinInput
                    id={otpInputId}
                    value={otpCode}
                    disabled={isBusy}
                    hasError={Boolean(errorMessage)}
                    shakeSeq={otpShakeSeq}
                    onChange={(next) => {
                      setOtpCode(next);
                      if (errorMessage) {
                        setErrorMessage(null);
                      }
                    }}
                    onFocusIndexChange={(slot) => {
                      setFocusedOtpSlot(slot);
                      setFocusedField(slot !== null ? "otp" : null);
                    }}
                  />
                </div>

                <Button
                  type="submit"
                  disabled={isBusy || !hasSupabaseConfig || otpCode.length !== 6}
                  className="min-h-[48px] w-full gap-2 rounded-xl bg-primary px-4 text-sm font-semibold text-primary-foreground hover:bg-blue-primary-hover"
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

                <div className="flex items-center justify-between gap-2 pt-0.5">
                  <button
                    type="button"
                    disabled={isBusy || resendCooldown > 0 || !hasSupabaseConfig}
                    onClick={() => void requestOtp(targetEmail, "resend")}
                    className={cn(
                      "inline-flex min-h-[44px] items-center rounded-lg px-2 text-xs font-semibold tabular-nums transition-colors",
                      resendCooldown > 0 || isBusy
                        ? "text-ink-muted"
                        : "text-ink-secondary hover:bg-surface-subtle hover:text-ink-primary",
                    )}
                  >
                    {pendingAction === "resend"
                      ? "Mengirim ulang..."
                      : resendCooldown > 0
                        ? `Kirim ulang (${resendCooldown} dtk)`
                        : "Kirim ulang kode"}
                  </button>

                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={handleChangeEmail}
                    className="inline-flex min-h-[44px] items-center rounded-lg px-2 text-xs font-semibold text-primary transition-colors hover:bg-blue-soft disabled:opacity-50"
                  >
                    Ganti email
                  </button>
                </div>
              </m.form>
            )}

            {step === "nim" && (
              <m.form
                key="step-nim"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                transition={{ duration: 0.18 }}
                onSubmit={handleNimSubmit}
                noValidate
                className="space-y-4"
              >
                <div className="space-y-1.5">
                  <Label
                    htmlFor={nimInputId}
                    className="text-sm font-semibold text-ink-primary"
                  >
                    NIM Mahasiswa
                  </Label>
                  <div className="relative flex items-center">
                    <IdCardIcon className="pointer-events-none absolute left-3.5 size-[18px] text-ink-muted" />
                    <Input
                      id={nimInputId}
                      type="text"
                      autoCapitalize="characters"
                      autoComplete="off"
                      maxLength={10}
                      value={nimInput}
                      onFocus={() => setFocusedField("nim")}
                      onBlur={() => setFocusedField(null)}
                      onChange={(event) => {
                        const cleaned = event.target.value
                          .replace(/[^a-zA-Z0-9]/g, "")
                          .toUpperCase()
                          .slice(0, 10);
                        setNimInput(cleaned);
                        if (errorMessage) {
                          setErrorMessage(null);
                        }
                      }}
                      placeholder="Contoh: L200260001"
                      disabled={isBusy}
                      required
                      aria-invalid={Boolean(errorMessage)}
                      aria-describedby={nimHintId}
                      className="min-h-[48px] rounded-xl border-border-strong bg-surface pl-10 pr-3.5 text-base font-semibold uppercase tracking-wide tabular-nums text-ink-primary placeholder:font-normal placeholder:normal-case placeholder:tracking-normal placeholder:text-ink-muted md:text-sm"
                    />
                  </div>
                  <p id={nimHintId} className="text-xs text-ink-muted">
                    Khusus email @student.ums.ac.id angkatan 26 ke atas.
                  </p>
                </div>

                <Button
                  type="submit"
                  disabled={isBusy || nimInput.trim().length < 10}
                  className="min-h-[48px] w-full gap-2 rounded-xl bg-primary px-4 text-sm font-semibold text-primary-foreground hover:bg-blue-primary-hover"
                >
                  {pendingAction === "nim" ? (
                    <SpinnerIcon className="size-4 animate-spin" />
                  ) : null}
                  <span>
                    {pendingAction === "nim"
                      ? "Menyimpan NIM..."
                      : "Simpan & Lanjutkan"}
                  </span>
                </Button>
              </m.form>
            )}
          </AnimatePresence>
        </section>
      </div>
    </div>
  );
}
