"use client";

import { useEffect, useState } from "react";
import { ClockIcon } from "@/components/icons";
import { Button } from "@/components/ui/button";
import {
  clientServerClock,
  computeCancelCountdown,
  formatCancelCountdown,
} from "@/lib/domain/cancel-countdown";

export interface CancelCountdownButtonProps {
  borrowedAt: string;
  initialNowMs: number;
  onCancelClick: () => void;
}

export function CancelCountdownButton({
  borrowedAt,
  initialNowMs,
  onCancelClick,
}: CancelCountdownButtonProps) {
  const [countdown, setCountdown] = useState(() => {
    const startNowMs = clientServerClock.getNowMs(initialNowMs);
    return computeCancelCountdown(borrowedAt, startNowMs);
  });

  useEffect(() => {
    clientServerClock.sync(initialNowMs, Date.now());

    let intervalId: number | null = null;

    const tick = () => {
      const currentServerNowMs = clientServerClock.getNowMs(
        initialNowMs,
        Date.now(),
      );
      setCountdown((prev) => {
        const next = computeCancelCountdown(
          borrowedAt,
          currentServerNowMs,
          prev.eligible ? prev.displayRemainingMs : undefined,
        );
        if (!next.eligible && intervalId !== null) {
          window.clearInterval(intervalId);
          intervalId = null;
        }
        if (
          prev.eligible === next.eligible &&
          Math.ceil(prev.displayRemainingMs / 1000) ===
            Math.ceil(next.displayRemainingMs / 1000)
        ) {
          return prev;
        }
        return next;
      });
    };

    const syncTimer = window.setTimeout(tick, 0);
    intervalId = window.setInterval(tick, 1000);

    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        tick();
      }
    };
    document.addEventListener("visibilitychange", handleVisibilityChange);

    return () => {
      window.clearTimeout(syncTimer);
      if (intervalId !== null) {
        window.clearInterval(intervalId);
      }
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, [borrowedAt, initialNowMs]);

  if (!countdown.eligible) {
    return null;
  }

  return (
    <Button
      type="button"
      variant="outline"
      onClick={onCancelClick}
      className="min-h-[44px] w-full rounded-xl border-border-strong px-4 font-semibold text-ink-primary sm:w-auto"
    >
      <ClockIcon className="size-4" />
      <span className="tabular-nums">
        Batalkan ({formatCancelCountdown(countdown.displayRemainingMs)})
      </span>
    </Button>
  );
}
