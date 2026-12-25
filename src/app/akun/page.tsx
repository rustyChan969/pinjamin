import type { Metadata } from "next";
import { AccountView } from "@/components/account/AccountView";
import { HelpRackCard } from "@/components/account/HelpRackCard";
import { LoginCard } from "@/components/auth/LoginCard";
import { AlertCircleIcon } from "@/components/icons";
import { NavBadgeSync } from "@/components/layout/NavBadgeProvider";
import { getVerifiedClaims } from "@/lib/auth/session";
import { publicEnv } from "@/lib/config/env";
import { getWibDateString } from "@/lib/domain/dates";
import { isValidEmail } from "@/lib/domain/validation";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import type { Profile } from "@/types/database";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Akun",
  description:
    "Profil akun, kuota pinjaman aktif, lokasi rak, dan kontak pengelola pinjam.in.",
};

interface RawOpenLoanRow {
  id: string;
  due_date: string;
  loan_items: Array<{
    quantity: number;
    return_status: "borrowed" | "returned";
  }> | null;
}

export default async function AccountPage() {
  const rackLocation = publicEnv.rackLocation;
  const picContactUrl = publicEnv.picContactUrl;
  const picEmail = publicEnv.picEmail;
  const hasSupabaseConfig = Boolean(
    publicEnv.supabaseUrl && publicEnv.supabasePublishableKey,
  );

  if (!hasSupabaseConfig) {
    return (
      <div className="mx-auto max-w-2xl space-y-5">
        <section className="rounded-2xl border border-status-danger-text/30 bg-status-danger-bg p-5 sm:p-6">
          <div className="flex items-start gap-3">
            <AlertCircleIcon className="mt-0.5 size-5 shrink-0 text-status-danger-text" />
            <div className="space-y-3">
              <h1 className="font-heading text-xl font-bold text-ink-primary">
                Layanan akun sementara belum tersedia
              </h1>
              <p className="text-sm leading-relaxed text-ink-secondary">
                Sistem sedang belum terhubung ke layanan data. Muat ulang
                halaman beberapa saat lagi atau hubungi pengelola.
              </p>
              <a
                href="/akun"
                className="inline-flex min-h-[44px] items-center justify-center rounded-xl border border-border-strong bg-surface px-4 text-sm font-semibold text-ink-primary transition-colors hover:bg-surface-subtle"
              >
                Muat ulang halaman
              </a>
            </div>
          </div>
        </section>

        <HelpRackCard
          rackLocation={rackLocation}
          picContactUrl={picContactUrl}
          picEmail={picEmail}
        />
      </div>
    );
  }

  let claims = null;
  let authLoadError: string | null = null;

  try {
    claims = await getVerifiedClaims();
  } catch (error) {
    console.error(
      "[akun] Failed to resolve session:",
      error instanceof Error ? error.name : "unknown",
    );
    authLoadError =
      "Terjadi kendala saat memeriksa sesi akun. Silakan muat ulang halaman.";
  }

  if (authLoadError) {
    return (
      <div className="mx-auto max-w-2xl space-y-5">
        <section className="rounded-2xl border border-status-danger-text/30 bg-status-danger-bg p-5 sm:p-6">
          <div className="flex items-start gap-3">
            <AlertCircleIcon className="mt-0.5 size-5 shrink-0 text-status-danger-text" />
            <div className="space-y-3">
              <h1 className="font-heading text-xl font-bold text-ink-primary">
                Gagal memuat halaman akun
              </h1>
              <p className="text-sm leading-relaxed text-ink-secondary">
                {authLoadError}
              </p>
              <a
                href="/akun"
                className="inline-flex min-h-[44px] items-center justify-center rounded-xl border border-border-strong bg-surface px-4 text-sm font-semibold text-ink-primary transition-colors hover:bg-surface-subtle"
              >
                Muat ulang halaman
              </a>
            </div>
          </div>
        </section>

        <HelpRackCard
          rackLocation={rackLocation}
          picContactUrl={picContactUrl}
          picEmail={picEmail}
        />
      </div>
    );
  }

  if (!claims) {
    return (
      <>
        <NavBadgeSync activeLoansCount={0} hasOverdue={false} />
        <div className="mx-auto max-w-2xl space-y-5">
          <LoginCard
            nextPath="/akun"
            heading="Masuk ke akun pinjam.in"
            description="Masuk dengan Google atau kode OTP 6 digit ke email aktif untuk melihat kuota pinjaman dan profil akun."
          />

          <HelpRackCard
            rackLocation={rackLocation}
            picContactUrl={picContactUrl}
            picEmail={picEmail}
          />
        </div>
      </>
    );
  }

  const todayWib = getWibDateString();
  let profile: Profile | null = null;
  let activeLoansCount = 0;
  let activeUnitsCount = 0;
  let hasOverdue = false;
  let openLoansError: string | null = null;

  try {
    const supabase = await createServerSupabaseClient();
    const [profileResult, openLoansResult] = await Promise.all([
      supabase
        .from("profiles")
        .select("id, email, nim, full_name, role, created_at")
        .eq("id", claims.userId)
        .maybeSingle(),
      supabase
        .from("loans")
        .select("id, due_date, loan_items(quantity, return_status)")
        .eq("borrower_id", claims.userId)
        .in("status", ["active", "partially_returned"]),
    ]);

    const fetchedProfile = profileResult.data as Profile | null;
    if (
      !profileResult.error &&
      fetchedProfile &&
      isValidEmail(fetchedProfile.email)
    ) {
      profile = fetchedProfile;
    }

    if (profile) {
      if (openLoansResult.error) {
        console.error(
          "[akun] open loans query failed:",
          openLoansResult.error.code ?? "unknown",
        );
        openLoansError =
          "Kuota pinjaman aktif belum dapat diambil saat ini. Coba muat ulang beberapa saat lagi.";
      } else if (openLoansResult.data) {
        const openLoans = openLoansResult.data as RawOpenLoanRow[];
        activeLoansCount = openLoans.length;
        hasOverdue = openLoans.some((loan) => loan.due_date < todayWib);
        activeUnitsCount = openLoans.reduce((total, loan) => {
          const borrowedUnits = (loan.loan_items ?? []).reduce((sum, line) => {
            return line.return_status === "borrowed" ? sum + line.quantity : sum;
          }, 0);
          return total + borrowedUnits;
        }, 0);
      }
    }
  } catch (error) {
    console.error(
      "[akun] Unexpected error loading account data:",
      error instanceof Error ? error.name : "unknown",
    );
    openLoansError =
      "Terjadi kendala saat mengambil data akun. Silakan muat ulang halaman.";
  }

  if (!profile) {
    return (
      <>
        <NavBadgeSync activeLoansCount={0} hasOverdue={false} />
        <div className="mx-auto max-w-2xl space-y-5">
          <LoginCard
            nextPath="/akun"
            heading="Masuk ke akun pinjam.in"
            description="Masuk dengan Google atau kode OTP 6 digit ke email aktif untuk melihat kuota pinjaman dan profil akun."
          />

          <HelpRackCard
            rackLocation={rackLocation}
            picContactUrl={picContactUrl}
            picEmail={picEmail}
          />
        </div>
      </>
    );
  }

  return (
    <>
      <NavBadgeSync
        activeLoansCount={activeLoansCount}
        hasOverdue={hasOverdue}
      />
      <AccountView
        email={claims.email}
        nim={profile.nim}
        initialFullName={profile.full_name}
        activeLoansCount={activeLoansCount}
        activeUnitsCount={activeUnitsCount}
        hasOverdue={hasOverdue}
        openLoansError={openLoansError}
        rackLocation={rackLocation}
        picContactUrl={picContactUrl}
        picEmail={picEmail}
      />
    </>
  );
}
