"use client";

import { toast } from "sonner";
import { ItemMedia } from "@/components/catalog/ItemCard";
import {
  AlertCircleIcon,
  CloseIcon,
  MinusIcon,
  PlusIcon,
  TrashIcon,
} from "@/components/icons";
import { useCartState } from "@/components/layout/CartProvider";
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
import type { CartEntry } from "@/lib/cart/cart-reducer";
import { MAX_ACTIVE_UNITS } from "@/lib/domain/constants";
import { cn } from "@/lib/utils";

export interface CartPreviewSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  isAuthenticated: boolean;
  onProceedCheckout: () => void;
}

export function CartPreviewSheet({
  open,
  onOpenChange,
  isAuthenticated,
  onProceedCheckout,
}: CartPreviewSheetProps) {
  const {
    entries,
    totalUnits,
    distinctCount,
    remainingQuota,
    lastError,
    addItem,
    decrementItem,
    removeItem,
    clearCart,
  } = useCartState();

  const handleDecrement = (entry: CartEntry) => {
    const willEmpty = distinctCount === 1 && entry.quantity <= 1;
    decrementItem(entry.itemId);
    if (willEmpty) {
      onOpenChange(false);
    }
  };

  const handleRemove = (entry: CartEntry) => {
    const willEmpty = distinctCount === 1;
    removeItem(entry.itemId);
    toast(`"${entry.name}" dihapus dari daftar pinjam`, {
      action: {
        label: "Urungkan",
        onClick: () => {
          for (let count = 0; count < entry.quantity; count += 1) {
            addItem({
              itemId: entry.itemId,
              name: entry.name,
              category: entry.category,
              photoUrl: entry.photoUrl,
              quantityAvailable: entry.quantityAvailable,
            });
          }
        },
      },
    });
    if (willEmpty) {
      onOpenChange(false);
    }
  };

  const handleClearAll = () => {
    const previousEntries = [...entries];
    clearCart();
    onOpenChange(false);
    toast("Daftar pinjam dikosongkan", {
      action: {
        label: "Urungkan",
        onClick: () => {
          for (const entry of previousEntries) {
            for (let count = 0; count < entry.quantity; count += 1) {
              addItem({
                itemId: entry.itemId,
                name: entry.name,
                category: entry.category,
                photoUrl: entry.photoUrl,
                quantityAvailable: entry.quantityAvailable,
              });
            }
          }
        },
      },
    });
  };

  const handleCheckout = () => {
    onOpenChange(false);
    onProceedCheckout();
  };

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="bottom"
        showCloseButton={false}
        className="mx-auto max-h-[85dvh] w-full max-w-xl gap-0 overflow-hidden rounded-t-3xl border-t border-border bg-surface p-0 shadow-overlay"
      >
        <SheetHeader className="flex-row items-start justify-between gap-3 border-b border-border px-5 pb-3 pt-2 text-left">
          <div className="min-w-0 flex-1">
            <SheetTitle className="font-heading text-xl font-bold leading-tight text-ink-primary">
              Daftar Pinjam
            </SheetTitle>
            <SheetDescription className="mt-0.5 text-xs tabular-nums text-ink-secondary">
              {totalUnits}/{MAX_ACTIVE_UNITS} unit terpilih ({distinctCount}{" "}
              jenis barang)
            </SheetDescription>
          </div>
          <SheetClose
            render={
              <button
                type="button"
                aria-label="Tutup daftar pinjam"
                className="-mr-2 -mt-1 inline-flex size-11 shrink-0 items-center justify-center rounded-full text-ink-secondary transition-colors hover:bg-surface-subtle hover:text-ink-primary"
              />
            }
          >
            <CloseIcon className="size-5" />
          </SheetClose>
        </SheetHeader>

        <div className="flex-1 space-y-3 overflow-y-auto overscroll-contain px-5 py-4">
          {lastError && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-xl border border-status-danger-text/25 bg-status-danger-bg px-3.5 py-2.5 text-xs font-medium text-status-danger-text"
            >
              <AlertCircleIcon className="mt-0.5 size-4 shrink-0" />
              <span>{lastError.message}</span>
            </div>
          )}

          {entries.length === 0 ? (
            <p className="rounded-2xl bg-surface-warm px-4 py-5 text-center text-sm text-ink-secondary">
              Daftar pinjam masih kosong.
            </p>
          ) : (
            <ul className="divide-y divide-border rounded-2xl border border-border bg-surface">
              {entries.map((entry) => {
                const isIncrementLimited =
                  entry.quantity >= entry.quantityAvailable ||
                  remainingQuota <= 0;
                return (
                  <li
                    key={entry.itemId}
                    className="flex flex-col gap-2.5 p-3 sm:flex-row sm:items-center sm:gap-3"
                  >
                    <div className="flex min-w-0 flex-1 items-center gap-3">
                      <ItemMedia
                        photoUrl={entry.photoUrl}
                        alt={entry.name}
                        category={entry.category}
                        sizes="56px"
                        compactFallback
                        className="size-14 shrink-0 rounded-xl border border-border/70"
                      />
                      <div className="min-w-0 flex-1">
                        <p className="line-clamp-2 font-heading text-sm font-bold text-ink-primary">
                          {entry.name}
                        </p>
                        <p className="truncate text-xs tabular-nums text-ink-secondary">
                          {entry.category} (sisa {entry.quantityAvailable})
                        </p>
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center justify-end gap-1.5 sm:justify-start">
                      <button
                        type="button"
                        onClick={() => handleDecrement(entry)}
                        aria-label={`Kurangi jumlah ${entry.name}`}
                        className="inline-flex size-11 items-center justify-center rounded-xl border border-border-strong text-ink-primary transition-colors hover:bg-surface-subtle"
                      >
                        <MinusIcon className="size-4" />
                      </button>
                      <span
                        aria-live="polite"
                        className="min-w-7 text-center text-sm font-bold tabular-nums text-ink-primary"
                      >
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
                        aria-label={
                          isIncrementLimited
                            ? `Batas jumlah ${entry.name} tercapai`
                            : `Tambah jumlah ${entry.name}`
                        }
                        className={cn(
                          "inline-flex size-11 items-center justify-center rounded-xl border transition-colors",
                          isIncrementLimited
                            ? "border-border bg-surface-subtle text-ink-muted opacity-45"
                            : "border-border-strong text-ink-primary hover:bg-surface-subtle",
                        )}
                      >
                        <PlusIcon className="size-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleRemove(entry)}
                        aria-label={`Hapus ${entry.name} dari daftar pinjam`}
                        className="inline-flex size-11 items-center justify-center rounded-xl text-ink-secondary transition-colors hover:bg-status-danger-bg hover:text-status-danger-text"
                      >
                        <TrashIcon className="size-4" />
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}

          {!isAuthenticated && entries.length > 0 && (
            <p className="text-xs leading-relaxed text-ink-secondary">
              Pilihan barangmu tersimpan sementara di browser ini dan tetap aman
              saat kamu masuk.
            </p>
          )}
        </div>

        <SheetFooter className="grid grid-cols-1 gap-2 border-t border-border bg-surface px-5 pb-[calc(16px+env(safe-area-inset-bottom))] pt-3 sm:grid-cols-[auto_1fr]">
          <Button
            type="button"
            variant="outline"
            disabled={entries.length === 0}
            onClick={handleClearAll}
            className="min-h-[48px] rounded-xl border-border-strong px-4 text-sm font-semibold text-ink-primary hover:bg-surface-subtle"
          >
            Kosongkan
          </Button>
          <Button
            type="button"
            disabled={entries.length === 0}
            onClick={handleCheckout}
            className="min-h-[48px] w-full rounded-xl text-sm font-semibold hover:bg-blue-primary-hover"
          >
            {isAuthenticated ? "Lanjut Pinjam" : "Masuk & Lanjut Pinjam"}
          </Button>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
}
