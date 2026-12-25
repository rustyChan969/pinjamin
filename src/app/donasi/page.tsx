import type { Metadata } from "next";
import { AlertCircleIcon } from "@/components/icons";
import { LoginCard } from "@/components/auth/LoginCard";
import { DonateForm } from "@/components/donate/DonateForm";
import { NavBadgeSync } from "@/components/layout/NavBadgeProvider";
import { getCurrentStudentRead } from "@/lib/auth/session";
import { publicEnv } from "@/lib/config/env";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Donasi",
  description:
    "Donasikan barang layak pakai untuk dipinjam bersama mahasiswa UMS di pinjam.in.",
};

export default async function DonatePage() {
  const rackLocation = publicEnv.rackLocation;
  const hasSupabaseConfig = Boolean(
    publicEnv.supabaseUrl && publicEnv.supabasePublishableKey,
  );

  if (!hasSupabaseConfig) {
    return (
      <section className="mx-auto max-w-xl rounded-2xl border border-status-danger-text/30 bg-status-danger-bg p-5 text-status-danger-text sm:p-6">
        <div className="flex items-start gap-3">
          <AlertCircleIcon className="mt-0.5 size-5 shrink-0" />
          <div className="space-y-3">
            <h1 className="font-heading text-xl font-bold text-ink-primary">
              Layanan donasi sementara belum tersedia
            </h1>
            <p className="text-sm leading-relaxed text-ink-secondary">
              Sistem sedang belum terhubung ke layanan data. Silakan muat ulang
              halaman beberapa saat lagi atau hubungi pengelola.
            </p>
            <a
              href="/donasi"
              className="inline-flex min-h-[44px] items-center justify-center rounded-xl border border-border-strong bg-surface px-4 text-sm font-semibold text-ink-primary transition-colors hover:bg-surface-subtle"
            >
              Muat ulang halaman
            </a>
          </div>
        </div>
      </section>
    );
  }

  let student = null;
  let authLoadError: string | null = null;

  try {
    student = await getCurrentStudentRead();
  } catch (error) {
    console.error("Failed to resolve student session on donate page:", error);
    authLoadError =
      "Terjadi kendala saat memeriksa sesi akun. Silakan muat ulang halaman.";
  }

  if (authLoadError) {
    return (
      <section className="mx-auto max-w-xl rounded-2xl border border-status-danger-text/30 bg-status-danger-bg p-5 sm:p-6">
        <div className="flex items-start gap-3">
          <AlertCircleIcon className="mt-0.5 size-5 shrink-0 text-status-danger-text" />
          <div className="space-y-3">
            <h1 className="font-heading text-xl font-bold text-ink-primary">
              Gagal memuat halaman donasi
            </h1>
            <p className="text-sm leading-relaxed text-ink-secondary">
              {authLoadError}
            </p>
            <a
              href="/donasi"
              className="inline-flex min-h-[44px] items-center justify-center rounded-xl border border-border-strong bg-surface px-4 text-sm font-semibold text-ink-primary transition-colors hover:bg-surface-subtle"
            >
              Muat ulang halaman
            </a>
          </div>
        </div>
      </section>
    );
  }

  if (!student) {
    return (
      <>
        <NavBadgeSync activeLoansCount={0} hasOverdue={false} />
        <div className="py-2 sm:py-6">
          <LoginCard
            nextPath="/donasi"
            heading="Masuk untuk mendonasikan barang"
            description="Masuk dengan akun Google atau kode OTP email untuk mengunggah foto dan mencatat barang donasi."
          />
        </div>
      </>
    );
  }

  return (
    <DonateForm
      userId={student.userId}
      studentEmail={student.email}
      studentNim={student.profile.nim}
      studentFullName={student.profile.full_name}
      rackLocation={rackLocation}
    />
  );
}
