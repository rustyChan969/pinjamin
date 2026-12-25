import { beforeEach, describe, expect, it } from "vitest";
import {
  computeCancelCountdown,
  createServerClockTracker,
  formatCancelCountdown,
} from "@/lib/domain/cancel-countdown";

describe("computeCancelCountdown", () => {
  const borrowedAt = "2026-12-25T09:00:00.000Z";
  const borrowedAtMs = Date.parse(borrowedAt);

  it("returns remaining time and eligible=true inside the 15-minute window", () => {
    const state = computeCancelCountdown(borrowedAt, borrowedAtMs + 60_000);
    expect(state.eligible).toBe(true);
    expect(state.remainingMs).toBe(14 * 60_000);
    expect(state.displayRemainingMs).toBe(14 * 60_000);
    expect(formatCancelCountdown(state.displayRemainingMs)).toBe("14:00");
  });

  it("keeps button visible and clamps display to 15:00 when server/client clock lags slightly behind DB borrowed_at", () => {
    // Postgres borrowed_at is 3 seconds ahead of server/client clock
    const state = computeCancelCountdown(borrowedAt, borrowedAtMs - 3_000);
    expect(state.eligible).toBe(true);
    expect(state.remainingMs).toBe(15 * 60_000 + 3_000);
    expect(state.displayRemainingMs).toBe(15 * 60_000);
    expect(formatCancelCountdown(state.displayRemainingMs)).toBe("15:00");
  });

  it("returns eligible=false once the full 15-minute window expires", () => {
    expect(
      computeCancelCountdown(borrowedAt, borrowedAtMs + 15 * 60_000).eligible,
    ).toBe(false);
    expect(
      computeCancelCountdown(borrowedAt, borrowedAtMs + 15 * 60_000 + 1_000)
        .eligible,
    ).toBe(false);
  });

  it("returns eligible=false for invalid timestamps", () => {
    expect(computeCancelCountdown("invalid-date", borrowedAtMs)).toEqual({
      eligible: false,
      remainingMs: 0,
      displayRemainingMs: 0,
    });
  });

  it("never increases displayRemainingMs when previousRemainingMs is lower", () => {
    // Simulate a backward NTP clock jump of 5 seconds
    const previousDisplayMs = 14 * 60_000;
    const state = computeCancelCountdown(
      borrowedAt,
      borrowedAtMs + 55_000,
      previousDisplayMs,
    );
    expect(state.eligible).toBe(true);
    expect(state.displayRemainingMs).toBe(previousDisplayMs);
    expect(formatCancelCountdown(state.displayRemainingMs)).toBe("14:00");
  });
});

describe("createServerClockTracker (clock skew + staleTimes cache protection)", () => {
  let tracker: ReturnType<typeof createServerClockTracker>;

  beforeEach(() => {
    tracker = createServerClockTracker();
  });

  it("neutralizes device clock skew when client clock is 5 minutes behind server", () => {
    const serverT0 = 1_700_000_000_000;
    const clientT0 = serverT0 - 5 * 60_000; // Phone is 5 min slow

    tracker.sync(serverT0, clientT0);

    // 1 second later on the slow phone clock -> estimated server time advances by +1s, NOT jumping by 5 min
    expect(tracker.getNowMs(serverT0, clientT0 + 1_000)).toBe(serverT0 + 1_000);
    // 10 minutes later after phone sleep -> advances accurately by 10 min
    expect(tracker.getNowMs(serverT0, clientT0 + 10 * 60_000)).toBe(
      serverT0 + 10 * 60_000,
    );
  });

  it("ignores stale cached serverNowMs from Next.js staleTimes.dynamic=30 when switching tabs", () => {
    const serverT0 = 1_700_000_000_000;
    const clientT0 = serverT0;

    // Initial visit to /kembalikan at T0
    tracker.sync(serverT0, clientT0);
    expect(tracker.getNowMs(serverT0, clientT0)).toBe(serverT0);

    // 20 seconds later, user switches back to /kembalikan; Next.js serves cached RSC with SAME serverT0
    const clientT20 = clientT0 + 20_000;
    tracker.sync(serverT0, clientT20);

    // Estimated server time MUST be T0 + 20s (never reset back to T0!)
    expect(tracker.getNowMs(serverT0, clientT20)).toBe(serverT0 + 20_000);
  });

  it("re-calibrates offset when a genuinely newer serverNowMs arrives after router.refresh()", () => {
    const serverT0 = 1_700_000_000_000;
    const clientT0 = serverT0 - 10_000;

    tracker.sync(serverT0, clientT0);
    expect(tracker.getNowMs(serverT0, clientT0 + 5_000)).toBe(serverT0 + 5_000);

    // Fresh server render arrives 30s later with a slightly adjusted offset
    const serverT30 = serverT0 + 30_000;
    const clientT30 = serverT30 - 9_500;
    tracker.sync(serverT30, clientT30);

    expect(tracker.getNowMs(serverT30, clientT30 + 1_000)).toBe(
      serverT30 + 1_000,
    );
  });

  it("falls back to provided serverNowMs before first client sync (SSR hydration safety)", () => {
    const serverT0 = 1_700_000_000_000;
    expect(tracker.isCalibrated()).toBe(false);
    expect(tracker.getNowMs(serverT0, serverT0 + 99_000)).toBe(serverT0);
  });
});
