"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Check,
  Search,
  SlidersHorizontal,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { useCart } from "@/components/layout/CartProvider";
import { ITEM_CATEGORIES } from "@/lib/domain/constants";
import { cn } from "@/lib/utils";

interface TopNavProps {
  activeLoansCount?: number;
  hasOverdue?: boolean;
}

const DESKTOP_NAV_ITEMS = [
  { href: "/", label: "Katalog" },
  { href: "/kembalikan", label: "Kembalikan" },
  { href: "/donasi", label: "Donasi" },
  { href: "/akun", label: "Akun" },
] as const;

export function TopNav({
  activeLoansCount = 0,
  hasOverdue = false,
}: TopNavProps) {
  const pathname = usePathname();
  const isCatalogRoute = pathname === "/";

  const {
    searchQuery,
    setSearchQuery,
    selectedCategory,
    setSelectedCategory,
    onlyAvailable,
    setOnlyAvailable,
    hasActiveFilters,
    resetFilters,
  } = useCart();

  const [rawFilterOpen, setRawFilterOpen] = useState(false);
  const filterButtonRef = useRef<HTMLButtonElement>(null);
  const isFilterOpen = rawFilterOpen && isCatalogRoute;

  const closeFilter = useCallback((returnFocus = false) => {
    setRawFilterOpen(false);
    if (returnFocus) {
      filterButtonRef.current?.focus();
    }
  }, []);

  useEffect(() => {
    if (!isFilterOpen) {
      return;
    }

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        closeFilter(true);
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isFilterOpen, closeFilter]);

  const badgeLabel = activeLoansCount > 9 ? "9+" : String(activeLoansCount);

  return (
    <header className="sticky top-0 z-40 h-[62px] w-full border-b border-border bg-surface">
      <div className="mx-auto flex h-full w-full max-w-5xl items-center justify-between gap-3 px-4 sm:px-6">
        <div className="flex shrink-0 items-center gap-6">
          <Link
            href="/"
            onClick={() => closeFilter(false)}
            className="inline-flex min-h-[44px] items-center rounded-lg px-1 -ml-1 font-heading text-xl font-extrabold tracking-[-0.03em] whitespace-nowrap text-ink-primary transition-opacity hover:opacity-85"
          >
            pinjam<span className="text-primary">.in</span>
          </Link>

          <nav
            aria-label="Navigasi desktop"
            className="hidden items-center gap-1 lg:flex"
          >
            {DESKTOP_NAV_ITEMS.map((item) => {
              const isActive =
                item.href === "/"
                  ? pathname === "/"
                  : pathname.startsWith(item.href);
              const showBadge =
                item.href === "/kembalikan" && activeLoansCount > 0;

              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => closeFilter(false)}
                  aria-current={isActive ? "page" : undefined}
                  className={cn(
                    "relative inline-flex min-h-[44px] items-center gap-1.5 rounded-lg px-3 text-sm whitespace-nowrap transition-colors",
                    isActive
                      ? "font-semibold text-primary"
                      : "font-medium text-ink-secondary hover:bg-surface-subtle hover:text-ink-primary",
                  )}
                >
                  <span>{item.label}</span>
                  {showBadge && (
                    <>
                      <span
                        aria-hidden="true"
                        className={cn(
                          "inline-flex min-w-5 items-center justify-center rounded-full px-1.5 py-0.5 text-[11px] font-bold leading-none tabular-nums text-primary-foreground",
                          hasOverdue ? "bg-status-danger-text" : "bg-primary",
                        )}
                      >
                        {badgeLabel}
                      </span>
                      <span className="sr-only">
                        {`, ${activeLoansCount} pinjaman aktif${hasOverdue ? ", ada yang terlambat" : ""}`}
                      </span>
                    </>
                  )}
                  {isActive && (
                    <span
                      aria-hidden="true"
                      className="absolute inset-x-3 bottom-0 h-[3px] rounded-t-full bg-primary"
                    />
                  )}
                </Link>
              );
            })}
          </nav>
        </div>

        {isCatalogRoute && (
          <div className="relative flex h-11 min-w-0 flex-1 items-center rounded-full border border-border-strong bg-surface-subtle pl-3 transition-colors focus-within:border-primary focus-within:bg-surface focus-within:ring-2 focus-within:ring-primary/20 lg:w-80 lg:flex-initial">
            <Search
              aria-hidden="true"
              className="size-4 shrink-0 text-ink-secondary"
            />
            <label htmlFor="catalog-search-input" className="sr-only">
              Cari barang di katalog
            </label>
            <input
              id="catalog-search-input"
              type="search"
              value={searchQuery}
              onChange={(event) => setSearchQuery(event.target.value)}
              placeholder="Cari barang..."
              autoComplete="off"
              className="h-full w-full min-w-0 bg-transparent px-2 text-base text-ink-primary placeholder:text-ink-secondary focus:outline-none md:text-sm [&::-webkit-search-cancel-button]:hidden"
            />
            {searchQuery.length > 0 && (
              <button
                type="button"
                onClick={() => setSearchQuery("")}
                aria-label="Hapus pencarian"
                className="inline-flex size-11 shrink-0 items-center justify-center rounded-full text-ink-secondary transition-colors hover:bg-border/60 hover:text-ink-primary"
              >
                <X aria-hidden="true" className="size-4" />
              </button>
            )}
            <button
              ref={filterButtonRef}
              type="button"
              onClick={() => setRawFilterOpen((prev) => !prev)}
              aria-label="Buka filter kategori dan stok"
              aria-expanded={isFilterOpen}
              aria-controls="catalog-filter-dropdown"
              className={cn(
                "relative inline-flex size-11 shrink-0 items-center justify-center rounded-full transition-colors",
                isFilterOpen || hasActiveFilters
                  ? "text-primary hover:bg-blue-soft"
                  : "text-ink-primary hover:bg-blue-soft hover:text-primary",
              )}
            >
              <SlidersHorizontal
                aria-hidden="true"
                data-open={isFilterOpen}
                className="filter-trigger-icon size-4"
              />
              {hasActiveFilters && (
                <span
                  aria-hidden="true"
                  className="absolute right-2.5 top-2.5 size-2 rounded-full bg-primary ring-2 ring-surface-subtle"
                />
              )}
            </button>
          </div>
        )}
      </div>

      {isCatalogRoute && (
        <>
          <div
            aria-hidden="true"
            data-open={isFilterOpen}
            onClick={() => closeFilter(false)}
            className="filter-backdrop fixed inset-x-0 bottom-0 top-[62px] z-40 bg-backdrop-scrim"
          />
          <div
            id="catalog-filter-dropdown"
            role="dialog"
            aria-modal="false"
            aria-label="Filter kategori dan ketersediaan barang"
            aria-hidden={!isFilterOpen}
            inert={!isFilterOpen}
            data-open={isFilterOpen}
            className="filter-overlay-panel absolute inset-x-0 top-full z-50 max-h-[calc(100dvh-62px)] overflow-y-auto overscroll-contain rounded-b-3xl border-b border-border bg-surface shadow-overlay"
          >
            <div className="mx-auto w-full max-w-5xl px-4 pb-5 pt-4 sm:px-6">
              <div className="mb-4 flex items-center justify-between gap-2">
                <h2 className="font-heading text-base font-bold text-ink-primary">
                  Filter Katalog
                </h2>
                <button
                  type="button"
                  onClick={() => closeFilter(true)}
                  aria-label="Tutup filter"
                  className="inline-flex size-11 items-center justify-center rounded-full text-ink-secondary transition-colors hover:bg-surface-subtle hover:text-ink-primary"
                >
                  <X aria-hidden="true" className="size-5" />
                </button>
              </div>

              <fieldset className="mb-4">
                <legend className="mb-2 text-xs font-semibold text-ink-secondary">
                  Kategori
                </legend>
                <div className="flex flex-wrap gap-2">
                  {(["Semua", ...ITEM_CATEGORIES] as const).map((category) => {
                    const selected = selectedCategory === category;
                    return (
                      <button
                        key={category}
                        type="button"
                        aria-pressed={selected}
                        onClick={() => setSelectedCategory(category)}
                        className={cn(
                          "inline-flex min-h-[44px] items-center gap-1.5 rounded-full border px-4 text-sm transition-colors",
                          selected
                            ? "border-primary bg-blue-soft font-semibold text-primary"
                            : "border-border-strong bg-surface font-medium text-ink-primary hover:bg-surface-subtle",
                        )}
                      >
                        {selected && (
                          <Check aria-hidden="true" className="size-3.5" />
                        )}
                        <span>{category}</span>
                      </button>
                    );
                  })}
                </div>
              </fieldset>

              <fieldset className="mb-5">
                <legend className="mb-2 text-xs font-semibold text-ink-secondary">
                  Ketersediaan
                </legend>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    aria-pressed={!onlyAvailable}
                    onClick={() => setOnlyAvailable(false)}
                    className={cn(
                      "inline-flex min-h-[44px] items-center gap-1.5 rounded-full border px-4 text-sm transition-colors",
                      !onlyAvailable
                        ? "border-primary bg-blue-soft font-semibold text-primary"
                        : "border-border-strong bg-surface font-medium text-ink-primary hover:bg-surface-subtle",
                    )}
                  >
                    {!onlyAvailable && (
                      <Check aria-hidden="true" className="size-3.5" />
                    )}
                    <span>Semua barang</span>
                  </button>
                  <button
                    type="button"
                    aria-pressed={onlyAvailable}
                    onClick={() => setOnlyAvailable(true)}
                    className={cn(
                      "inline-flex min-h-[44px] items-center gap-1.5 rounded-full border px-4 text-sm transition-colors",
                      onlyAvailable
                        ? "border-primary bg-blue-soft font-semibold text-primary"
                        : "border-border-strong bg-surface font-medium text-ink-primary hover:bg-surface-subtle",
                    )}
                  >
                    {onlyAvailable && (
                      <Check aria-hidden="true" className="size-3.5" />
                    )}
                    <span>Tersedia saja</span>
                  </button>
                </div>
              </fieldset>

              <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
                <Button
                  type="button"
                  variant="outline"
                  disabled={!hasActiveFilters}
                  onClick={() => resetFilters()}
                  className="min-h-[44px] rounded-xl px-4 text-sm font-semibold"
                >
                  Reset filter
                </Button>
                <Button
                  type="button"
                  onClick={() => closeFilter(true)}
                  className="min-h-[44px] rounded-xl px-5 text-sm font-semibold hover:bg-blue-primary-hover"
                >
                  Tampilkan hasil
                </Button>
              </div>
            </div>
          </div>
        </>
      )}
    </header>
  );
}
