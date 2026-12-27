import type { Metadata } from "next";
import { CatalogView } from "@/components/catalog/CatalogView";
import { NavBadgeSync } from "@/components/layout/NavBadgeProvider";
import { getVerifiedClaims } from "@/lib/auth/session";
import { getPublishedCatalogItems } from "@/lib/catalog/cache";
import { publicEnv } from "@/lib/config/env";
import { getWibDateString } from "@/lib/domain/dates";
import {
  isValidEmail,
  needsStudentNimCompletion,
} from "@/lib/domain/validation";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import type { Item, Profile } from "@/types/database";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Katalog",
  description:
    "Lihat ketersediaan barang dan ajukan peminjaman mandiri di pinjam.in.",
};

interface OpenLoanRow {
  id: string;
  due_date: string;
  loan_items: Array<{
    quantity: number;
    return_status: string;
  }> | null;
}

function mapCatalogQueryError(code: string | undefined): string {
  if (code === "PGRST205" || code === "42P01") {
    return "Daftar barang belum dapat ditampilkan saat ini. Coba muat ulang beberapa saat lagi atau hubungi pengelola.";
  }
  return "Tidak dapat mengambil daftar barang saat ini. Silakan coba muat ulang beberapa saat lagi.";
}

export default async function HomePage() {
  const rackLocation = publicEnv.rackLocation;
  const hasSupabaseConfig = Boolean(
    publicEnv.supabaseUrl && publicEnv.supabasePublishableKey,
  );

  let initialItems: Item[] = [];
  let catalogError: string | null = null;
  let isAuthenticated = false;
  let needsNimCompletion = false;
  let studentEmail: string | null = null;
  let studentNim: string | null = null;
  let studentFullName: string | null = null;
  let activeLoansCount = 0;
  let activeBorrowedUnits = 0;
  let hasOverdue = false;

  if (!hasSupabaseConfig) {
    console.error("[catalog] Missing Supabase public environment configuration.");
    catalogError =
      "Layanan katalog sementara belum tersedia. Coba muat ulang halaman atau hubungi pengelola.";
  } else {
    try {
      // Local ES256 JWT verification (0 ms) so catalog, profile, and open loans run in 1 parallel batch.
      const claims = await getVerifiedClaims().catch((sessionError) => {
        console.error(
          "Failed to resolve student session on catalog page:",
          sessionError,
        );
        return null;
      });

      if (claims) {
        const supabase = await createServerSupabaseClient();
        const [catalogResult, profileResult, openLoansResult] =
          await Promise.all([
            getPublishedCatalogItems(),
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

        if (catalogResult.errorCode || catalogResult.errorMessage) {
          console.error(
            "Failed to fetch published catalog items:",
            catalogResult.errorCode,
            catalogResult.errorMessage,
          );
          catalogError = mapCatalogQueryError(catalogResult.errorCode);
        } else {
          initialItems = catalogResult.items;
        }

        const profile = profileResult.data as Profile | null;
        if (
          !profileResult.error &&
          profile &&
          isValidEmail(profile.email)
        ) {
          isAuthenticated = true;
          needsNimCompletion = needsStudentNimCompletion(
            profile.email,
            profile.nim,
          );
          studentEmail = claims.email;
          studentNim = profile.nim;
          studentFullName = profile.full_name;

          if (openLoansResult.error) {
            console.error(
              "Failed to fetch active student loans:",
              openLoansResult.error.code,
              openLoansResult.error.message,
            );
          } else if (openLoansResult.data) {
            const openLoans = openLoansResult.data as OpenLoanRow[];
            const todayWib = getWibDateString();

            activeLoansCount = openLoans.length;
            hasOverdue = openLoans.some((loan) => loan.due_date < todayWib);
            activeBorrowedUnits = openLoans.reduce((total, loan) => {
              const lineItems = loan.loan_items ?? [];
              const borrowedInLoan = lineItems.reduce(
                (sum, line) =>
                  line.return_status === "borrowed" ? sum + line.quantity : sum,
                0,
              );
              return total + borrowedInLoan;
            }, 0);
          }
        }
      } else {
        const catalogResult = await getPublishedCatalogItems();
        if (catalogResult.errorCode || catalogResult.errorMessage) {
          console.error(
            "Failed to fetch published catalog items:",
            catalogResult.errorCode,
            catalogResult.errorMessage,
          );
          catalogError = mapCatalogQueryError(catalogResult.errorCode);
        } else {
          initialItems = catalogResult.items;
        }
      }
    } catch (error) {
      console.error("Unexpected catalog server error:", error);
      catalogError =
        "Terjadi kendala saat menghubungkan ke basis data katalog. Silakan coba muat ulang halaman.";
    }
  }

  return (
    <>
      <NavBadgeSync
        activeLoansCount={activeLoansCount}
        hasOverdue={hasOverdue}
      />
      <CatalogView
        initialItems={initialItems}
        isAuthenticated={isAuthenticated}
        needsNimCompletion={needsNimCompletion}
        studentEmail={studentEmail}
        studentNim={studentNim}
        studentFullName={studentFullName}
        activeBorrowedUnits={activeBorrowedUnits}
        hasOverdue={hasOverdue}
        catalogError={catalogError}
        rackLocation={rackLocation}
      />
    </>
  );
}
