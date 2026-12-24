export const UMS_EMAIL_DOMAIN = "student.ums.ac.id";
export const MAX_ACTIVE_UNITS = 3;
export const MAX_BORROW_DAYS = 3;
export const CANCEL_WINDOW_MINUTES = 15;
export const MAX_OVERDUE_REMINDERS = 7;
export const FULL_NAME_MAX_LENGTH = 120;

export const ITEM_CATEGORIES = [
  "Elektronik & Kabel",
  "Alat Tulis & Kuliah",
  "Perlengkapan Harian",
  "Lainnya",
] as const;

export const ITEM_CONDITIONS = [
  "Baru",
  "Baik / Layak Pakai",
  "Cukup Baik",
] as const;

export type ItemCategory = (typeof ITEM_CATEGORIES)[number];
export type ItemCondition = (typeof ITEM_CONDITIONS)[number];
export type ReturnCondition = "good" | "damaged";
