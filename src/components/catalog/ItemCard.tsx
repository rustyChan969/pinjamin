"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import { Minus, Package, Plus } from "lucide-react";
import {
  isSafeHttpImageUrl,
  isSupabaseStorageImageUrl,
} from "@/components/catalog/filter-items";
import type { CatalogViewMode } from "@/components/layout/CartProvider";
import type { CartFeedbackKind } from "@/lib/cart/cart-reducer";
import { cn } from "@/lib/utils";
import type { Item } from "@/types/database";

interface ItemMediaProps {
  photoUrl: string | null;
  alt: string;
  sizes: string;
  className?: string;
  iconClassName?: string;
  muted?: boolean;
  eager?: boolean;
}

export function ItemMedia({
  photoUrl,
  alt,
  sizes,
  className,
  iconClassName,
  muted = false,
  eager = false,
}: ItemMediaProps) {
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const canRenderImage =
    isSafeHttpImageUrl(photoUrl) && failedUrl !== photoUrl;

  return (
    <div
      className={cn(
        "relative overflow-hidden bg-surface-subtle",
        className,
      )}
    >
      {canRenderImage ? (
        <Image
          src={photoUrl.trim()}
          alt={alt}
          fill
          sizes={sizes}
          unoptimized={!isSupabaseStorageImageUrl(photoUrl)}
          preload={eager}
          loading={eager ? "eager" : "lazy"}
          fetchPriority={eager ? "high" : undefined}
          onError={() => setFailedUrl(photoUrl)}
          className={cn(
            "object-cover transition-transform duration-300 ease-out group-hover:scale-[1.03]",
            muted && "opacity-75 grayscale-[30%]",
          )}
        />
      ) : (
        <div
          role="img"
          aria-label={`Tidak ada foto untuk ${alt}`}
          className="flex size-full items-center justify-center bg-surface-subtle text-ink-secondary"
        >
          <Package
            aria-hidden="true"
            className={cn("size-8 opacity-65", iconClassName)}
            strokeWidth={1.6}
          />
        </div>
      )}
    </div>
  );
}

interface StockTagProps {
  quantityAvailable: number;
  quantityTotal?: number;
  className?: string;
}

export function StockTag({
  quantityAvailable,
  quantityTotal,
  className,
}: StockTagProps) {
  const available = quantityAvailable > 0;
  const label = available
    ? quantityTotal !== undefined
      ? `Sisa ${quantityAvailable} dari ${quantityTotal} unit`
      : `Sisa ${quantityAvailable}`
    : "Sedang dipinjam";

  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold leading-5 whitespace-nowrap tabular-nums",
        available
          ? "border-status-ok-text/20 bg-status-ok-bg text-status-ok-text"
          : "border-border-strong bg-surface-subtle text-ink-secondary",
        className,
      )}
    >
      {label}
    </span>
  );
}

export interface ItemCardProps {
  item: Item;
  viewMode: CatalogViewMode;
  quantityInCart: number;
  remainingQuota: number;
  isRecentlyAdded: boolean;
  cartFeedback: { kind: CartFeedbackKind; seq: number };
  eagerImage?: boolean;
  onOpenDetail: (item: Item) => void;
  onAdd: (item: Item) => void;
  onDecrement: (itemId: string) => void;
}

export function ItemCard({
  item,
  viewMode,
  quantityInCart,
  remainingQuota,
  isRecentlyAdded,
  cartFeedback,
  eagerImage = false,
  onOpenDetail,
  onAdd,
  onDecrement,
}: ItemCardProps) {
  const cardRef = useRef<HTMLElement>(null);
  const lastSeqRef = useRef(0);
  const incrementBtnRef = useRef<HTMLButtonElement>(null);
  const decrementBtnRef = useRef<HTMLButtonElement>(null);
  const focusStepperPendingRef = useRef(false);

  const isOutOfStock = item.quantity_available <= 0;
  const isSelected = quantityInCart > 0;
  const isAtStockLimit = quantityInCart >= item.quantity_available;
  const isAtQuotaLimit = remainingQuota <= 0;
  const isIncrementLimited = isAtStockLimit || isAtQuotaLimit;

  // Move focus into the newly mounted stepper only after a user-initiated 0 -> 1 transition.
  useEffect(() => {
    if (!isSelected || !focusStepperPendingRef.current) {
      return;
    }
    focusStepperPendingRef.current = false;
    const target = !isIncrementLimited
      ? incrementBtnRef.current
      : decrementBtnRef.current;
    target?.focus();
  }, [isSelected, isIncrementLimited]);

  const handleFirstAdd = () => {
    if (!isIncrementLimited) {
      focusStepperPendingRef.current = true;
    }
    onAdd(item);
  };

  // Replay one-shot pop without remounting interactive buttons (preserves keyboard focus).
  useEffect(() => {
    if (
      !isRecentlyAdded ||
      cartFeedback.kind !== "bump" ||
      cartFeedback.seq === 0 ||
      cartFeedback.seq === lastSeqRef.current
    ) {
      return;
    }
    lastSeqRef.current = cartFeedback.seq;
    const node = cardRef.current;
    if (!node) {
      return;
    }
    node.classList.remove("animate-card-pop");
    void node.offsetWidth;
    node.classList.add("animate-card-pop");
  }, [isRecentlyAdded, cartFeedback.kind, cartFeedback.seq]);

  const handleAnimationEnd = () => {
    cardRef.current?.classList.remove("animate-card-pop");
  };

  const limitReason = isAtStockLimit
    ? `Stok ${item.name} sudah maksimal (${item.quantity_available} unit)`
    : `Kuota maksimal tercapai untuk ${item.name}`;

  const actionControl = isOutOfStock ? (
    <button
      type="button"
      disabled
      className="flex min-h-[44px] w-full items-center justify-center rounded-xl border border-border bg-surface-subtle px-2 text-xs font-semibold text-ink-secondary"
    >
      Sedang dipinjam
    </button>
  ) : isSelected ? (
    <div
      role="group"
      aria-label={`Jumlah pinjam ${item.name}`}
      className="animate-stepper-in grid min-h-[44px] w-full grid-cols-[minmax(44px,1fr)_auto_minmax(44px,1fr)] items-center overflow-hidden rounded-xl border border-primary bg-blue-soft"
    >
      <button
        ref={decrementBtnRef}
        type="button"
        onClick={() => onDecrement(item.id)}
        aria-label={`Kurangi jumlah ${item.name}`}
        className="flex min-h-[44px] items-center justify-center text-primary transition-colors hover:bg-primary/10 active:bg-primary/15"
      >
        <Minus aria-hidden="true" className="size-4" strokeWidth={2.4} />
      </button>
      <span
        aria-live="polite"
        className="min-w-6 px-1 text-center text-sm font-bold tabular-nums text-primary"
      >
        {quantityInCart}
      </span>
      <button
        ref={incrementBtnRef}
        type="button"
        onClick={() => onAdd(item)}
        aria-label={
          isIncrementLimited
            ? `${limitReason}, ketuk untuk lihat pesan batas`
            : `Tambah jumlah ${item.name}`
        }
        className={cn(
          "flex min-h-[44px] items-center justify-center transition-colors",
          isIncrementLimited
            ? "text-ink-muted hover:bg-surface-subtle"
            : "text-primary hover:bg-primary/10 active:bg-primary/15",
        )}
      >
        <Plus aria-hidden="true" className="size-4" strokeWidth={2.4} />
      </button>
    </div>
  ) : (
    <button
      type="button"
      onClick={handleFirstAdd}
      aria-label={`Tambah ${item.name} ke daftar pinjam`}
      className="flex min-h-[44px] w-full items-center justify-center gap-1 rounded-xl border border-blue-soft-border bg-blue-soft px-3 text-sm font-semibold text-primary transition-colors hover:border-primary hover:bg-primary hover:text-primary-foreground active:translate-y-px"
    >
      <Plus aria-hidden="true" className="size-4" strokeWidth={2.2} />
      <span>Pinjam</span>
    </button>
  );

  if (viewMode === "list") {
    return (
      <article
        ref={cardRef}
        onAnimationEnd={handleAnimationEnd}
        className={cn(
          "flex flex-col gap-2.5 rounded-2xl border bg-surface p-3 transition-colors sm:flex-row sm:items-center sm:gap-4",
          isSelected
            ? "border-primary ring-1 ring-primary/20"
            : "border-border hover:border-border-strong",
          isOutOfStock && "bg-surface/80",
        )}
      >
        <button
          type="button"
          onClick={() => onOpenDetail(item)}
          aria-label={`Lihat detail ${item.name}`}
          className="group flex min-w-0 flex-1 items-center gap-3 rounded-xl text-left focus-visible:outline-offset-4"
        >
          <ItemMedia
            photoUrl={item.photo_url}
            alt={item.name}
            sizes="74px"
            eager={eagerImage}
            muted={isOutOfStock}
            iconClassName="size-6"
            className="size-[74px] shrink-0 rounded-xl border border-border/60"
          />
          <div className="flex min-w-0 flex-1 flex-col gap-1">
            <h2
              className={cn(
                "line-clamp-2 font-heading text-base font-bold leading-snug transition-colors group-hover:text-primary",
                isOutOfStock ? "text-ink-secondary" : "text-ink-primary",
              )}
            >
              {item.name}
            </h2>
            <p className="line-clamp-1 text-xs font-medium text-ink-secondary">
              {item.category} · {item.condition}
            </p>
            <div className="pt-0.5">
              <StockTag quantityAvailable={item.quantity_available} />
            </div>
          </div>
        </button>

        <div className="ml-[86px] sm:ml-0 sm:w-[140px] sm:shrink-0">
          {actionControl}
        </div>
      </article>
    );
  }

  return (
    <article
      ref={cardRef}
      onAnimationEnd={handleAnimationEnd}
      className={cn(
        "flex h-full flex-col rounded-2xl border bg-surface p-2.5 transition-colors",
        isSelected
          ? "border-primary ring-1 ring-primary/20"
          : "border-border hover:border-border-strong",
        isOutOfStock && "bg-surface/80",
      )}
    >
      <button
        type="button"
        onClick={() => onOpenDetail(item)}
        aria-label={`Lihat detail ${item.name}`}
        className="group flex flex-1 flex-col rounded-xl text-left focus-visible:outline-offset-2"
      >
        <div className="relative w-full">
          <ItemMedia
            photoUrl={item.photo_url}
            alt={item.name}
            sizes="(max-width: 639px) 50vw, (max-width: 1023px) 33vw, 25vw"
            eager={eagerImage}
            muted={isOutOfStock}
            className="aspect-[4/3] w-full rounded-xl border border-border/60"
          />
          <StockTag
            quantityAvailable={item.quantity_available}
            className="absolute left-2 top-2 max-w-[calc(100%-16px)] truncate"
          />
        </div>

        <div className="mt-2.5 flex flex-1 flex-col gap-0.5 px-0.5">
          <h2
            className={cn(
              "line-clamp-2 font-heading text-[15px] font-bold leading-snug transition-colors group-hover:text-primary",
              isOutOfStock ? "text-ink-secondary" : "text-ink-primary",
            )}
          >
            {item.name}
          </h2>
          <p className="line-clamp-1 text-xs font-medium text-ink-secondary">
            {item.category}
          </p>
        </div>
      </button>

      <div className="mt-3 pt-0.5">{actionControl}</div>
    </article>
  );
}
