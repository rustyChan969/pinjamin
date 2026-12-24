import {
  CANCEL_WINDOW_MINUTES,
  MAX_ACTIVE_UNITS,
  MAX_BORROW_DAYS,
  UMS_EMAIL_DOMAIN,
  type ItemCategory,
  type ItemCondition,
  type ReturnCondition,
} from "@/lib/domain/constants";

export type ProfileRole = "student" | "admin";
export type ItemStatus = "published" | "pending_review" | "archived";
export type LoanStatus =
  | "active"
  | "partially_returned"
  | "completed"
  | "cancelled";
export type LoanItemReturnStatus = "borrowed" | "returned";
export type ReminderType = "h_minus_1" | "due_today" | "overdue";

export interface Profile {
  id: string;
  email: string;
  nim: string;
  full_name: string;
  role: ProfileRole;
  created_at: string;
}

export interface Item {
  id: string;
  name: string;
  category: ItemCategory;
  description: string | null;
  condition: ItemCondition;
  photo_url: string | null;
  quantity_total: number;
  quantity_available: number;
  quantity_quarantined: number;
  donor_id: string | null;
  status: ItemStatus;
  location_label: string;
  locker_slot_code: string | null;
  created_at: string;
}

export interface Loan {
  id: string;
  borrower_id: string;
  loan_code: string;
  due_date: string;
  notes: string | null;
  status: LoanStatus;
  borrowed_at: string;
  completed_at: string | null;
  cancelled_at: string | null;
}

export interface LoanItem {
  id: string;
  loan_id: string;
  item_id: string;
  quantity: number;
  return_status: LoanItemReturnStatus;
  return_condition: ReturnCondition | null;
  return_notes: string | null;
  return_photo_url: string | null;
  returned_at: string | null;
}

export interface ReminderLog {
  id: string;
  loan_id: string;
  reminder_type: ReminderType;
  sent_for_date: string;
  sent_at: string;
  provider_message_id: string | null;
}

// Canonical snake_case RPC parameter and response contracts matching
// supabase/migrations/202612240001_pinjamin_phase1.sql.
export interface CreateLoanItemInput {
  item_id: string;
  quantity: number;
}

export interface CreateLoanParams {
  p_items: CreateLoanItemInput[];
  p_due_date: string;
  p_notes?: string | null;
  p_full_name?: string | null;
}

export interface CreateLoanResponse {
  loan_id: string;
  loan_code: string;
  due_date: string;
  borrowed_at: string;
}

export interface CancelLoanParams {
  p_loan_id: string;
}

export interface CancelLoanResponse {
  loan_id: string;
  loan_code: string;
  status: "cancelled";
  cancelled_at: string;
}

export interface ReturnLoanItemInput {
  loan_item_id: string;
  condition: ReturnCondition;
  notes?: string | null;
  photo_url?: string | null;
}

export interface ReturnLoanItemsParams {
  p_loan_id: string;
  p_returns: ReturnLoanItemInput[];
}

export interface ReturnedLoanItemSummary {
  loan_item_id: string;
  item_id: string;
  item_name: string;
  quantity: number;
  condition: ReturnCondition;
  notes: string | null;
  photo_url: string | null;
  returned_at: string;
}

export interface ReturnLoanItemsResponse {
  loan_status: "partially_returned" | "completed";
  returned_items: ReturnedLoanItemSummary[];
  has_damaged: boolean;
}

export type RpcErrorCode =
  | "UNAUTHORIZED_DOMAIN"
  | "OVERDUE_BLOCKED"
  | "QUOTA_EXCEEDED"
  | "INVALID_DUE_DATE"
  | "INSUFFICIENT_STOCK"
  | "FULL_NAME_REQUIRED"
  | "LOAN_NOT_FOUND"
  | "CANCEL_WINDOW_EXPIRED"
  | "LOAN_ALREADY_RETURNED"
  | "LOAN_ALREADY_CANCELLED"
  | "INVALID_RETURN_NOTES"
  | "INVALID_ITEMS"
  | "ITEM_NOT_FOUND"
  | "INVALID_RETURN_ITEMS"
  | "LOAN_ITEM_NOT_FOUND"
  | "UNKNOWN_ERROR";

export interface ParsedRpcError {
  code: RpcErrorCode;
  message: string;
  itemName?: string;
  rawMessage?: string;
}

const EXACT_RPC_ERROR_MESSAGES: Record<
  Exclude<RpcErrorCode, "INSUFFICIENT_STOCK" | "ITEM_NOT_FOUND" | "UNKNOWN_ERROR">,
  string
> = {
  UNAUTHORIZED_DOMAIN: `Hanya akun mahasiswa dengan email @${UMS_EMAIL_DOMAIN} yang dapat melakukan transaksi.`,
  OVERDUE_BLOCKED:
    "Akun kamu masih memiliki pinjaman yang melewati batas waktu. Kembalikan barang terlambat terlebih dahulu.",
  QUOTA_EXCEEDED: `Total pinjaman aktif tidak boleh melebihi ${MAX_ACTIVE_UNITS} unit.`,
  INVALID_DUE_DATE: `Tanggal pengembalian harus antara hari ini dan maksimal ${MAX_BORROW_DAYS} hari ke depan (WIB).`,
  FULL_NAME_REQUIRED: "Nama lengkap wajib diisi (2 sampai 120 karakter) sebelum melanjutkan.",
  LOAN_NOT_FOUND: "Transaksi pinjaman tidak ditemukan atau bukan milik akun kamu.",
  CANCEL_WINDOW_EXPIRED: `Batas pembatalan mandiri (${CANCEL_WINDOW_MINUTES} menit setelah meminjam) sudah berakhir.`,
  LOAN_ALREADY_RETURNED: "Transaksi ini sudah memiliki barang yang dikembalikan atau telah selesai.",
  LOAN_ALREADY_CANCELLED: "Transaksi pinjaman ini sudah dibatalkan sebelumnya.",
  INVALID_RETURN_NOTES: "Catatan kendala wajib diisi saat menandai barang rusak atau bermasalah.",
  INVALID_ITEMS: "Daftar barang pinjaman tidak valid. Periksa kembali pilihan dan jumlah unit.",
  INVALID_RETURN_ITEMS: "Daftar barang pengembalian tidak valid. Periksa kembali pilihan kamu.",
  LOAN_ITEM_NOT_FOUND: "Baris barang pada transaksi ini tidak ditemukan.",
};

function parsePrefixedError(
  trimmed: string,
  prefix: "INSUFFICIENT_STOCK:" | "ITEM_NOT_FOUND:",
): { matched: boolean; itemName?: string } {
  if (!trimmed.startsWith(prefix)) {
    return { matched: false };
  }
  const suffix = trimmed.slice(prefix.length).trim();
  return {
    matched: true,
    itemName: suffix.length > 0 ? suffix : undefined,
  };
}

export function parseRpcError(
  error: { message?: string | null } | null | undefined,
): ParsedRpcError {
  const raw = error?.message ?? "";
  const trimmed = raw.trim();

  if (trimmed.length === 0) {
    return {
      code: "UNKNOWN_ERROR",
      message: "Terjadi kendala saat memproses transaksi. Silakan coba lagi.",
    };
  }

  const stockError = parsePrefixedError(trimmed, "INSUFFICIENT_STOCK:");
  if (stockError.matched) {
    return {
      code: "INSUFFICIENT_STOCK",
      itemName: stockError.itemName,
      message: stockError.itemName
        ? `Stok barang "${stockError.itemName}" tidak mencukupi.`
        : "Stok salah satu barang tidak mencukupi.",
      rawMessage: trimmed,
    };
  }

  const missingItemError = parsePrefixedError(trimmed, "ITEM_NOT_FOUND:");
  if (missingItemError.matched) {
    return {
      code: "ITEM_NOT_FOUND",
      itemName: missingItemError.itemName,
      message: missingItemError.itemName
        ? `Barang "${missingItemError.itemName}" tidak tersedia di katalog.`
        : "Salah satu barang tidak tersedia di katalog.",
      rawMessage: trimmed,
    };
  }

  if (Object.hasOwn(EXACT_RPC_ERROR_MESSAGES, trimmed)) {
    const code = trimmed as keyof typeof EXACT_RPC_ERROR_MESSAGES;
    return {
      code,
      message: EXACT_RPC_ERROR_MESSAGES[code],
      rawMessage: trimmed,
    };
  }

  return {
    code: "UNKNOWN_ERROR",
    message: "Terjadi kendala saat memproses transaksi. Silakan coba lagi.",
    rawMessage: trimmed,
  };
}
