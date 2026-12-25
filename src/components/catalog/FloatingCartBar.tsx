"use client";

import { useEffect, useRef } from "react";
import { AnimatePresence, m } from "motion/react";
import { AlertCircleIcon, BagIcon, CloseIcon } from "@/components/icons";
import { Button } from "@/components/ui/button";
import type { CartError, CartFeedbackKind } from "@/lib/cart/cart-reducer";
import { MAX_ACTIVE_UNITS } from "@/lib/domain/constants";

export interface FloatingCartBarProps {
  totalUnits: number;
  distinctCount: number;
  activeBorrowedUnits: number;
  lastError: CartError | null;
  cartFeedback: { kind: CartFeedbackKind; seq: number };
  onClearError: () => void;
  onCheckout: () => void;
}

export function FloatingCartBar({
  totalUnits,
  distinctCount,
  activeBorrowedUnits,
  lastError,
  cartFeedback,
  onClearError,
  onCheckout,
}: FloatingCartBarProps) {
  const barRef = useRef<HTMLDivElement>(null);
  const lastSeqRef = useRef(0);
  const isVisible = distinctCount > 0 && totalUnits > 0;

  useEffect(() => {
    if (
      !isVisible ||
      !cartFeedback.kind ||
      cartFeedback.seq === 0 ||
      cartFeedback.seq === lastSeqRef.current
    ) {
      return;
    }
    lastSeqRef.current = cartFeedback.seq;
    const node = barRef.current;
    if (!node) {
      return;
    }
    node.classList.remove("animate-cart-bump", "animate-cart-shake");
    void node.offsetWidth;
    node.classList.add(
      cartFeedback.kind === "shake"
        ? "animate-cart-shake"
        : "animate-cart-bump",
    );
  }, [isVisible, cartFeedback.kind, cartFeedback.seq]);

  useEffect(() => {
    if (!lastError) {
      return;
    }
    const timer = window.setTimeout(() => {
      onClearError();
    }, 4500);
    return () => window.clearTimeout(timer);
  }, [lastError, onClearError]);

  const usedQuota = Math.min(
    MAX_ACTIVE_UNITS,
    activeBorrowedUnits + totalUnits,
  );
  const summaryText =
    activeBorrowedUnits > 0
      ? `Kuota ${usedQuota}/${MAX_ACTIVE_UNITS} unit`
      : `${distinctCount} jenis barang`;

  const handleAnimationEnd = () => {
    barRef.current?.classList.remove("animate-cart-bump", "animate-cart-shake");
  };

  return (
    <AnimatePresence>
      {isVisible && (
        <m.div
          key="floating-cart-bar"
          initial={{ y: 88, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          exit={{ y: 88, opacity: 0 }}
          transition={{
            type: "spring",
            stiffness: 420,
            damping: 34,
          }}
          className="pointer-events-none fixed inset-x-0 bottom-[calc(78px+env(safe-area-inset-bottom))] z-30 px-4 lg:bottom-6"
        >
          <div
            ref={barRef}
            onAnimationEnd={handleAnimationEnd}
            className="pointer-events-auto mx-auto w-full max-w-lg rounded-2xl border border-border-strong bg-surface p-3 shadow-overlay"
          >
            {lastError && (
              <div
                role="alert"
                aria-live="assertive"
                className="mb-2 flex items-center justify-between gap-2 rounded-xl bg-status-danger-bg px-3 py-2 text-xs font-semibold text-status-danger-text"
              >
                <span className="flex min-w-0 items-center gap-1.5">
                  <AlertCircleIcon className="size-3.5 shrink-0" />
                  <span className="leading-snug">{lastError.message}</span>
                </span>
                <button
                  type="button"
                  onClick={onClearError}
                  aria-label="Tutup pesan batas kuota"
                  className="-my-2 -mr-2 inline-flex size-11 shrink-0 items-center justify-center rounded-full hover:bg-status-danger-text/10"
                >
                  <CloseIcon className="size-4" />
                </button>
              </div>
            )}

            <div className="flex items-center justify-between gap-3">
              <div className="flex min-w-0 items-center gap-2.5">
                <span
                  aria-hidden="true"
                  className="inline-flex size-10 shrink-0 items-center justify-center rounded-xl bg-blue-soft text-primary"
                >
                  <BagIcon active className="size-5" />
                </span>
                <div className="min-w-0">
                  <p className="text-sm font-bold tabular-nums text-ink-primary">
                    {totalUnits}/{MAX_ACTIVE_UNITS} unit dipilih
                  </p>
                  <p className="truncate text-xs font-medium tabular-nums text-ink-secondary">
                    {summaryText}
                  </p>
                </div>
              </div>

              <Button
                type="button"
                onClick={onCheckout}
                className="min-h-[44px] shrink-0 rounded-xl px-4 text-sm font-semibold hover:bg-blue-primary-hover"
              >
                Lanjut Pinjam
              </Button>
            </div>
          </div>
        </m.div>
      )}
    </AnimatePresence>
  );
}
