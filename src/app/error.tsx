"use client";

import { useEffect } from "react";
import { AlertTriangle, RefreshCw } from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { Button } from "@/components/ui/button";

interface CatalogErrorProps {
  error: Error & { digest?: string };
  reset: () => void;
}

export default function CatalogError({ error, reset }: CatalogErrorProps) {
  useEffect(() => {
    console.error("Catalog route error boundary:", error);
  }, [error]);

  return (
    <AppShell>
      <section
        role="alert"
        aria-labelledby="catalog-error-heading"
        className="mx-auto mt-6 max-w-lg rounded-2xl border border-status-danger-text/25 bg-surface px-6 py-8 text-center"
      >
        <div className="mx-auto flex size-12 items-center justify-center rounded-2xl bg-status-danger-bg text-status-danger-text">
          <AlertTriangle aria-hidden="true" className="size-6" />
        </div>
        <h1
          id="catalog-error-heading"
          className="mt-4 font-heading text-xl font-bold text-ink-primary"
        >
          Gagal memuat katalog
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-ink-secondary">
          Terjadi gangguan saat mengambil data barang dari server. Pastikan
          koneksi internet kamu stabil lalu coba muat ulang halaman ini.
        </p>
        <div className="mt-6 flex justify-center">
          <Button
            type="button"
            onClick={reset}
            className="min-h-[44px] gap-2 rounded-xl px-5 text-sm font-semibold hover:bg-blue-primary-hover"
          >
            <RefreshCw aria-hidden="true" className="size-4" />
            <span>Coba muat ulang</span>
          </Button>
        </div>
      </section>
    </AppShell>
  );
}
