"use client";

import { useEffect, useRef } from "react";
import { AnimatePresence, m, useAnimate } from "motion/react";
import {
  AlertCircleIcon,
  BagIcon,
  ChevronUpIcon,
  CloseIcon,
} from "@/components/icons";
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
  onOpenPreview: () => void;
  onCheckout: () => void;
}

export function FloatingCartBar({
  totalUnits,
  distinctCount,
  activeBorrowedUnits,
  lastError,
  cartFeedback,
  onClearError,
  onOpenPreview,
  onCheckout,
}: FloatingCartBarProps) {
  const [barScope, animateBar] = useAnimate<HTMLDivElement>();
  const lastSeqRef = useRef(0);
  const isVisible = distinctCount > 0 && totalUnits > 0;

  useEffect(() => {
    if (
      !isVisible ||
      !cartFeedback.kind ||
      cartFeedback.seq === 0 ||
      cartFeedback.seq === lastSeqRef.current ||
      !barScope.current
    ) {
      return;
    }
    lastSeqRef.current = cartFeedback.seq;

    if (cartFeedback.kind === "shake") {
      void animateBar(
        barScope.current,
        { x: [0, -6, 6, -4, 4, 0] },
        { duration: 0.34, ease: "easeOut" },
      );
      return;
    }

    void animateBar(
      barScope.current,
      { y: [0, -3, 0], scale: [1, 1.02, 1] },
      { duration: 0.28, ease: [0.34, 1.56, 0.64, 1] },
    );
  }, [isVisible, cartFeedback.kind, cartFeedback.seq, barScope, animateBar]);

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
            ref={barScope}
            className="pointer-events-auto mx-auto w-full max-w-lg rounded-2xl border border-border-strong bg-surface p-2.5 shadow-overlay sm:p-3"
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

            <div className="flex items-center justify-between gap-2.5">
              <button
                type="button"
                onClick={onOpenPreview}
                aria-label={`Lihat daftar pinjam, ${totalUnits} dari ${MAX_ACTIVE_UNITS} unit dipilih`}
                className="group flex min-h-[44px] min-w-0 flex-1 items-center gap-2.5 rounded-xl px-1.5 py-1 text-left transition-colors hover:bg-surface-subtle active:bg-border/40"
              >
                <span
                  aria-hidden="true"
                  className="inline-flex size-10 shrink-0 items-center justify-center rounded-xl bg-blue-soft text-primary"
                >
                  <BagIcon active className="size-5" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-1 text-sm font-bold tabular-nums text-ink-primary">
                    <span className="truncate">
                      {totalUnits}/{MAX_ACTIVE_UNITS} unit dipilih
                    </span>
                    <ChevronUpIcon className="size-3.5 shrink-0 text-ink-secondary transition-transform group-hover:-translate-y-0.5 group-hover:text-primary" />
                  </span>
                  <span className="block truncate text-xs font-medium tabular-nums text-ink-secondary">
                    {summaryText}
                  </span>
                </span>
              </button>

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
