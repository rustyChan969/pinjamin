import {
  CANCEL_WINDOW_MINUTES,
  MAX_BORROW_DAYS,
  MAX_OVERDUE_REMINDERS,
} from "./constants";

const WIB_TIME_ZONE = "Asia/Jakarta";
const MS_PER_DAY = 86_400_000;
const MS_PER_MINUTE = 60_000;
const WIB_DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;

const wibDateFormatter = new Intl.DateTimeFormat("en-CA", {
  timeZone: WIB_TIME_ZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

function parseWibDateParts(wibDate: string): { year: number; month: number; day: number } | null {
  const match = WIB_DATE_PATTERN.exec(wibDate);
  if (!match) {
    return null;
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const candidate = new Date(Date.UTC(year, month - 1, day));

  if (
    candidate.getUTCFullYear() !== year ||
    candidate.getUTCMonth() !== month - 1 ||
    candidate.getUTCDate() !== day
  ) {
    return null;
  }

  return { year, month, day };
}

function parseWibDateToUtcMidnightMs(wibDate: string): number {
  const parts = parseWibDateParts(wibDate);
  if (!parts) {
    throw new Error(`Invalid WIB calendar date: ${wibDate}`);
  }
  return Date.UTC(parts.year, parts.month - 1, parts.day);
}

export function isValidCalendarDate(wibDate: string): boolean {
  return parseWibDateParts(wibDate) !== null;
}

export function getWibDateString(date: Date = new Date()): string {
  const parts = wibDateFormatter.formatToParts(date);
  const year = parts.find((part) => part.type === "year")?.value;
  const month = parts.find((part) => part.type === "month")?.value;
  const day = parts.find((part) => part.type === "day")?.value;

  if (!year || !month || !day) {
    throw new Error("Failed to format date in Asia/Jakarta timezone.");
  }

  return `${year}-${month}-${day}`;
}

export function addDaysToWibDate(wibDate: string, days: number): string {
  const targetMs = parseWibDateToUtcMidnightMs(wibDate) + days * MS_PER_DAY;
  const target = new Date(targetMs);
  const year = String(target.getUTCFullYear()).padStart(4, "0");
  const month = String(target.getUTCMonth() + 1).padStart(2, "0");
  const day = String(target.getUTCDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function diffCalendarDays(fromWibDate: string, toWibDate: string): number {
  return (parseWibDateToUtcMidnightMs(toWibDate) - parseWibDateToUtcMidnightMs(fromWibDate)) / MS_PER_DAY;
}

export function getMaxDueDateWib(now: Date = new Date()): string {
  return addDaysToWibDate(getWibDateString(now), MAX_BORROW_DAYS);
}

export function isValidDueDateWib(dueDate: string, now: Date = new Date()): boolean {
  if (!isValidCalendarDate(dueDate)) {
    return false;
  }
  const daysFromToday = diffCalendarDays(getWibDateString(now), dueDate);
  return daysFromToday >= 0 && daysFromToday <= MAX_BORROW_DAYS;
}

export function isWithinCancelWindow(borrowedAtIso: string, now: Date = new Date()): boolean {
  const borrowedAtMs = Date.parse(borrowedAtIso);
  if (Number.isNaN(borrowedAtMs)) {
    return false;
  }
  const elapsedMs = now.getTime() - borrowedAtMs;
  return elapsedMs >= 0 && elapsedMs <= CANCEL_WINDOW_MINUTES * MS_PER_MINUTE;
}

export function classifyLoanSchedule(
  dueDate: string,
  todayWib: string,
): { status: "active" | "due_today" | "overdue"; daysDiff: number } {
  const daysDiff = diffCalendarDays(todayWib, dueDate);
  if (daysDiff < 0) {
    return { status: "overdue", daysDiff };
  }
  if (daysDiff === 0) {
    return { status: "due_today", daysDiff: 0 };
  }
  return { status: "active", daysDiff };
}

export function determineReminderType(
  borrowedAtIso: string,
  dueDate: string,
  todayWib: string,
  overdueCountSent: number,
): "h_minus_1" | "due_today" | "overdue" | null {
  const borrowedAtMs = Date.parse(borrowedAtIso);
  if (Number.isNaN(borrowedAtMs) || !isValidCalendarDate(dueDate) || !isValidCalendarDate(todayWib)) {
    return null;
  }

  const borrowedWibDate = getWibDateString(new Date(borrowedAtMs));
  const durationDays = diffCalendarDays(borrowedWibDate, dueDate);
  const daysUntilDue = diffCalendarDays(todayWib, dueDate);

  if (daysUntilDue === 1) {
    return durationDays >= 2 ? "h_minus_1" : null;
  }
  if (daysUntilDue === 0) {
    return "due_today";
  }
  if (daysUntilDue < 0) {
    return overdueCountSent < MAX_OVERDUE_REMINDERS ? "overdue" : null;
  }
  return null;
}
