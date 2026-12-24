"use client";

import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  LayoutGrid,
  List,
  PackageOpen,
  RefreshCw,
  X,
} from "lucide-react";
import { BorrowCheckoutSheet } from "@/components/borrow/BorrowCheckoutSheet";
import { FloatingCartBar } from "@/components/catalog/FloatingCartBar";
import { ItemCard } from "@/components/catalog/ItemCard";
import { ItemDetailSheet } from "@/components/catalog/ItemDetailSheet";
import {
  buildStockSnapshotMap,
  countAvailableItems,
  filterCatalogItems,
} from "@/components/catalog/filter-items";
import { EmptySearchIllustration } from "@/components/illustrations/EditorialIllustrations";
import { useCart } from "@/components/layout/CartProvider";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { Item } from "@/types/database";

export interface CatalogViewProps {
  initialItems: Item[];
  isAuthenticated: boolean;
  studentEmail?: string | null;
  studentNim?: string | null;
  studentFullName?: string | null;
  activeBorrowedUnits: number;
  hasOverdue: boolean;
  catalogError: string | null;
  rackLocation: string | null;
  onCheckout?: () => void;
}

export function CatalogView({
  initialItems,
  isAuthenticated,
  studentEmail = null,
  studentNim = null,
  studentFullName = null,
  activeBorrowedUnits,
  hasOverdue,
  catalogError,
  rackLocation,
  onCheckout,
}: CatalogViewProps) {
  const router = useRouter();
  const [isRefreshing, startRefresh] = useTransition();
  const [selectedItem, setSelectedItem] = useState<Item | null>(null);
  const [checkoutSheetOpen, setCheckoutSheetOpen] = useState(false);
  const handledCheckoutParamRef = useRef(false);
  const checkoutFrameRef = useRef<number | null>(null);

  const {
    items: cartItems,
    entries: cartEntries,
    totalUnits,
    distinctCount,
    remainingQuota,
    setActiveBorrowedUnits,
    lastError,
    lastAddedId,
    cartFeedback,
    addItem,
    decrementItem,
    syncStock,
    clearError,
    viewMode,
    setViewMode,
    searchQuery,
    setSearchQuery,
    selectedCategory,
    setSelectedCategory,
    onlyAvailable,
    setOnlyAvailable,
    hasActiveFilters,
    resetFilters,
    cartHydrated,
  } = useCart();

  useEffect(() => {
    setActiveBorrowedUnits(activeBorrowedUnits);
  }, [activeBorrowedUnits, setActiveBorrowedUnits]);

  // Only prune/reconcile persisted cart against real server stock after hydration completes and catalog fetch succeeded.
  useEffect(() => {
    if (!cartHydrated || catalogError !== null) {
      return;
    }
    syncStock(buildStockSnapshotMap(initialItems), true);
  }, [cartHydrated, catalogError, initialItems, syncStock]);

  useEffect(() => {
    return () => {
      if (checkoutFrameRef.current !== null) {
        window.cancelAnimationFrame(checkoutFrameRef.current);
        checkoutFrameRef.current = null;
      }
    };
  }, []);

  // Resume checkout directly after returning from login with ?checkout=1 once the cart has hydrated.
  useEffect(() => {
    if (!cartHydrated || handledCheckoutParamRef.current) {
      return;
    }
    const params = new URLSearchParams(window.location.search);
    if (params.get("checkout") !== "1") {
      return;
    }

    const hasLiveCartItems =
      catalogError !== null
        ? distinctCount > 0
        : cartEntries.some((entry) => {
            const liveItem = initialItems.find(
              (item) => item.id === entry.itemId,
            );
            return liveItem !== undefined && liveItem.quantity_available > 0;
          });

    if (isAuthenticated && hasLiveCartItems) {
      if (checkoutFrameRef.current !== null) {
        return;
      }
      checkoutFrameRef.current = window.requestAnimationFrame(() => {
        checkoutFrameRef.current = null;
        handledCheckoutParamRef.current = true;
        if (onCheckout) {
          onCheckout();
        } else {
          setCheckoutSheetOpen(true);
        }
        router.replace("/", { scroll: false });
      });
      return;
    }

    handledCheckoutParamRef.current = true;
    router.replace("/", { scroll: false });
  }, [
    cartHydrated,
    isAuthenticated,
    distinctCount,
    cartEntries,
    catalogError,
    initialItems,
    onCheckout,
    router,
  ]);

  const filteredItems = useMemo(
    () =>
      filterCatalogItems(initialItems, {
        searchQuery,
        selectedCategory,
        onlyAvailable,
      }),
    [initialItems, searchQuery, selectedCategory, onlyAvailable],
  );

  const availableCount = useMemo(
    () => countAvailableItems(initialItems),
    [initialItems],
  );

  const trimmedQuery = searchQuery.trim();
  const showActiveChips = hasActiveFilters || trimmedQuery.length > 0;

  const handleAdd = (item: Item) => {
    addItem({
      itemId: item.id,
      name: item.name,
      category: item.category,
      photoUrl: item.photo_url,
      quantityAvailable: item.quantity_available,
    });
  };

  const handleRetry = () => {
    startRefresh(() => {
      router.refresh();
    });
  };

  const handleCheckoutClick = () => {
    if (!isAuthenticated) {
      router.push("/masuk?next=%2F%3Fcheckout%3D1");
      return;
    }
    if (onCheckout) {
      onCheckout();
      return;
    }
    setCheckoutSheetOpen(true);
  };

  const handleDetailOpenChange = (open: boolean) => {
    if (!open) {
      setSelectedItem(null);
    }
  };

  const liveSubtitle =
    catalogError !== null
      ? "Daftar barang belum dapat dimuat"
      : initialItems.length === 0
        ? rackLocation
          ? `${rackLocation} · belum ada barang terpublikasi`
          : "Belum ada barang terpublikasi"
        : rackLocation
          ? `${rackLocation} · ${availableCount} siap dipinjam dari ${initialItems.length} barang`
          : `${availableCount} siap dipinjam dari ${initialItems.length} barang`;

  return (
    <div
      className={cn(
        "space-y-4",
        distinctCount > 0 && "pb-28 lg:pb-24",
      )}
    >
      {isAuthenticated && hasOverdue && (
        <Alert className="rounded-2xl border-status-danger-text/30 bg-status-danger-bg px-4 py-3 text-status-danger-text">
          <AlertTriangle
            aria-hidden="true"
            className="size-5 text-status-danger-text"
          />
          <AlertTitle className="font-heading text-sm font-bold text-status-danger-text">
            Ada pinjaman yang melewati batas waktu
          </AlertTitle>
          <AlertDescription className="mt-1 flex flex-col gap-2 text-xs text-status-danger-text sm:flex-row sm:items-center sm:justify-between">
            <span>
              Kembalikan barang yang terlambat agar kamu dapat meminjam lagi.
            </span>
            <Link
              href="/kembalikan"
              className="inline-flex min-h-[44px] w-fit shrink-0 items-center rounded-xl border border-status-danger-text/35 bg-surface px-3.5 text-xs font-bold text-status-danger-text no-underline transition-colors hover:bg-status-danger-text hover:text-surface"
            >
              Kembalikan sekarang
            </Link>
          </AlertDescription>
        </Alert>
      )}

      <div className="flex items-end justify-between gap-3">
        <div className="min-w-0">
          <h1 className="font-heading text-2xl font-bold tracking-tight text-ink-primary">
            Katalog Barang
          </h1>
          <p className="mt-0.5 text-sm text-ink-secondary tabular-nums">
            {liveSubtitle}
          </p>
        </div>

        <div
          role="group"
          aria-label="Mode tampilan katalog"
          className="flex shrink-0 items-center gap-1 rounded-xl border border-border bg-surface p-1"
        >
          <button
            type="button"
            aria-label="Tampilan grid"
            aria-pressed={viewMode === "grid"}
            onClick={() => setViewMode("grid")}
            className={cn(
              "inline-flex size-11 items-center justify-center rounded-lg border transition-colors",
              viewMode === "grid"
                ? "border-blue-soft-border bg-blue-soft text-primary"
                : "border-transparent text-ink-secondary hover:bg-surface-subtle hover:text-ink-primary",
            )}
          >
            <LayoutGrid aria-hidden="true" className="size-[18px]" />
          </button>
          <button
            type="button"
            aria-label="Tampilan daftar"
            aria-pressed={viewMode === "list"}
            onClick={() => setViewMode("list")}
            className={cn(
              "inline-flex size-11 items-center justify-center rounded-lg border transition-colors",
              viewMode === "list"
                ? "border-blue-soft-border bg-blue-soft text-primary"
                : "border-transparent text-ink-secondary hover:bg-surface-subtle hover:text-ink-primary",
            )}
          >
            <List aria-hidden="true" className="size-[18px]" />
          </button>
        </div>
      </div>

      {showActiveChips && (
        <div
          aria-label="Filter aktif"
          className="flex flex-wrap items-center gap-2"
        >
          {trimmedQuery.length > 0 && (
            <button
              type="button"
              onClick={() => setSearchQuery("")}
              aria-label={`Hapus pencarian ${trimmedQuery}`}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full border border-blue-soft-border bg-blue-soft px-3.5 text-xs font-semibold text-primary transition-colors hover:border-primary"
            >
              <span className="max-w-[180px] truncate">
                Cari: {trimmedQuery}
              </span>
              <X aria-hidden="true" className="size-3.5 shrink-0" />
            </button>
          )}
          {selectedCategory !== "Semua" && (
            <button
              type="button"
              onClick={() => setSelectedCategory("Semua")}
              aria-label={`Hapus filter kategori ${selectedCategory}`}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full border border-blue-soft-border bg-blue-soft px-3.5 text-xs font-semibold text-primary transition-colors hover:border-primary"
            >
              <span>{selectedCategory}</span>
              <X aria-hidden="true" className="size-3.5 shrink-0" />
            </button>
          )}
          {onlyAvailable && (
            <button
              type="button"
              onClick={() => setOnlyAvailable(false)}
              aria-label="Hapus filter tersedia saja"
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full border border-blue-soft-border bg-blue-soft px-3.5 text-xs font-semibold text-primary transition-colors hover:border-primary"
            >
              <span>Tersedia saja</span>
              <X aria-hidden="true" className="size-3.5 shrink-0" />
            </button>
          )}
          <button
            type="button"
            onClick={() => resetFilters({ includeSearch: true })}
            className="inline-flex min-h-[44px] items-center rounded-full px-3 text-xs font-semibold text-ink-secondary underline underline-offset-4 transition-colors hover:text-ink-primary"
          >
            Reset semua
          </button>
        </div>
      )}

      {catalogError !== null ? (
        <section
          aria-label="Status kendala katalog"
          className="rounded-2xl border border-status-danger-text/25 bg-surface px-5 py-8 text-center"
        >
          <div className="mx-auto flex size-12 items-center justify-center rounded-2xl bg-status-danger-bg text-status-danger-text">
            <AlertTriangle aria-hidden="true" className="size-6" />
          </div>
          <h2 className="mt-4 font-heading text-lg font-bold text-ink-primary">
            Katalog belum dapat dimuat
          </h2>
          <p className="mx-auto mt-1.5 max-w-md text-sm leading-relaxed text-ink-secondary">
            {catalogError}
          </p>
          <div className="mt-5 flex justify-center">
            <Button
              type="button"
              onClick={handleRetry}
              disabled={isRefreshing}
              className="min-h-[44px] gap-2 rounded-xl px-5 text-sm font-semibold hover:bg-blue-primary-hover"
            >
              <RefreshCw
                aria-hidden="true"
                className={cn("size-4", isRefreshing && "animate-spin")}
              />
              <span>{isRefreshing ? "Memuat ulang..." : "Coba muat ulang"}</span>
            </Button>
          </div>
        </section>
      ) : initialItems.length === 0 ? (
        <section
          aria-label="Katalog kosong"
          className="rounded-2xl border border-border bg-surface-warm px-5 py-10 text-center"
        >
          <div className="mx-auto flex size-14 items-center justify-center rounded-2xl border border-border bg-surface text-ink-secondary">
            <PackageOpen
              aria-hidden="true"
              className="size-7"
              strokeWidth={1.7}
            />
          </div>
          <h2 className="mt-4 font-heading text-lg font-bold text-ink-primary">
            Belum ada barang di rak saat ini
          </h2>
          <p className="mx-auto mt-1.5 max-w-md text-sm leading-relaxed text-ink-secondary">
            Belum ada inventaris yang dipublikasikan untuk dipinjam. Jika kamu
            memiliki barang layak pakai untuk mahasiswa lain, sumbangkan melalui
            halaman Donasi.
          </p>
          <div className="mt-5 flex justify-center">
            <Link
              href="/donasi"
              className="inline-flex min-h-[44px] items-center justify-center rounded-xl bg-primary px-5 text-sm font-semibold text-primary-foreground transition-colors hover:bg-blue-primary-hover"
            >
              Donasi barang sekarang
            </Link>
          </div>
        </section>
      ) : filteredItems.length === 0 ? (
        <section
          aria-label="Hasil pencarian kosong"
          className="rounded-2xl border border-border bg-surface-warm px-5 py-10 text-center"
        >
          <div className="mx-auto flex justify-center">
            <EmptySearchIllustration />
          </div>
          <h2 className="mt-4 font-heading text-lg font-bold text-ink-primary">
            Barang tidak ditemukan
          </h2>
          <p className="mx-auto mt-1.5 max-w-md text-sm leading-relaxed text-ink-secondary">
            Tidak ada barang yang cocok dengan kata kunci atau filter yang
            dipilih. Ubah pencarian atau reset filter untuk melihat seluruh
            barang di rak.
          </p>
          <div className="mt-5 flex justify-center">
            <Button
              type="button"
              variant="outline"
              onClick={() => resetFilters({ includeSearch: true })}
              className="min-h-[44px] rounded-xl border-border-strong bg-surface px-5 text-sm font-semibold text-ink-primary hover:bg-surface-subtle"
            >
              Reset pencarian dan filter
            </Button>
          </div>
        </section>
      ) : (
        <section aria-label="Daftar barang di rak">
          <div
            className={cn(
              viewMode === "grid"
                ? "grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-3.5 lg:grid-cols-4"
                : "flex flex-col gap-2.5",
            )}
          >
            {filteredItems.map((item, index) => (
              <ItemCard
                key={item.id}
                item={item}
                viewMode={viewMode}
                quantityInCart={cartItems[item.id]?.quantity ?? 0}
                remainingQuota={remainingQuota}
                isRecentlyAdded={lastAddedId === item.id}
                cartFeedback={cartFeedback}
                eagerImage={index < 2}
                onOpenDetail={setSelectedItem}
                onAdd={handleAdd}
                onDecrement={decrementItem}
              />
            ))}
          </div>
        </section>
      )}

      <ItemDetailSheet
        item={selectedItem}
        open={selectedItem !== null}
        onOpenChange={handleDetailOpenChange}
        quantityInCart={
          selectedItem ? (cartItems[selectedItem.id]?.quantity ?? 0) : 0
        }
        remainingQuota={remainingQuota}
        activeBorrowedUnits={activeBorrowedUnits}
        rackLocation={rackLocation}
        lastError={lastError}
        onAdd={handleAdd}
        onDecrement={decrementItem}
      />

      <FloatingCartBar
        totalUnits={totalUnits}
        distinctCount={distinctCount}
        activeBorrowedUnits={activeBorrowedUnits}
        lastError={lastError}
        cartFeedback={cartFeedback}
        onClearError={clearError}
        onCheckout={handleCheckoutClick}
      />

      <BorrowCheckoutSheet
        open={checkoutSheetOpen}
        onOpenChange={setCheckoutSheetOpen}
        studentEmail={studentEmail}
        studentNim={studentNim}
        studentFullName={studentFullName}
        hasOverdue={hasOverdue}
        rackLocation={rackLocation}
      />
    </div>
  );
}
