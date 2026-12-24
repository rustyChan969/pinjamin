import type { Metadata } from "next";
import Link from "next/link";
import { AlertCircle, LockKeyhole } from "lucide-react";
import { DonateForm } from "@/components/donate/DonateForm";
import { AppShell } from "@/components/layout/AppShell";
import { getCurrentStudent } from "@/lib/auth/session";
import { publicEnv } from "@/lib/config/env";
import { getWibDateString } from "@/lib/domain/dates";
import { createServerSupabaseClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Donasi",
  description:
    "Donasikan barang layak pakai untuk dipinjam bersama mahasiswa UMS di pinjam.in.",
};

interface OpenLoanSummaryRow {
  id: string;
  due_date: string;
}

export default async function DonatePage() {
  const rackLocation = publicEnv.rackLocation;
  const hasSupabaseConfig = Boolean(
    publicEnv.supabaseUrl && publicEnv.supabasePublishableKey,
  );

  if (!hasSupabaseConfig) {
    return (
      <AppShell>
        <section className="mx-auto max-w-xl rounded-2xl border border-status-danger-text/30 bg-status-danger-bg p-5 text-status-danger-text sm:p-6">
          <div className="flex items-start gap-3">
            <AlertCircle
              aria-hidden="true"
              className="mt-0.5 size-5 shrink-0"
            />
            <div className="space-y-3">
              <h1 className="font-heading text-xl font-bold text-ink-primary">
                Koneksi basis data belum tersedia
              </h1>
              <p className="text-sm leading-relaxed text-ink-secondary">
                Lengkapi konfigurasi NEXT_PUBLIC_SUPABASE_URL dan
                NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY untuk membuka formulir
                donasi barang.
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
      </AppShell>
    );
  }

  let student = null;
  let authLoadError: string | null = null;

  try {
    student = await getCurrentStudent();
  } catch (error) {
    console.error("Failed to resolve student session on donate page:", error);
    authLoadError =
      "Terjadi kendala saat memeriksa sesi akun. Silakan muat ulang halaman.";
  }

  if (authLoadError) {
    return (
      <AppShell>
        <section className="mx-auto max-w-xl rounded-2xl border border-status-danger-text/30 bg-status-danger-bg p-5 sm:p-6">
          <div className="flex items-start gap-3">
            <AlertCircle
              aria-hidden="true"
              className="mt-0.5 size-5 shrink-0 text-status-danger-text"
            />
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
      </AppShell>
    );
  }

  if (!student) {
    return (
      <AppShell>
        <section className="mx-auto max-w-lg rounded-2xl border border-border bg-surface-warm p-6 sm:p-7">
          <div className="flex size-11 items-center justify-center rounded-xl bg-blue-soft text-primary">
            <LockKeyhole aria-hidden="true" className="size-5" />
          </div>
          <h1 className="mt-4 font-heading text-2xl font-bold text-ink-primary">
            Masuk untuk mendonasikan barang
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-ink-secondary">
            Unggah foto dan pencatatan donasi barang hanya tersedia untuk akun
            mahasiswa UMS yang sudah masuk.
          </p>
          <div className="mt-5 flex flex-wrap gap-3">
            <Link
              href="/masuk?next=/donasi"
              className="inline-flex min-h-[44px] items-center justify-center rounded-xl bg-primary px-5 text-sm font-semibold text-primary-foreground transition-colors hover:bg-blue-primary-hover"
            >
              Masuk dengan Email UMS
            </Link>
            <Link
              href="/"
              className="inline-flex min-h-[44px] items-center justify-center rounded-xl border border-border-strong bg-surface px-4 text-sm font-semibold text-ink-primary transition-colors hover:bg-surface-subtle"
            >
              Lihat katalog
            </Link>
          </div>
        </section>
      </AppShell>
    );
  }

  let activeLoansCount = 0;
  let hasOverdue = false;

  try {
    const supabase = await createServerSupabaseClient();
    const { data, error } = await supabase
      .from("loans")
      .select("id, due_date")
      .eq("borrower_id", student.userId)
      .in("status", ["active", "partially_returned"]);

    if (!error && data) {
      const openLoans = data as OpenLoanSummaryRow[];
      const todayWib = getWibDateString();
      activeLoansCount = openLoans.length;
      hasOverdue = openLoans.some((loan) => loan.due_date < todayWib);
    } else if (error) {
      console.error(
        "Failed to load loan badge counts on donate page:",
        error.code,
      );
    }
  } catch (error) {
    console.error("Unexpected error loading loan counts on donate page:", error);
  }

  return (
    <AppShell activeLoansCount={activeLoansCount} hasOverdue={hasOverdue}>
      <DonateForm
        userId={student.userId}
        studentEmail={student.email}
        studentNim={student.profile.nim}
        studentFullName={student.profile.full_name}
        rackLocation={rackLocation}
      />
    </AppShell>
  );
}
