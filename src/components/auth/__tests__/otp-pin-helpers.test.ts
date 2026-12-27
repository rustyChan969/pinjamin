import { describe, expect, it } from "vitest";
import {
  applyOtpPaste,
  applyOtpSlotBackspace,
  applyOtpSlotInput,
  fromOtpSlots,
  OTP_LENGTH,
  toOtpSlots,
} from "@/components/auth/otp-pin-helpers";

describe("OTP 6-box input helpers", () => {
  it("extracts up to 6 numeric digits from pasted strings", () => {
    expect(OTP_LENGTH).toBe(6);
    expect(applyOtpPaste("482917")).toBe("482917");
    expect(applyOtpPaste("  482-917 extra ")).toBe("482917");
    expect(applyOtpPaste("123456789")).toBe("123456");
    expect(applyOtpPaste("abc")).toBe("");
  });

  it("replaces a single filled slot without wiping the remaining 5 digits", () => {
    const initial = toOtpSlots("482917");
    const result = applyOtpSlotInput(initial, 1, "85");

    expect(result.slots).toEqual(["4", "5", "2", "9", "1", "7"]);
    expect(fromOtpSlots(result.slots)).toBe("452917");
    expect(result.nextFocusIndex).toBe(2);
  });

  it("handles full multi-digit paste cleanly into all 6 slots", () => {
    const initial = toOtpSlots("48");
    const result = applyOtpSlotInput(initial, 1, "482-917");

    expect(result.slots).toEqual(["4", "8", "2", "9", "1", "7"]);
    expect(result.nextFocusIndex).toBe(5);
  });

  it("clears only the targeted slot on Backspace without shifting right-side digits", () => {
    const initial = toOtpSlots("482917");
    const first = applyOtpSlotBackspace(initial, 1);

    expect(first.slots).toEqual(["4", "", "2", "9", "1", "7"]);
    expect(first.nextFocusIndex).toBe(1);

    const second = applyOtpSlotBackspace(first.slots, 1);
    expect(second.slots).toEqual(["", "", "2", "9", "1", "7"]);
    expect(second.nextFocusIndex).toBe(0);
  });

  it("places a digit into a specific sparse slot without teleporting it left", () => {
    const sparse = ["4", "", "2", "", "", ""];
    const result = applyOtpSlotInput(sparse, 4, "9");

    expect(result.slots).toEqual(["4", "", "2", "", "9", ""]);
    expect(result.nextFocusIndex).toBe(5);
  });
});
