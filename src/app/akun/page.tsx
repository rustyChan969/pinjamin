import type { Metadata } from "next";
import { AlertCircleIcon } from "@/components/icons";
import {
  AccountView,
  type CompletedLoanSummary,
  type DonatedItemSummary,
} from "@/components/account/AccountView";
import { HelpRackCard } from "@/components/account/HelpRackCard";
import { LoginCard } from "@/components/auth/LoginCard";
import { NavBadgeSync } from "@/components/layout/NavBadgeProvider";
import { getVerifiedClaims } from "@/lib/auth/session";
import { publicEnv } from "@/lib/config/env";
import { getWibDateString } from "@/lib/domain/dates";
import { isValidEmail } from "@/lib/domain/validation";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import type {
  ItemCategory,
  ItemCondition,
  ReturnCondition,
} from "@/lib/domain/constants";
import type { ItemStatus, Profile } from "@/types/database";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Akun",
  description:
    "Profil akun, kuota pinjaman aktif, riwayat pinjaman selesai, riwayat donasi, dan kontak PIC pinjam.in.",
};

interface RawOpenLoanRow {
  id: string;
  due_date: string;
  loan_items: Array<{
    quantity: number;
    return_status: "borrowed" | "returned";
  }> | null;
}

interface RawCompletedLoanItemRow {
  id: string;
  quantity: number;
  return_condition: ReturnCondition | null;
  items: { id: string; name: string } | Array<{ id: string; name: string }> | null;
}

interface RawCompletedLoanRow {
  id: string;
  loan_code: string;
  status: "completed" | "cancelled";
  due_date: string;
  borrowed_at: string;
  completed_at: string | null;
  cancelled_at: string | null;
  loan_items: RawCompletedLoanItemRow[] | null;
}

interface RawDonationRow {
  id: string;
  name: string;
  category: ItemCategory;
  condition: ItemCondition;
  quantity_total: number;
  quantity_available: number;
  status: ItemStatus;
  created_at: string;
}

function mapQueryError(code: string | undefined, resourceLabel: string): string {
  if (code === "PGRST205" || code === "42P01") {
    return `Tabel ${resourceLabel} belum tersedia di basis data. Terapkan migrasi Supabase terlebih dahulu lalu muat ulang halaman ini.`;
  }
  return `Tidak dapat mengambil ${resourceLabel} saat ini. Silakan coba muat ulang beberapa saat lagi.`;
}

function extractItemName(
  relation: RawCompletedLoanItemRow["items"],
): string | null {
  if (!relation) {
    return null;
  }
  if (Array.isArray(relation)) {
    return relation[0]?.name ?? null;
  }
  return relation.name ?? null;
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
                Sistem sedang belum terhubung ke layanan data. Silakan muat
                ulang halaman beberapa saat lagi atau hubungi pengelola.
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
      "[akun] Failed to resolve student session:",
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
            description="Gunakan akun Google atau kode OTP 6 digit ke email aktif kamu untuk melihat kuota pinjaman, riwayat, dan profil akun."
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

  let completedLoans: CompletedLoanSummary[] = [];
  let completedLoansError: string | null = null;

  let donations: DonatedItemSummary[] = [];
  let donationsError: string | null = null;

  try {
    const supabase = await createServerSupabaseClient();
    const [
      profileResult,
      openLoansResult,
      completedLoansResult,
      donationsResult,
    ] = await Promise.all([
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
      supabase
        .from("loans")
        .select(
          "id, loan_code, status, due_date, borrowed_at, completed_at, cancelled_at, loan_items(id, quantity, return_condition, items(id, name))",
        )
        .eq("borrower_id", claims.userId)
        .in("status", ["completed", "cancelled"])
        .order("borrowed_at", { ascending: false })
        .limit(10),
      supabase
        .from("items")
        .select(
          "id, name, category, condition, quantity_total, quantity_available, status, created_at",
        )
        .eq("donor_id", claims.userId)
        .order("created_at", { ascending: false })
        .limit(10),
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
        openLoansError = mapQueryError(
          openLoansResult.error.code,
          "kuota pinjaman aktif",
        );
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

      if (completedLoansResult.error) {
        console.error(
          "[akun] completed loans query failed:",
          completedLoansResult.error.code ?? "unknown",
        );
        completedLoansError = mapQueryError(
          completedLoansResult.error.code,
          "riwayat pinjaman selesai",
        );
      } else if (completedLoansResult.data) {
        completedLoans = (
          completedLoansResult.data as RawCompletedLoanRow[]
        ).map((loan) => ({
          id: loan.id,
          loan_code: loan.loan_code,
          status: loan.status,
          due_date: loan.due_date,
          borrowed_at: loan.borrowed_at,
          completed_at: loan.completed_at,
          cancelled_at: loan.cancelled_at,
          items: (loan.loan_items ?? []).map((line) => ({
            id: line.id,
            name: extractItemName(line.items),
            quantity: line.quantity,
            return_condition: line.return_condition,
          })),
        }));
      }

      if (donationsResult.error) {
        console.error(
          "[akun] donations query failed:",
          donationsResult.error.code ?? "unknown",
        );
        donationsError = mapQueryError(
          donationsResult.error.code,
          "riwayat donasi",
        );
      } else if (donationsResult.data) {
        donations = (donationsResult.data as RawDonationRow[]).map((item) => ({
          id: item.id,
          name: item.name,
          category: item.category,
          condition: item.condition,
          quantity_total: item.quantity_total,
          quantity_available: item.quantity_available,
          status: item.status,
          created_at: item.created_at,
        }));
      }
    }
  } catch (error) {
    console.error(
      "[akun] Unexpected error loading account data:",
      error instanceof Error ? error.name : "unknown",
    );
    const fallbackMessage =
      "Terjadi kendala saat menghubungkan ke basis data. Silakan muat ulang halaman.";
    openLoansError = openLoansError ?? fallbackMessage;
    completedLoansError = completedLoansError ?? fallbackMessage;
    donationsError = donationsError ?? fallbackMessage;
  }

  if (!profile) {
    return (
      <>
        <NavBadgeSync activeLoansCount={0} hasOverdue={false} />
        <div className="mx-auto max-w-2xl space-y-5">
          <LoginCard
            nextPath="/akun"
            heading="Masuk ke akun pinjam.in"
            description="Gunakan akun Google atau kode OTP 6 digit ke email aktif kamu untuk melihat kuota pinjaman, riwayat, dan profil akun."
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
        completedLoans={completedLoans}
        completedLoansError={completedLoansError}
        donations={donations}
        donationsError={donationsError}
        rackLocation={rackLocation}
        picContactUrl={picContactUrl}
        picEmail={picEmail}
      />
    </>
  );
}
