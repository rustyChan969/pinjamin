import type { Metadata } from "next";
import { CatalogView } from "@/components/catalog/CatalogView";
import { AppShell } from "@/components/layout/AppShell";
import { getCurrentStudent } from "@/lib/auth/session";
import { publicEnv } from "@/lib/config/env";
import { getWibDateString } from "@/lib/domain/dates";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import type { Item } from "@/types/database";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Katalog",
  description:
    "Lihat ketersediaan barang pinjam.in dan ajukan peminjaman mandiri mahasiswa UMS.",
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
    return "Tabel katalog barang belum tersedia di basis data. Terapkan migrasi Supabase terlebih dahulu lalu muat ulang halaman ini.";
  }
  return "Tidak dapat mengambil daftar barang dari basis data saat ini. Silakan coba muat ulang beberapa saat lagi.";
}

export default async function HomePage() {
  const rackLocation = publicEnv.rackLocation;
  const hasSupabaseConfig = Boolean(
    publicEnv.supabaseUrl && publicEnv.supabasePublishableKey,
  );

  let initialItems: Item[] = [];
  let catalogError: string | null = null;
  let isAuthenticated = false;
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
      const supabase = await createServerSupabaseClient();

      const { data: itemsData, error: itemsError } = await supabase
        .from("items")
        .select(
          "id, name, category, description, condition, photo_url, quantity_total, quantity_available, quantity_quarantined, donor_id, status, location_label, locker_slot_code, created_at",
        )
        .eq("status", "published")
        .order("created_at", { ascending: false });

      if (itemsError) {
        console.error("Failed to fetch published catalog items:", itemsError.code, itemsError.message);
        catalogError = mapCatalogQueryError(itemsError.code);
      } else {
        initialItems = (itemsData ?? []) as Item[];
      }

      try {
        const student = await getCurrentStudent();
        if (student) {
          isAuthenticated = true;
          studentEmail = student.email;
          studentNim = student.profile.nim;
          studentFullName = student.profile.full_name;

          const { data: openLoansData, error: loansError } = await supabase
            .from("loans")
            .select("id, due_date, loan_items(quantity, return_status)")
            .eq("borrower_id", student.userId)
            .in("status", ["active", "partially_returned"]);

          if (loansError) {
            console.error("Failed to fetch active student loans:", loansError.code, loansError.message);
          } else if (openLoansData) {
            const openLoans = openLoansData as OpenLoanRow[];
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
      } catch (sessionError) {
        console.error("Failed to resolve student session on catalog page:", sessionError);
      }
    } catch (error) {
      console.error("Unexpected catalog server error:", error);
      catalogError =
        "Terjadi kendala saat menghubungkan ke basis data katalog. Silakan coba muat ulang halaman.";
    }
  }

  return (
    <AppShell activeLoansCount={activeLoansCount} hasOverdue={hasOverdue}>
      <CatalogView
        initialItems={initialItems}
        isAuthenticated={isAuthenticated}
        studentEmail={studentEmail}
        studentNim={studentNim}
        studentFullName={studentFullName}
        activeBorrowedUnits={activeBorrowedUnits}
        hasOverdue={hasOverdue}
        catalogError={catalogError}
        rackLocation={rackLocation}
      />
    </AppShell>
  );
}
