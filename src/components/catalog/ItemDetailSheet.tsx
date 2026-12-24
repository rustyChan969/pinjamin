"use client";

import { useEffect, useRef } from "react";
import { AlertCircle, MapPin, Minus, Plus, X } from "lucide-react";
import { ItemMedia, StockTag } from "@/components/catalog/ItemCard";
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
import type { CartError } from "@/lib/cart/cart-reducer";
import { MAX_ACTIVE_UNITS, MAX_BORROW_DAYS } from "@/lib/domain/constants";
import { cn } from "@/lib/utils";
import type { Item } from "@/types/database";

export interface ItemDetailSheetProps {
  item: Item | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  quantityInCart: number;
  remainingQuota: number;
  activeBorrowedUnits: number;
  rackLocation: string | null;
  lastError: CartError | null;
  onAdd: (item: Item) => void;
  onDecrement: (itemId: string) => void;
}

export function ItemDetailSheet({
  item,
  open,
  onOpenChange,
  quantityInCart,
  remainingQuota,
  activeBorrowedUnits,
  rackLocation,
  lastError,
  onAdd,
  onDecrement,
}: ItemDetailSheetProps) {
  const incrementBtnRef = useRef<HTMLButtonElement>(null);
  const decrementBtnRef = useRef<HTMLButtonElement>(null);
  const focusStepperPendingRef = useRef(false);

  const isOutOfStock = (item?.quantity_available ?? 0) <= 0;
  const isAtStockLimit = item ? quantityInCart >= item.quantity_available : false;
  const isAtQuotaLimit = remainingQuota <= 0;
  const isIncrementLimited = isAtStockLimit || isAtQuotaLimit;
  const isSelected = quantityInCart > 0;
  const itemId = item?.id ?? null;

  useEffect(() => {
    if (!open || !itemId) {
      focusStepperPendingRef.current = false;
      return;
    }
    if (!isSelected || !focusStepperPendingRef.current) {
      return;
    }
    focusStepperPendingRef.current = false;
    const target = !isIncrementLimited
      ? incrementBtnRef.current
      : decrementBtnRef.current;
    target?.focus();
  }, [open, itemId, isSelected, isIncrementLimited]);

  useEffect(() => {
    focusStepperPendingRef.current = false;
  }, [itemId]);

  if (!item) {
    return null;
  }

  const resolvedLocation =
    item.location_label.trim() || rackLocation || "Lokasi rak belum diatur";

  const handleFirstAdd = () => {
    if (!isIncrementLimited) {
      focusStepperPendingRef.current = true;
    }
    onAdd(item);
  };

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="bottom"
        showCloseButton={false}
        className="mx-auto max-h-[90dvh] w-full max-w-xl gap-0 overflow-hidden rounded-t-3xl border-t border-border bg-surface p-0 shadow-overlay"
      >
        <div
          aria-hidden="true"
          className="mx-auto mt-2.5 h-1.5 w-10 shrink-0 rounded-full bg-border-strong"
        />

        <SheetHeader className="flex-row items-start justify-between gap-3 px-5 pb-3 pt-3 text-left">
          <div className="min-w-0 flex-1 space-y-1">
            <StockTag
              quantityAvailable={item.quantity_available}
              quantityTotal={item.quantity_total}
            />
            <SheetTitle className="font-heading text-xl font-bold leading-tight text-ink-primary">
              {item.name}
            </SheetTitle>
            <SheetDescription className="text-xs font-medium text-ink-secondary">
              {item.category}
            </SheetDescription>
          </div>

          <SheetClose
            render={
              <button
                type="button"
                aria-label="Tutup detail barang"
                className="-mr-2 -mt-1 inline-flex size-11 shrink-0 items-center justify-center rounded-full text-ink-secondary transition-colors hover:bg-surface-subtle hover:text-ink-primary"
              />
            }
          >
            <X aria-hidden="true" className="size-5" />
          </SheetClose>
        </SheetHeader>

        <div className="flex-1 space-y-4 overflow-y-auto overscroll-contain px-5 pb-4">
          <ItemMedia
            photoUrl={item.photo_url}
            alt={item.name}
            sizes="(max-width: 640px) 100vw, 576px"
            muted={isOutOfStock}
            iconClassName="size-12"
            className="aspect-[4/3] w-full rounded-2xl border border-border"
          />

          <dl className="grid grid-cols-2 gap-x-4 gap-y-3 border-y border-border py-3 text-sm">
            <div>
              <dt className="text-xs font-medium text-ink-muted">Kondisi</dt>
              <dd className="mt-0.5 font-semibold text-ink-primary">
                {item.condition}
              </dd>
            </div>
            <div>
              <dt className="text-xs font-medium text-ink-muted">Kategori</dt>
              <dd className="mt-0.5 font-semibold text-ink-primary">
                {item.category}
              </dd>
            </div>
            <div className={cn(!item.locker_slot_code && "col-span-2")}>
              <dt className="text-xs font-medium text-ink-muted">Lokasi rak</dt>
              <dd className="mt-0.5 flex items-center gap-1.5 font-semibold text-ink-primary">
                <MapPin
                  aria-hidden="true"
                  className="size-3.5 shrink-0 text-primary"
                />
                <span>{resolvedLocation}</span>
              </dd>
            </div>
            {item.locker_slot_code && (
              <div>
                <dt className="text-xs font-medium text-ink-muted">
                  Slot loker
                </dt>
                <dd className="mt-0.5 font-semibold tabular-nums text-ink-primary">
                  {item.locker_slot_code}
                </dd>
              </div>
            )}
          </dl>

          {item.description && item.description.trim().length > 0 && (
            <div className="space-y-1">
              <h3 className="font-heading text-sm font-bold text-ink-primary">
                Deskripsi barang
              </h3>
              <p className="whitespace-pre-line text-sm leading-relaxed text-ink-secondary">
                {item.description}
              </p>
            </div>
          )}

          <p className="text-xs leading-relaxed text-ink-secondary">
            Batas pinjaman aktif adalah{" "}
            <span className="font-semibold tabular-nums text-ink-primary">
              {MAX_ACTIVE_UNITS} unit
            </span>{" "}
            per mahasiswa dengan durasi maksimal{" "}
            <span className="font-semibold tabular-nums text-ink-primary">
              {MAX_BORROW_DAYS} hari (WIB)
            </span>
            .
            {activeBorrowedUnits > 0 && (
              <>
                {" "}
                Saat ini kamu sedang meminjam{" "}
                <span className="font-semibold tabular-nums text-ink-primary">
                  {activeBorrowedUnits} unit
                </span>
                .
              </>
            )}
          </p>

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
        </div>

        <SheetFooter className="border-t border-border bg-surface px-5 pb-[calc(16px+env(safe-area-inset-bottom))] pt-3">
          {isOutOfStock ? (
            <Button
              type="button"
              disabled
              className="min-h-[48px] w-full rounded-xl text-sm font-semibold"
            >
              Sedang dipinjam
            </Button>
          ) : quantityInCart > 0 ? (
            <div className="flex items-center gap-3">
              <div
                role="group"
                aria-label={`Atur jumlah ${item.name}`}
                className="grid min-h-[48px] w-[156px] shrink-0 grid-cols-[48px_1fr_48px] items-center overflow-hidden rounded-xl border border-primary bg-blue-soft"
              >
                <button
                  ref={decrementBtnRef}
                  type="button"
                  onClick={() => onDecrement(item.id)}
                  aria-label={`Kurangi jumlah ${item.name}`}
                  className="flex min-h-[48px] items-center justify-center text-primary transition-colors hover:bg-primary/10 active:bg-primary/15"
                >
                  <Minus
                    aria-hidden="true"
                    className="size-4"
                    strokeWidth={2.4}
                  />
                </button>
                <span
                  aria-live="polite"
                  className="text-center text-sm font-bold tabular-nums text-primary"
                >
                  {quantityInCart}
                </span>
                <button
                  ref={incrementBtnRef}
                  type="button"
                  onClick={() => onAdd(item)}
                  aria-label={
                    isIncrementLimited
                      ? `Batas jumlah ${item.name} tercapai`
                      : `Tambah jumlah ${item.name}`
                  }
                  className={cn(
                    "flex min-h-[48px] items-center justify-center transition-colors",
                    isIncrementLimited
                      ? "text-ink-muted hover:bg-surface-subtle"
                      : "text-primary hover:bg-primary/10 active:bg-primary/15",
                  )}
                >
                  <Plus
                    aria-hidden="true"
                    className="size-4"
                    strokeWidth={2.4}
                  />
                </button>
              </div>
              <Button
                type="button"
                onClick={() => onOpenChange(false)}
                className="min-h-[48px] flex-1 rounded-xl text-sm font-semibold hover:bg-blue-primary-hover"
              >
                Selesai
              </Button>
            </div>
          ) : (
            <Button
              type="button"
              onClick={handleFirstAdd}
              className="min-h-[48px] w-full rounded-xl text-sm font-semibold hover:bg-blue-primary-hover"
            >
              Tambah ke Daftar Pinjam
            </Button>
          )}
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
}
