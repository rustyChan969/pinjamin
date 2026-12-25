import type { Metadata } from "next";
import { AlertCircleIcon } from "@/components/icons";
import { LoginCard } from "@/components/auth/LoginCard";
import {
  HistoryView,
  type CompletedLoanSummary,
  type DonatedItemSummary,
} from "@/components/history/HistoryView";
import { NavBadgeSync } from "@/components/layout/NavBadgeProvider";
import { getVerifiedClaims } from "@/lib/auth/session";
import { publicEnv } from "@/lib/config/env";
import type {
  ItemCategory,
  ItemCondition,
  ReturnCondition,
} from "@/lib/domain/constants";
import { getWibDateString } from "@/lib/domain/dates";
import { isValidEmail } from "@/lib/domain/validation";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import type { ItemStatus, Profile } from "@/types/database";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Riwayat",
  description:
    "Riwayat pinjaman selesai, dibatalkan, dan barang yang kamu donasikan di pinjam.in.",
};

interface RawOpenLoanRow {
  id: string;
  due_date: string;
}

interface RawCompletedLoanItemRow {
  id: string;
  quantity: number;
  return_condition: ReturnCondition | null;
  items:
    | { id: string; name: string }
    | Array<{ id: string; name: string }>
    | null;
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

export default async function HistoryPage() {
  const hasSupabaseConfig = Boolean(
    publicEnv.supabaseUrl && publicEnv.supabasePublishableKey,
  );

  if (!hasSupabaseConfig) {
    return (
      <section className="mx-auto max-w-xl rounded-2xl border border-status-danger-text/30 bg-status-danger-bg p-5 sm:p-6">
        <div className="flex items-start gap-3">
          <AlertCircleIcon className="mt-0.5 size-5 shrink-0 text-status-danger-text" />
          <div className="space-y-3">
            <h1 className="font-heading text-xl font-bold text-ink-primary">
              Layanan riwayat sementara belum tersedia
            </h1>
            <p className="text-sm leading-relaxed text-ink-secondary">
              Sistem belum terhubung ke layanan data. Muat ulang beberapa saat
              lagi atau hubungi pengelola.
            </p>
            <a
              href="/riwayat"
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
    console.error(
      "[riwayat] Failed to resolve session:",
      error instanceof Error ? error.name : "unknown",
    );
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
              Gagal memuat halaman riwayat
            </h1>
            <p className="text-sm leading-relaxed text-ink-secondary">
              {authLoadError}
            </p>
            <a
              href="/riwayat"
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
            nextPath="/riwayat"
            heading="Masuk untuk melihat riwayat"
            description="Catatan pinjaman selesai, dibatalkan, dan barang yang kamu donasikan tampil setelah kamu masuk."
          />
        </div>
      </>
    );
  }

  const todayWib = getWibDateString();
  let hasValidProfile = false;
  let activeLoansCount = 0;
  let hasOverdue = false;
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
        .select("id, email")
        .eq("id", claims.userId)
        .maybeSingle(),
      supabase
        .from("loans")
        .select("id, due_date")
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
        .limit(30),
      supabase
        .from("items")
        .select(
          "id, name, category, condition, quantity_total, quantity_available, status, created_at",
        )
        .eq("donor_id", claims.userId)
        .order("created_at", { ascending: false })
        .limit(30),
    ]);

    const profile = profileResult.data as Pick<Profile, "id" | "email"> | null;
    if (!profileResult.error && profile && isValidEmail(profile.email)) {
      hasValidProfile = true;
    }

    if (hasValidProfile) {
      if (!openLoansResult.error && openLoansResult.data) {
        const openLoans = openLoansResult.data as RawOpenLoanRow[];
        activeLoansCount = openLoans.length;
        hasOverdue = openLoans.some((loan) => loan.due_date < todayWib);
      }

      if (completedLoansResult.error) {
        console.error(
          "[riwayat] completed loans query failed:",
          completedLoansResult.error.code ?? "unknown",
        );
        completedLoansError =
          "Riwayat pinjaman belum dapat diambil saat ini. Coba muat ulang beberapa saat lagi.";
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
          "[riwayat] donations query failed:",
          donationsResult.error.code ?? "unknown",
        );
        donationsError =
          "Riwayat donasi belum dapat diambil saat ini. Coba muat ulang beberapa saat lagi.";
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
      "[riwayat] Unexpected error loading history:",
      error instanceof Error ? error.name : "unknown",
    );
    hasValidProfile = true;
    const fallbackMessage =
      "Terjadi kendala saat memuat data riwayat. Silakan muat ulang halaman.";
    completedLoansError = completedLoansError ?? fallbackMessage;
    donationsError = donationsError ?? fallbackMessage;
  }

  if (!hasValidProfile) {
    return (
      <>
        <NavBadgeSync activeLoansCount={0} hasOverdue={false} />
        <div className="py-2 sm:py-6">
          <LoginCard
            nextPath="/riwayat"
            heading="Masuk untuk melihat riwayat"
            description="Catatan pinjaman selesai, dibatalkan, dan barang yang kamu donasikan tampil setelah kamu masuk."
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
      <HistoryView
        completedLoans={completedLoans}
        completedLoansError={completedLoansError}
        donations={donations}
        donationsError={donationsError}
      />
    </>
  );
}
