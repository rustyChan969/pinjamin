import type { Metadata } from "next";
import { AlertCircleIcon } from "@/components/icons";
import { LoginCard } from "@/components/auth/LoginCard";
import { NavBadgeSync } from "@/components/layout/NavBadgeProvider";
import {
  ReturnManager,
  type OpenLoanWithItems,
} from "@/components/returns/ReturnManager";
import { getVerifiedClaims } from "@/lib/auth/session";
import { publicEnv } from "@/lib/config/env";
import { getWibDateString } from "@/lib/domain/dates";
import { isValidEmail } from "@/lib/domain/validation";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import type { LoanItem, LoanStatus, Profile } from "@/types/database";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Kembalikan",
  description:
    "Catat pengembalian barang, laporkan kendala, atau batalkan pinjaman dalam 15 menit pertama.",
};

interface RawLoanItemRow extends LoanItem {
  items:
    | {
        id: string;
        name: string;
        category: string;
        photo_url: string | null;
        location_label: string;
        locker_slot_code: string | null;
      }
    | Array<{
        id: string;
        name: string;
        category: string;
        photo_url: string | null;
        location_label: string;
        locker_slot_code: string | null;
      }>
    | null;
}

interface RawOpenLoanRow {
  id: string;
  borrower_id: string;
  loan_code: string;
  due_date: string;
  notes: string | null;
  status: LoanStatus;
  borrowed_at: string;
  completed_at: string | null;
  cancelled_at: string | null;
  loan_items: RawLoanItemRow[] | null;
}

function mapLoansQueryError(code: string | undefined): string {
  if (code === "PGRST205" || code === "42P01") {
    return "Tabel transaksi pinjaman belum tersedia di basis data. Terapkan migrasi Supabase terlebih dahulu lalu muat ulang halaman ini.";
  }
  return "Tidak dapat mengambil daftar pinjaman aktif saat ini. Silakan coba muat ulang beberapa saat lagi.";
}

function normalizeJoinedItem(
  relation: RawLoanItemRow["items"],
): OpenLoanWithItems["loan_items"][number]["item"] {
  if (!relation) {
    return null;
  }
  if (Array.isArray(relation)) {
    return relation[0] ?? null;
  }
  return relation;
}

export default async function ReturnsPage() {
  const rackLocation = publicEnv.rackLocation;
  const hasSupabaseConfig = Boolean(
    publicEnv.supabaseUrl && publicEnv.supabasePublishableKey,
  );
  const todayWib = getWibDateString();

  if (!hasSupabaseConfig) {
    return (
      <section className="mx-auto max-w-xl rounded-2xl border border-status-danger-text/30 bg-status-danger-bg p-5 text-status-danger-text sm:p-6">
        <div className="flex items-start gap-3">
          <AlertCircleIcon className="mt-0.5 size-5 shrink-0" />
          <div className="space-y-3">
            <h1 className="font-heading text-xl font-bold text-ink-primary">
              Layanan pengembalian sementara belum tersedia
            </h1>
            <p className="text-sm leading-relaxed text-ink-secondary">
              Sistem sedang belum terhubung ke layanan data. Silakan muat ulang
              halaman beberapa saat lagi atau hubungi pengelola.
            </p>
            <a
              href="/kembalikan"
              className="inline-flex min-h-[44px] items-center justify-center rounded-xl border border-border-strong bg-surface px-4 text-sm font-semibold text-ink-primary transition-colors hover:bg-surface-subtle"
            >
              Muat ulang halaman
            </a>
          </div>
        </div>
      </section>
    );
  }

  let claims = null;
  let authLoadError: string | null = null;

  try {
    claims = await getVerifiedClaims();
  } catch (error) {
    console.error("Failed to resolve student session on returns page:", error);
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
              Gagal memuat halaman pengembalian
            </h1>
            <p className="text-sm leading-relaxed text-ink-secondary">
              {authLoadError}
            </p>
            <a
              href="/kembalikan"
              className="inline-flex min-h-[44px] items-center justify-center rounded-xl border border-border-strong bg-surface px-4 text-sm font-semibold text-ink-primary transition-colors hover:bg-surface-subtle"
            >
              Muat ulang halaman
            </a>
          </div>
        </div>
      </section>
    );
  }

  if (!claims) {
    return (
      <>
        <NavBadgeSync activeLoansCount={0} hasOverdue={false} />
        <div className="py-2 sm:py-6">
          <LoginCard
            nextPath="/kembalikan"
            heading="Masuk untuk mengelola pengembalian"
            description="Daftar barang yang sedang kamu pinjam, pengembalian mandiri, dan pembatalan 15 menit pertama tersedia setelah kamu masuk."
          />
        </div>
      </>
    );
  }

  let initialLoans: OpenLoanWithItems[] = [];
  let loadError: string | null = null;
  let hasValidProfile = false;

  try {
    const supabase = await createServerSupabaseClient();
    const [profileResult, loansResult] = await Promise.all([
      supabase
        .from("profiles")
        .select("id, email")
        .eq("id", claims.userId)
        .maybeSingle(),
      supabase
        .from("loans")
        .select(
          "id, borrower_id, loan_code, due_date, notes, status, borrowed_at, completed_at, cancelled_at, loan_items(id, loan_id, item_id, quantity, return_status, return_condition, return_notes, return_photo_url, returned_at, items(id, name, category, photo_url, location_label, locker_slot_code))",
        )
        .eq("borrower_id", claims.userId)
        .in("status", ["active", "partially_returned"])
        .order("due_date", { ascending: true })
        .order("borrowed_at", { ascending: false }),
    ]);

    const profile = profileResult.data as Pick<Profile, "id" | "email"> | null;
    if (!profileResult.error && profile && isValidEmail(profile.email)) {
      hasValidProfile = true;
    }

    if (hasValidProfile) {
      if (loansResult.error) {
        console.error(
          "Failed to fetch open student loans:",
          loansResult.error.code,
          loansResult.error.message,
        );
        loadError = mapLoansQueryError(loansResult.error.code);
      } else if (loansResult.data) {
        initialLoans = (loansResult.data as RawOpenLoanRow[]).map((loan) => ({
          id: loan.id,
          borrower_id: loan.borrower_id,
          loan_code: loan.loan_code,
          due_date: loan.due_date,
          notes: loan.notes,
          status: loan.status,
          borrowed_at: loan.borrowed_at,
          completed_at: loan.completed_at,
          cancelled_at: loan.cancelled_at,
          loan_items: (loan.loan_items ?? []).map((line) => ({
            id: line.id,
            loan_id: line.loan_id,
            item_id: line.item_id,
            quantity: line.quantity,
            return_status: line.return_status,
            return_condition: line.return_condition,
            return_notes: line.return_notes,
            return_photo_url: line.return_photo_url,
            returned_at: line.returned_at,
            item: normalizeJoinedItem(line.items),
          })),
        }));
      }
    }
  } catch (error) {
    console.error("Unexpected error loading returns page:", error);
    hasValidProfile = true;
    loadError =
      "Terjadi kendala saat menghubungkan ke basis data pinjaman. Silakan coba muat ulang halaman.";
  }

  if (!hasValidProfile) {
    return (
      <>
        <NavBadgeSync activeLoansCount={0} hasOverdue={false} />
        <div className="py-2 sm:py-6">
          <LoginCard
            nextPath="/kembalikan"
            heading="Masuk untuk mengelola pengembalian"
            description="Daftar barang yang sedang kamu pinjam, pengembalian mandiri, dan pembatalan 15 menit pertama tersedia setelah kamu masuk."
          />
        </div>
      </>
    );
  }

  const activeLoansCount = initialLoans.length;
  const hasOverdue = initialLoans.some((loan) => loan.due_date < todayWib);
  const initialNowMs = new Date().getTime();

  return (
    <>
      <NavBadgeSync
        activeLoansCount={activeLoansCount}
        hasOverdue={hasOverdue}
      />
      <ReturnManager
        initialLoans={initialLoans}
        userId={claims.userId}
        todayWib={todayWib}
        rackLocation={rackLocation}
        loadError={loadError}
        initialNowMs={initialNowMs}
      />
    </>
  );
}
