import type { Metadata } from "next";
import Link from "next/link";
import { AlertTriangleIcon, RefreshIcon } from "@/components/icons";

export const metadata: Metadata = {
  title: "Sedang Offline",
  description: "Koneksi internet sedang terputus. Muat ulang saat jaringan kembali tersedia.",
};

export default function OfflinePage() {
  return (
    <section
      aria-labelledby="offline-heading"
      className="mx-auto mt-8 max-w-md rounded-2xl border border-border bg-surface px-6 py-8 text-center"
    >
      <div className="mx-auto flex size-12 items-center justify-center rounded-2xl bg-status-warn-bg text-status-warn-text">
        <AlertTriangleIcon className="size-6" />
      </div>
      <h1
        id="offline-heading"
        className="mt-4 font-heading text-xl font-bold text-ink-primary"
      >
        Koneksi internet terputus
      </h1>
      <p className="mt-2 text-sm leading-relaxed text-ink-secondary">
        Data stok dan transaksi pinjam.in memerlukan koneksi internet agar tetap
        akurat. Periksa jaringanmu lalu muat ulang halaman.
      </p>
      <div className="mt-6 flex justify-center">
        <Link
          href="/"
          className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-primary px-5 text-sm font-semibold text-primary-foreground transition-colors hover:bg-blue-primary-hover"
        >
          <RefreshIcon className="size-4" />
          <span>Coba lagi</span>
        </Link>
      </div>
    </section>
  );
}
