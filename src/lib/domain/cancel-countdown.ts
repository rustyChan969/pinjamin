import { CANCEL_WINDOW_MINUTES } from "@/lib/domain/constants";

export const CANCEL_WINDOW_MS = CANCEL_WINDOW_MINUTES * 60_000;

export interface CancelCountdownState {
  eligible: boolean;
  remainingMs: number;
  displayRemainingMs: number;
}

export function computeCancelCountdown(
  borrowedAtIso: string,
  nowMs: number,
  previousDisplayRemainingMs?: number,
): CancelCountdownState {
  const borrowedMs = Date.parse(borrowedAtIso);
  if (Number.isNaN(borrowedMs) || !Number.isFinite(nowMs)) {
    return {
      eligible: false,
      remainingMs: 0,
      displayRemainingMs: 0,
    };
  }

  const rawRemainingMs = borrowedMs + CANCEL_WINDOW_MS - nowMs;
  if (rawRemainingMs <= 0) {
    return {
      eligible: false,
      remainingMs: 0,
      displayRemainingMs: 0,
    };
  }

  const clampedDisplayMs = Math.min(CANCEL_WINDOW_MS, rawRemainingMs);
  const displayRemainingMs =
    typeof previousDisplayRemainingMs === "number" &&
    Number.isFinite(previousDisplayRemainingMs) &&
    previousDisplayRemainingMs > 0
      ? Math.min(previousDisplayRemainingMs, clampedDisplayMs)
      : clampedDisplayMs;

  return {
    eligible: true,
    remainingMs: rawRemainingMs,
    displayRemainingMs,
  };
}

export function formatCancelCountdown(remainingMs: number): string {
  const totalSeconds = Math.max(0, Math.ceil(remainingMs / 1000));
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
}

export interface ServerClockTracker {
  sync: (serverNowMs: number, clientNowMs?: number) => void;
  getNowMs: (fallbackServerNowMs: number, clientNowMs?: number) => number;
  isCalibrated: () => boolean;
}

export function createServerClockTracker(): ServerClockTracker {
  let lastAcceptedServerNowMs: number | null = null;
  let offsetMs: number | null = null;

  return {
    sync(serverNowMs: number, clientNowMs: number = Date.now()) {
      if (!Number.isFinite(serverNowMs) || !Number.isFinite(clientNowMs)) {
        return;
      }
      // Only re-calibrate when receiving a strictly newer server timestamp.
      // Cached RSC payloads (from Next.js staleTimes.dynamic) repeat the same
      // serverNowMs, so ignoring them preserves the accurate client clock offset.
      if (
        lastAcceptedServerNowMs === null ||
        serverNowMs > lastAcceptedServerNowMs
      ) {
        lastAcceptedServerNowMs = serverNowMs;
        offsetMs = serverNowMs - clientNowMs;
      }
    },
    getNowMs(fallbackServerNowMs: number, clientNowMs: number = Date.now()) {
      if (offsetMs === null) {
        return fallbackServerNowMs;
      }
      return clientNowMs + offsetMs;
    },
    isCalibrated() {
      return offsetMs !== null;
    },
  };
}

export const clientServerClock = createServerClockTracker();
