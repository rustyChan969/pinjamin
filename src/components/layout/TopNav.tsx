"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { m } from "motion/react";
import type { CatalogSortMode } from "@/components/catalog/filter-items";
import {
  CheckCircleIcon,
  CloseIcon,
  FilterSlidersIcon,
  HistoryIcon,
  PlusIcon,
  SearchIcon,
  SortIcon,
} from "@/components/icons";
import { useCatalogFilters } from "@/components/layout/CartProvider";
import { useNavBadge } from "@/components/layout/NavBadgeProvider";
import { Button } from "@/components/ui/button";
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

const SORT_OPTIONS: ReadonlyArray<{
  value: CatalogSortMode;
  label: string;
  description: string;
}> = [
  {
    value: "newest",
    label: "Terbaru di rak",
    description: "Urutkan dari barang yang paling baru ditambahkan",
  },
  {
    value: "stock_desc",
    label: "Stok terbanyak",
    description: "Tampilkan barang dengan unit tersedia paling banyak dulu",
  },
  {
    value: "name_asc",
    label: "Nama A sampai Z",
    description: "Urutkan katalog berdasarkan abjad nama barang",
  },
];

const FOCUSABLE_SELECTOR =
  'button:not(:disabled), [href], input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex]:not([tabindex="-1"])';

export function TopNav({
  activeLoansCount: propLoansCount,
  hasOverdue: propHasOverdue,
}: TopNavProps) {
  const pathname = usePathname();
  const isCatalogRoute = pathname === "/";
  const isHistoryRoute = pathname.startsWith("/riwayat");
  const navBadge = useNavBadge();
  const activeLoansCount = propLoansCount ?? navBadge.activeLoansCount;
  const hasOverdue = propHasOverdue ?? navBadge.hasOverdue;

  const {
    searchQuery,
    setSearchQuery,
    onlyAvailable,
    setOnlyAvailable,
    sortBy,
    setSortBy,
    hasOverlayFilters,
  } = useCatalogFilters();

  const [rawFilterOpen, setRawFilterOpen] = useState(false);
  const filterButtonRef = useRef<HTMLButtonElement>(null);
  const filterPanelRef = useRef<HTMLDivElement>(null);
  const filterCloseButtonRef = useRef<HTMLButtonElement>(null);
  const isFilterOpen = rawFilterOpen && isCatalogRoute;

  const closeFilter = useCallback((returnFocus = false) => {
    setRawFilterOpen(false);
    if (returnFocus) {
      window.requestAnimationFrame(() => {
        filterButtonRef.current?.focus();
      });
    }
  }, []);

  useEffect(() => {
    if (!isFilterOpen) {
      return;
    }

    const focusTimer = window.requestAnimationFrame(() => {
      filterCloseButtonRef.current?.focus();
    });

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        closeFilter(true);
        return;
      }

      if (event.key === "Tab" && filterPanelRef.current) {
        const focusables = Array.from(
          filterPanelRef.current.querySelectorAll<HTMLElement>(
            FOCUSABLE_SELECTOR,
          ),
        );
        if (focusables.length === 0) {
          return;
        }
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        const active = document.activeElement;

        if (event.shiftKey) {
          if (
            active === first ||
            !filterPanelRef.current.contains(active)
          ) {
            event.preventDefault();
            last.focus();
          }
        } else if (
          active === last ||
          !filterPanelRef.current.contains(active)
        ) {
          event.preventDefault();
          first.focus();
        }
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.cancelAnimationFrame(focusTimer);
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [isFilterOpen, closeFilter]);

  const badgeLabel = activeLoansCount > 9 ? "9+" : String(activeLoansCount);

  return (
    <header className="sticky top-0 z-40 h-[62px] w-full border-b border-border bg-surface/95 backdrop-blur-sm">
      <div className="mx-auto flex h-full w-full max-w-5xl items-center justify-between gap-2.5 px-4 sm:gap-3 sm:px-6">
        <div className="flex shrink-0 items-center gap-5">
          <Link
            href="/"
            aria-label="Beranda pinjam.in"
            onClick={() => closeFilter(false)}
            className="-ml-1 inline-flex size-11 shrink-0 items-center justify-center rounded-xl transition-opacity hover:opacity-90"
          >
            <Image
              src="/icons/icon-192.png"
              alt="pinjam.in"
              width={36}
              height={36}
              priority
              className="size-9 rounded-xl"
            />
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
                    <m.span
                      layoutId="desktop-nav-underline"
                      transition={{
                        type: "spring",
                        stiffness: 480,
                        damping: 36,
                      }}
                      aria-hidden="true"
                      className="absolute inset-x-3 bottom-0 h-[3px] rounded-t-full bg-primary"
                    />
                  )}
                </Link>
              );
            })}
          </nav>
        </div>

        <div className="flex min-w-0 flex-1 items-center justify-end gap-2 lg:flex-initial">
          {isCatalogRoute ? (
            <div className="relative flex h-11 min-w-0 flex-1 items-center rounded-full border border-border-strong bg-surface-subtle pl-3 transition-colors focus-within:border-primary focus-within:bg-surface focus-within:ring-2 focus-within:ring-primary/20 lg:w-84 lg:flex-initial">
              <SearchIcon className="size-4 shrink-0 text-ink-secondary" />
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
                className="h-full w-full min-w-0 bg-transparent px-2 text-base text-ink-primary placeholder:text-ink-muted focus:outline-none md:text-sm [&::-webkit-search-cancel-button]:hidden"
              />
              {searchQuery.length > 0 && (
                <button
                  type="button"
                  onClick={() => setSearchQuery("")}
                  aria-label="Hapus pencarian"
                  className="inline-flex size-11 shrink-0 items-center justify-center rounded-full text-ink-secondary transition-colors hover:bg-border/60 hover:text-ink-primary"
                >
                  <CloseIcon className="size-4" />
                </button>
              )}
              <button
                ref={filterButtonRef}
                type="button"
                onClick={() => setRawFilterOpen((prev) => !prev)}
                aria-label="Buka filter ketersediaan dan urutan"
                aria-expanded={isFilterOpen}
                aria-controls="catalog-filter-dropdown"
                className={cn(
                  "relative inline-flex size-11 shrink-0 items-center justify-center rounded-full transition-colors",
                  isFilterOpen || hasOverlayFilters
                    ? "text-primary hover:bg-blue-soft"
                    : "text-ink-primary hover:bg-blue-soft hover:text-primary",
                )}
              >
                <FilterSlidersIcon
                  active={isFilterOpen || hasOverlayFilters}
                  className="size-4"
                />
                {hasOverlayFilters && (
                  <span
                    aria-hidden="true"
                    className="absolute right-2.5 top-2.5 size-2 rounded-full bg-primary ring-2 ring-surface-subtle"
                  />
                )}
              </button>
            </div>
          ) : (
            <div className="hidden items-center lg:flex">
              {pathname.startsWith("/donasi") ? (
                <Link
                  href="/"
                  className="inline-flex min-h-[44px] items-center rounded-xl border border-border-strong bg-surface px-3.5 text-sm font-semibold text-ink-primary transition-colors hover:bg-surface-subtle"
                >
                  Lihat Katalog
                </Link>
              ) : (
                <Link
                  href="/donasi"
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-border-strong bg-surface px-3.5 text-sm font-semibold text-ink-primary transition-colors hover:border-primary hover:bg-blue-soft hover:text-primary"
                >
                  <PlusIcon className="size-4" />
                  <span>Donasi Barang</span>
                </Link>
              )}
            </div>
          )}

          <Link
            href="/riwayat"
            onClick={() => closeFilter(false)}
            aria-label="Riwayat transaksi"
            aria-current={isHistoryRoute ? "page" : undefined}
            title="Riwayat"
            className={cn(
              "inline-flex size-11 shrink-0 items-center justify-center rounded-full border transition-colors",
              isHistoryRoute
                ? "border-blue-soft-border bg-blue-soft text-primary"
                : "border-border-strong bg-surface text-ink-primary hover:border-primary hover:bg-blue-soft hover:text-primary",
            )}
          >
            <HistoryIcon active={isHistoryRoute} className="size-5" />
          </Link>
        </div>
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
            ref={filterPanelRef}
            id="catalog-filter-dropdown"
            role="dialog"
            aria-modal={isFilterOpen ? "true" : undefined}
            aria-label="Filter ketersediaan dan urutan katalog"
            aria-hidden={!isFilterOpen}
            inert={!isFilterOpen}
            data-open={isFilterOpen}
            className="filter-overlay-panel absolute inset-x-0 top-full z-50 max-h-[calc(100dvh-62px)] overflow-y-auto overscroll-contain rounded-b-3xl border-b border-border bg-surface shadow-overlay"
          >
            <div className="mx-auto w-full max-w-5xl px-4 pb-5 pt-4 sm:px-6">
              <div className="mb-4 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <SortIcon className="size-4 text-primary" />
                  <h2 className="font-heading text-base font-bold text-ink-primary">
                    Filter &amp; Urutkan
                  </h2>
                </div>
                <button
                  ref={filterCloseButtonRef}
                  type="button"
                  onClick={() => closeFilter(true)}
                  aria-label="Tutup panel filter"
                  className="inline-flex size-11 items-center justify-center rounded-full text-ink-secondary transition-colors hover:bg-surface-subtle hover:text-ink-primary"
                >
                  <CloseIcon className="size-5" />
                </button>
              </div>

              <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
                <fieldset>
                  <legend className="mb-2 text-xs font-semibold text-ink-secondary">
                    Ketersediaan stok
                  </legend>
                  <div className="space-y-2">
                    {[
                      {
                        value: false,
                        label: "Tampilkan semua barang",
                        description:
                          "Termasuk barang yang saat ini sedang dipinjam",
                      },
                      {
                        value: true,
                        label: "Hanya yang siap dipinjam",
                        description:
                          "Sembunyikan barang yang stoknya sedang kosong",
                      },
                    ].map((option) => {
                      const selected = onlyAvailable === option.value;
                      return (
                        <button
                          key={String(option.value)}
                          type="button"
                          aria-pressed={selected}
                          onClick={() => setOnlyAvailable(option.value)}
                          className={cn(
                            "flex min-h-[52px] w-full items-center justify-between gap-3 rounded-2xl border px-4 py-2.5 text-left transition-colors",
                            selected
                              ? "border-primary/40 bg-blue-soft text-primary"
                              : "border-transparent bg-surface-subtle text-ink-primary hover:bg-border/45",
                          )}
                        >
                          <span className="min-w-0">
                            <span className="block text-sm font-semibold">
                              {option.label}
                            </span>
                            <span
                              className={cn(
                                "block text-xs",
                                selected
                                  ? "text-primary/85"
                                  : "text-ink-secondary",
                              )}
                            >
                              {option.description}
                            </span>
                          </span>
                          <span
                            aria-hidden="true"
                            className={cn(
                              "flex size-5 shrink-0 items-center justify-center rounded-full border",
                              selected
                                ? "border-primary bg-primary text-surface"
                                : "border-border-strong bg-surface",
                            )}
                          >
                            {selected && (
                              <span className="size-2 rounded-full bg-surface" />
                            )}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </fieldset>

                <fieldset>
                  <legend className="mb-2 text-xs font-semibold text-ink-secondary">
                    Urutkan daftar
                  </legend>
                  <div className="space-y-2">
                    {SORT_OPTIONS.map((option) => {
                      const selected = sortBy === option.value;
                      return (
                        <button
                          key={option.value}
                          type="button"
                          aria-pressed={selected}
                          onClick={() => setSortBy(option.value)}
                          className={cn(
                            "flex min-h-[52px] w-full items-center justify-between gap-3 rounded-2xl border px-4 py-2.5 text-left transition-colors",
                            selected
                              ? "border-primary/40 bg-blue-soft text-primary"
                              : "border-transparent bg-surface-subtle text-ink-primary hover:bg-border/45",
                          )}
                        >
                          <span className="min-w-0">
                            <span className="block text-sm font-semibold">
                              {option.label}
                            </span>
                            <span
                              className={cn(
                                "block text-xs",
                                selected
                                  ? "text-primary/85"
                                  : "text-ink-secondary",
                              )}
                            >
                              {option.description}
                            </span>
                          </span>
                          <span
                            aria-hidden="true"
                            className={cn(
                              "flex size-5 shrink-0 items-center justify-center rounded-full border",
                              selected
                                ? "border-primary bg-primary text-surface"
                                : "border-border-strong bg-surface",
                            )}
                          >
                            {selected && (
                              <CheckCircleIcon className="size-3.5 text-surface" />
                            )}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </fieldset>
              </div>

              <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
                <Button
                  type="button"
                  variant="outline"
                  disabled={!hasOverlayFilters}
                  onClick={() => {
                    setOnlyAvailable(false);
                    setSortBy("newest");
                  }}
                  className="min-h-[44px] rounded-xl border-border-strong px-4 text-sm font-semibold"
                >
                  Reset pilihan
                </Button>
                <Button
                  type="button"
                  onClick={() => closeFilter(true)}
                  className="min-h-[44px] rounded-xl px-5 text-sm font-semibold hover:bg-blue-primary-hover"
                >
                  Terapkan
                </Button>
              </div>
            </div>
          </div>
        </>
      )}
    </header>
  );
}
