"use client";

import { useEffect, useState } from "react";
import { ClockIcon } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { CANCEL_WINDOW_MINUTES } from "@/lib/domain/constants";
import { isWithinCancelWindow } from "@/lib/domain/dates";

const CANCEL_WINDOW_MS = CANCEL_WINDOW_MINUTES * 60_000;

export function getCancelRemainingMs(
  borrowedAtIso: string,
  nowMs: number,
): number {
  const borrowedMs = Date.parse(borrowedAtIso);
  if (Number.isNaN(borrowedMs)) {
    return 0;
  }
  return borrowedMs + CANCEL_WINDOW_MS - nowMs;
}

function formatCountdown(remainingMs: number): string {
  const totalSeconds = Math.max(0, Math.ceil(remainingMs / 1000));
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
}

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
  const [nowMs, setNowMs] = useState(initialNowMs);
  const remainingMs = getCancelRemainingMs(borrowedAt, nowMs);
  const eligible =
    isWithinCancelWindow(borrowedAt, new Date(nowMs)) && remainingMs > 0;

  useEffect(() => {
    if (!eligible) {
      return;
    }
    const timerId = window.setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => window.clearInterval(timerId);
  }, [eligible]);

  if (!eligible) {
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
        Batalkan ({formatCountdown(remainingMs)})
      </span>
    </Button>
  );
}
