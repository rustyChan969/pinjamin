"use client";

import { useEffect, useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  AlertTriangle,
  LayoutGrid,
  List,
  Minus,
  PackageOpen,
  Plus,
  RefreshCw,
  Trash2,
  X,
} from "lucide-react";
import { FloatingCartBar } from "@/components/catalog/FloatingCartBar";
import { ItemCard, ItemMedia } from "@/components/catalog/ItemCard";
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
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { MAX_ACTIVE_UNITS } from "@/lib/domain/constants";
import { cn } from "@/lib/utils";
import type { Item } from "@/types/database";

export interface CatalogViewProps {
  initialItems: Item[];
  isAuthenticated: boolean;
  activeBorrowedUnits: number;
  hasOverdue: boolean;
  catalogError: string | null;
  rackLocation: string | null;
  onCheckout?: () => void;
}

export function CatalogView({
  initialItems,
  isAuthenticated,
  activeBorrowedUnits,
  hasOverdue,
  catalogError,
  rackLocation,
  onCheckout,
}: CatalogViewProps) {
  const router = useRouter();
  const [isRefreshing, startRefresh] = useTransition();
  const [selectedItem, setSelectedItem] = useState<Item | null>(null);
  const [summarySheetOpen, setSummarySheetOpen] = useState(false);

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
    removeItem,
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
    setSummarySheetOpen(true);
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

      {/* Fallback selection summary sheet when parent does not supply a checkout sheet */}
      <Sheet open={summarySheetOpen} onOpenChange={setSummarySheetOpen}>
        <SheetContent
          side="bottom"
          showCloseButton={false}
          className="mx-auto max-h-[85dvh] w-full max-w-xl gap-0 overflow-hidden rounded-t-3xl border-t border-border bg-surface p-0 shadow-overlay"
        >
          <div
            aria-hidden="true"
            className="mx-auto mt-2.5 h-1.5 w-10 shrink-0 rounded-full bg-border-strong"
          />
          <SheetHeader className="flex-row items-start justify-between gap-3 px-5 pb-3 pt-3 text-left">
            <div>
              <SheetTitle className="font-heading text-lg font-bold text-ink-primary">
                Daftar Pinjam Terpilih
              </SheetTitle>
              <SheetDescription className="text-xs text-ink-secondary tabular-nums">
                {totalUnits}/{MAX_ACTIVE_UNITS} unit dipilih ({distinctCount}{" "}
                jenis barang)
              </SheetDescription>
            </div>
            <SheetClose
              render={
                <button
                  type="button"
                  aria-label="Tutup ringkasan daftar pinjam"
                  className="-mr-2 -mt-1 inline-flex size-11 shrink-0 items-center justify-center rounded-full text-ink-secondary transition-colors hover:bg-surface-subtle hover:text-ink-primary"
                />
              }
            >
              <X aria-hidden="true" className="size-5" />
            </SheetClose>
          </SheetHeader>

          <div className="flex-1 space-y-3 overflow-y-auto px-5 pb-4">
            {!onCheckout && (
              <p className="rounded-xl border border-border bg-surface-subtle px-3 py-2.5 text-xs leading-relaxed text-ink-secondary">
                Konfirmasi peminjaman belum tersedia pada ringkasan ini. Pilihan
                barang kamu tetap tersimpan di perangkat ini.
              </p>
            )}

            {lastError && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-xl border border-status-danger-text/25 bg-status-danger-bg px-3 py-2.5 text-xs font-medium text-status-danger-text"
              >
                <AlertCircle
                  aria-hidden="true"
                  className="mt-0.5 size-4 shrink-0"
                />
                <span>{lastError.message}</span>
              </div>
            )}

            {hasOverdue && (
              <div
                role="alert"
                className="flex flex-col gap-2 rounded-xl border border-status-danger-text/30 bg-status-danger-bg p-3 text-xs text-status-danger-text"
              >
                <span className="font-semibold">
                  Peminjaman baru diblokir karena ada barang yang melewati batas
                  waktu.
                </span>
                <Link
                  href="/kembalikan"
                  className="inline-flex min-h-[44px] w-fit items-center rounded-lg border border-status-danger-text/35 bg-surface px-3 font-bold text-status-danger-text hover:bg-status-danger-text hover:text-surface"
                >
                  Ke halaman Kembalikan
                </Link>
              </div>
            )}

            <ul className="divide-y divide-border rounded-2xl border border-border bg-surface">
              {cartEntries.map((entry) => {
                const handleDecrementEntry = () => {
                  const willEmpty = distinctCount === 1 && entry.quantity <= 1;
                  decrementItem(entry.itemId);
                  if (willEmpty) {
                    setSummarySheetOpen(false);
                  }
                };
                const handleRemoveEntry = () => {
                  const willEmpty = distinctCount === 1;
                  removeItem(entry.itemId);
                  if (willEmpty) {
                    setSummarySheetOpen(false);
                  }
                };

                return (
                  <li
                    key={entry.itemId}
                    className="flex flex-col gap-2.5 p-3 sm:flex-row sm:items-center sm:gap-3"
                  >
                    <div className="flex min-w-0 flex-1 items-center gap-3">
                      <ItemMedia
                        photoUrl={entry.photoUrl}
                        alt={entry.name}
                        sizes="56px"
                        iconClassName="size-5"
                        className="size-14 shrink-0 rounded-xl border border-border/60"
                      />
                      <div className="min-w-0 flex-1">
                        <p className="line-clamp-2 font-heading text-sm font-bold text-ink-primary">
                          {entry.name}
                        </p>
                        <p className="truncate text-xs text-ink-secondary tabular-nums">
                          {entry.category} · sisa {entry.quantityAvailable}
                        </p>
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center justify-end gap-1.5 sm:justify-start">
                      <button
                        type="button"
                        onClick={handleDecrementEntry}
                        aria-label={`Kurangi jumlah ${entry.name}`}
                        className="inline-flex size-11 items-center justify-center rounded-xl border border-border text-ink-primary hover:bg-surface-subtle"
                      >
                        <Minus aria-hidden="true" className="size-4" />
                      </button>
                      <span className="min-w-6 text-center text-sm font-bold tabular-nums text-ink-primary">
                        {entry.quantity}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          addItem({
                            itemId: entry.itemId,
                            name: entry.name,
                            category: entry.category,
                            photoUrl: entry.photoUrl,
                            quantityAvailable: entry.quantityAvailable,
                          })
                        }
                        aria-label={`Tambah jumlah ${entry.name}`}
                        className="inline-flex size-11 items-center justify-center rounded-xl border border-border text-ink-primary hover:bg-surface-subtle"
                      >
                        <Plus aria-hidden="true" className="size-4" />
                      </button>
                      <button
                        type="button"
                        onClick={handleRemoveEntry}
                        aria-label={`Hapus ${entry.name} dari daftar pinjam`}
                        className="inline-flex size-11 items-center justify-center rounded-xl text-ink-secondary hover:bg-status-danger-bg hover:text-status-danger-text"
                      >
                        <Trash2 aria-hidden="true" className="size-4" />
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          </div>

          <SheetFooter className="border-t border-border bg-surface px-5 pb-[calc(16px+env(safe-area-inset-bottom))] pt-3">
            <Button
              type="button"
              variant="outline"
              onClick={() => setSummarySheetOpen(false)}
              className="min-h-[44px] w-full rounded-xl text-sm font-semibold"
            >
              Tutup ringkasan
            </Button>
          </SheetFooter>
        </SheetContent>
      </Sheet>
    </div>
  );
}
