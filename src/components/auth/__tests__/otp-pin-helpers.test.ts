import { describe, expect, it } from "vitest";
import {
  applyOtpDigitAt,
  applyOtpPaste,
  OTP_LENGTH,
} from "@/components/auth/otp-pin-helpers";

describe("OTP 6-box input helpers", () => {
  it("extracts up to 6 numeric digits from pasted strings", () => {
    expect(OTP_LENGTH).toBe(6);
    expect(applyOtpPaste("482917")).toBe("482917");
    expect(applyOtpPaste("  482-917 extra ")).toBe("482917");
    expect(applyOtpPaste("123456789")).toBe("123456");
    expect(applyOtpPaste("abc")).toBe("");
  });

  it("inserts, replaces, and clears single digits at any slot cleanly", () => {
    expect(applyOtpDigitAt("48", 2, "2")).toBe("482");
    expect(applyOtpDigitAt("482", 1, "9")).toBe("492");
    expect(applyOtpDigitAt("482", 1, "")).toBe("42");
    expect(applyOtpDigitAt("482", 2, "x")).toBe("482");
    expect(applyOtpDigitAt("482917", 5, "0")).toBe("482910");
  });
});
