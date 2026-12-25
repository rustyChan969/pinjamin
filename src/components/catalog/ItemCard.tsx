"use client";

import { memo, useEffect, useRef, useState } from "react";
import Image from "next/image";
import { m, useAnimate } from "motion/react";
import {
  isSafeHttpImageUrl,
  isSupabaseStorageImageUrl,
} from "@/components/catalog/filter-items";
import { MinusIcon, PlusIcon } from "@/components/icons";
import { CategoryArtwork } from "@/components/illustrations/EditorialIllustrations";
import type { CatalogViewMode } from "@/components/layout/CartProvider";
import type { CartFeedbackKind } from "@/lib/cart/cart-reducer";
import { cn } from "@/lib/utils";
import type { Item } from "@/types/database";

interface ItemMediaProps {
  photoUrl: string | null;
  alt: string;
  category?: string;
  sizes: string;
  className?: string;
  compactFallback?: boolean;
  muted?: boolean;
  eager?: boolean;
}

export function ItemMedia({
  photoUrl,
  alt,
  category = "Lainnya",
  sizes,
  className,
  compactFallback = false,
  muted = false,
  eager = false,
}: ItemMediaProps) {
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const canRenderImage =
    isSafeHttpImageUrl(photoUrl) && failedUrl !== photoUrl;

  return (
    <div
      className={cn("relative overflow-hidden bg-surface-warm", className)}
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
        <CategoryArtwork
          category={category}
          compact={compactFallback}
          className={cn(muted && "opacity-70 grayscale-[25%]")}
        />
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
          ? "border-status-ok-text/25 bg-status-ok-bg text-status-ok-text"
          : "border-border-strong bg-surface text-ink-secondary",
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

export const ItemCard = memo(function ItemCard({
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
  const [cardScope, animateCard] = useAnimate<HTMLElement>();
  const lastSeqRef = useRef(0);
  const incrementBtnRef = useRef<HTMLButtonElement>(null);
  const decrementBtnRef = useRef<HTMLButtonElement>(null);
  const focusStepperPendingRef = useRef(false);

  const isList = viewMode === "list";
  const isOutOfStock = item.quantity_available <= 0;
  const isSelected = quantityInCart > 0;
  const isAtStockLimit = quantityInCart >= item.quantity_available;
  const isAtQuotaLimit = remainingQuota <= 0;
  const isIncrementLimited = isAtStockLimit || isAtQuotaLimit;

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

  useEffect(() => {
    if (
      !isRecentlyAdded ||
      cartFeedback.kind !== "bump" ||
      cartFeedback.seq === 0 ||
      cartFeedback.seq === lastSeqRef.current ||
      !cardScope.current
    ) {
      return;
    }
    lastSeqRef.current = cartFeedback.seq;
    void animateCard(
      cardScope.current,
      { scale: [1, 1.02, 1] },
      { duration: 0.26, ease: [0.34, 1.56, 0.64, 1] },
    );
  }, [
    isRecentlyAdded,
    cartFeedback.kind,
    cartFeedback.seq,
    cardScope,
    animateCard,
  ]);

  const limitReason = isAtStockLimit
    ? `Stok ${item.name} sudah maksimal (${item.quantity_available} unit)`
    : `Kuota maksimal tercapai untuk ${item.name}`;

  return (
    <m.article
      ref={cardScope}
      layout="position"
      transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
      className={cn(
        "flex rounded-2xl border bg-surface transition-colors",
        isList
          ? "flex-col gap-2.5 p-3 sm:flex-row sm:items-center sm:justify-between sm:gap-4"
          : "h-full flex-col p-2.5",
        isSelected
          ? "border-primary ring-1 ring-primary/20"
          : "border-border hover:border-border-strong",
        isOutOfStock && "bg-surface/85",
      )}
    >
      {/* Satu tombol semantik tunggal untuk gambar & informasi (1 tab-stop di Grid maupun List) */}
      <button
        type="button"
        onClick={() => onOpenDetail(item)}
        aria-label={`Lihat detail ${item.name}`}
        className={cn(
          "group flex min-w-0 flex-1 rounded-xl text-left focus-visible:outline-offset-2",
          isList ? "flex-row items-center gap-3 sm:gap-4" : "flex-col",
        )}
      >
        <div
          className={cn(
            "relative shrink-0",
            isList ? "size-20" : "w-full",
          )}
        >
          <ItemMedia
            photoUrl={item.photo_url}
            alt={item.name}
            category={item.category}
            sizes={
              isList
                ? "80px"
                : "(max-width: 639px) 50vw, (max-width: 1023px) 33vw, 25vw"
            }
            eager={eagerImage}
            muted={isOutOfStock}
            compactFallback={isList}
            className={cn(
              "rounded-xl border border-border/70",
              isList ? "size-20" : "aspect-[4/3] w-full",
            )}
          />
          {!isList && (
            <StockTag
              quantityAvailable={item.quantity_available}
              className="absolute left-2 top-2 max-w-[calc(100%-16px)] truncate"
            />
          )}
        </div>

        <div
          className={cn(
            "flex min-w-0 flex-1 flex-col gap-0.5",
            isList ? "" : "mt-2.5 px-0.5",
          )}
        >
          <h2
            className={cn(
              "line-clamp-2 font-heading text-[15px] font-bold leading-snug transition-colors group-hover:text-primary",
              isList && "sm:text-base",
              isOutOfStock ? "text-ink-secondary" : "text-ink-primary",
            )}
          >
            {item.name}
          </h2>
          <p className="line-clamp-1 text-xs font-medium text-ink-secondary">
            {isList ? `${item.category} (${item.condition})` : item.category}
          </p>
          {isList && (
            <div className="hidden pt-1 sm:block">
              <StockTag quantityAvailable={item.quantity_available} />
            </div>
          )}
        </div>
      </button>

      <div
        className={cn(
          isList
            ? "flex items-center justify-between gap-2 sm:shrink-0 sm:justify-end"
            : "mt-3 pt-0.5",
        )}
      >
        {isList && (
          <StockTag
            quantityAvailable={item.quantity_available}
            className="sm:hidden"
          />
        )}

        {isOutOfStock ? (
          <button
            type="button"
            onClick={() => onOpenDetail(item)}
            aria-label={`Lihat detail ${item.name} yang sedang dipinjam`}
            className={cn(
              "flex min-h-[44px] items-center justify-center rounded-xl border border-border-strong bg-surface font-semibold text-ink-primary transition-colors hover:border-primary hover:bg-blue-soft hover:text-primary active:translate-y-px",
              isList ? "px-3.5 text-xs sm:w-[132px] sm:text-sm" : "w-full px-3 text-sm",
            )}
          >
            Lihat detail
          </button>
        ) : isSelected ? (
          <div
            role="group"
            aria-label={`Jumlah pinjam ${item.name}`}
            className={cn(
              "animate-stepper-in grid min-h-[44px] items-center overflow-hidden rounded-xl border border-primary bg-blue-soft",
              isList
                ? "w-[120px] grid-cols-[44px_minmax(32px,1fr)_44px] sm:w-[136px]"
                : "w-full grid-cols-[minmax(44px,1fr)_auto_minmax(44px,1fr)]",
            )}
          >
            <button
              ref={decrementBtnRef}
              type="button"
              onClick={() => onDecrement(item.id)}
              aria-label={`Kurangi jumlah ${item.name}`}
              className="flex min-h-[44px] items-center justify-center text-primary transition-colors hover:bg-primary/10 active:bg-primary/15"
            >
              <MinusIcon className="size-4" strokeWidth={2.3} />
            </button>
            <span
              aria-live="polite"
              className="flex min-w-7 flex-col items-center justify-center px-1 text-center leading-none tabular-nums text-primary"
            >
              <span className="text-sm font-bold">{quantityInCart}</span>
              {isIncrementLimited && (
                <span className="mt-0.5 text-[9px] font-semibold uppercase tracking-wide text-ink-secondary">
                  Maks
                </span>
              )}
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
                  ? "bg-surface-subtle/70 text-ink-muted opacity-45 hover:opacity-65"
                  : "text-primary hover:bg-primary/10 active:bg-primary/15",
              )}
            >
              <PlusIcon className="size-4" strokeWidth={2.3} />
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={handleFirstAdd}
            aria-label={`Tambah ${item.name} ke daftar pinjam`}
            className={cn(
              "flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-border-strong bg-surface font-semibold text-ink-primary transition-colors hover:border-primary hover:bg-blue-soft hover:text-primary active:translate-y-px",
              isList
                ? "px-3.5 text-xs sm:w-[132px] sm:text-sm"
                : "w-full px-3 text-sm",
            )}
          >
            <PlusIcon className="size-4" strokeWidth={2.1} />
            <span>Pinjam</span>
          </button>
        )}
      </div>
    </m.article>
  );
});
