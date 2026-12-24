import { describe, expect, it } from "vitest";
import {
  addDaysToWibDate,
  classifyLoanSchedule,
  determineReminderType,
  diffCalendarDays,
  getMaxDueDateWib,
  getWibDateString,
  isValidDueDateWib,
  isWithinCancelWindow,
} from "@/lib/domain/dates";

describe("WIB calendar date helpers", () => {
  it("converts UTC timestamp after midnight WIB to the next WIB calendar date", () => {
    // 2026-12-24 17:30 UTC === 2026-12-25 00:30 WIB
    expect(getWibDateString(new Date("2026-12-24T17:30:00.000Z"))).toBe("2026-12-25");
  });

  it("adds days across month and year boundaries cleanly", () => {
    expect(addDaysToWibDate("2026-12-30", 3)).toBe("2027-01-02");
    expect(addDaysToWibDate("2026-03-01", -1)).toBe("2026-02-28");
  });

  it("calculates signed calendar day differences", () => {
    expect(diffCalendarDays("2026-12-24", "2026-12-27")).toBe(3);
    expect(diffCalendarDays("2026-12-25", "2026-12-24")).toBe(-1);
  });

  it("returns H+3 WIB as max due date", () => {
    const now = new Date("2026-12-24T17:30:00.000Z"); // 2026-12-25 WIB
    expect(getMaxDueDateWib(now)).toBe("2026-12-28");
  });

  it("allows due dates from H+0 through H+3 WIB and rejects H-1 and H+4", () => {
    const now = new Date("2026-12-24T17:30:00.000Z"); // 2026-12-25 WIB
    expect(isValidDueDateWib("2026-12-24", now)).toBe(false);
    expect(isValidDueDateWib("2026-12-25", now)).toBe(true);
    expect(isValidDueDateWib("2026-12-26", now)).toBe(true);
    expect(isValidDueDateWib("2026-12-27", now)).toBe(true);
    expect(isValidDueDateWib("2026-12-28", now)).toBe(true);
    expect(isValidDueDateWib("2026-12-29", now)).toBe(false);
    expect(isValidDueDateWib("2026-02-30", now)).toBe(false);
  });
});

describe("isWithinCancelWindow", () => {
  it("returns true at exact 15m00s boundary and false at 15m01s", () => {
    const borrowedAt = "2026-12-24T03:00:00.000Z";
    expect(isWithinCancelWindow(borrowedAt, new Date("2026-12-24T03:15:00.000Z"))).toBe(true);
    expect(isWithinCancelWindow(borrowedAt, new Date("2026-12-24T03:15:01.000Z"))).toBe(false);
  });

  it("returns false for timestamps in the future or invalid ISO strings", () => {
    expect(
      isWithinCancelWindow("2026-12-24T03:05:00.000Z", new Date("2026-12-24T03:00:00.000Z")),
    ).toBe(false);
    expect(isWithinCancelWindow("not-a-date", new Date("2026-12-24T03:00:00.000Z"))).toBe(false);
  });
});

describe("classifyLoanSchedule", () => {
  it("classifies active, due_today, and overdue relative to todayWib", () => {
    expect(classifyLoanSchedule("2026-12-27", "2026-12-25")).toEqual({
      status: "active",
      daysDiff: 2,
    });
    expect(classifyLoanSchedule("2026-12-25", "2026-12-25")).toEqual({
      status: "due_today",
      daysDiff: 0,
    });
    expect(classifyLoanSchedule("2026-12-23", "2026-12-25")).toEqual({
      status: "overdue",
      daysDiff: -2,
    });
  });
});

describe("determineReminderType", () => {
  it("sends h_minus_1 only for loans lasting at least 2 WIB calendar days", () => {
    // Borrowed 2026-12-24 10:00 WIB, due 2026-12-26 (2 days) -> H-1 on 2026-12-25
    expect(
      determineReminderType("2026-12-24T03:00:00.000Z", "2026-12-26", "2026-12-25", 0),
    ).toBe("h_minus_1");

    // Borrowed 2026-12-24 10:00 WIB, due 2026-12-25 (1 day) -> no H-1
    expect(
      determineReminderType("2026-12-24T03:00:00.000Z", "2026-12-25", "2026-12-24", 0),
    ).toBeNull();

    // Midnight WIB drift: 2026-12-24T17:30Z is 2026-12-25 00:30 WIB, due 2026-12-26 (1 WIB day) -> no H-1
    expect(
      determineReminderType("2026-12-24T17:30:00.000Z", "2026-12-26", "2026-12-25", 0),
    ).toBeNull();

    // 3-day loan: no reminder at H-2
    expect(
      determineReminderType("2026-12-24T03:00:00.000Z", "2026-12-27", "2026-12-25", 0),
    ).toBeNull();
  });

  it("sends due_today when todayWib equals dueDate", () => {
    expect(
      determineReminderType("2026-12-24T03:00:00.000Z", "2026-12-24", "2026-12-24", 0),
    ).toBe("due_today");
  });

  it("sends overdue when past dueDate and overdueCountSent is below 7", () => {
    expect(
      determineReminderType("2026-12-20T03:00:00.000Z", "2026-12-22", "2026-12-23", 0),
    ).toBe("overdue");
    expect(
      determineReminderType("2026-12-20T03:00:00.000Z", "2026-12-22", "2026-12-29", 6),
    ).toBe("overdue");
  });

  it("stops overdue reminders when overdueCountSent reaches 7 or more", () => {
    expect(
      determineReminderType("2026-12-20T03:00:00.000Z", "2026-12-22", "2026-12-30", 7),
    ).toBeNull();
    expect(
      determineReminderType("2026-12-20T03:00:00.000Z", "2026-12-22", "2026-12-31", 8),
    ).toBeNull();
  });
});
