import { after, NextResponse, type NextRequest } from "next/server";
import { getCurrentStudent } from "@/lib/auth/session";
import { invalidateCatalogCache } from "@/lib/catalog/cache";
import { MAX_BORROW_DAYS } from "@/lib/domain/constants";
import { isValidDueDateWib } from "@/lib/domain/dates";
import {
  createLoanSchema,
  needsStudentNimCompletion,
} from "@/lib/domain/validation";
import {
  EmailSendError,
  getEmailDeliveryStatus,
  sendEmail,
} from "@/lib/email/adapter";
import {
  buildBorrowConfirmationEmail,
  type EmailLoanItem,
} from "@/lib/email/templates";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import {
  parseRpcError,
  type CreateLoanParams,
  type CreateLoanResponse,
  type RpcErrorCode,
} from "@/types/database";

interface LoanItemWithNameRow {
  item_id: string;
  quantity: number;
  items: { name: string } | Array<{ name: string }> | null;
}

function jsonNoStore(body: unknown, status: number): NextResponse {
  const response = NextResponse.json(body, { status });
  response.headers.set("Cache-Control", "private, no-store");
  return response;
}

function normalizeOptionalString(value: unknown): unknown {
  if (typeof value !== "string") {
    return value;
  }
  const trimmed = value.trim();
  return trimmed.length === 0 ? undefined : trimmed;
}

function mapRpcErrorStatus(code: RpcErrorCode): number {
  switch (code) {
    case "OVERDUE_BLOCKED":
    case "QUOTA_EXCEEDED":
    case "INSUFFICIENT_STOCK":
    case "ITEM_NOT_FOUND":
      return 409;
    case "INVALID_DUE_DATE":
    case "FULL_NAME_REQUIRED":
    case "INVALID_ITEMS":
      return 422;
    case "UNAUTHORIZED_DOMAIN":
      return 403;
    default:
      return 500;
  }
}

function isValidCreateLoanResponse(value: unknown): value is CreateLoanResponse {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return false;
  }
  const record = value as Record<string, unknown>;
  return (
    typeof record.loan_id === "string" &&
    record.loan_id.trim().length > 0 &&
    typeof record.loan_code === "string" &&
    record.loan_code.trim().length > 0 &&
    typeof record.due_date === "string" &&
    record.due_date.trim().length > 0 &&
    typeof record.borrowed_at === "string" &&
    record.borrowed_at.trim().length > 0
  );
}

function extractItemName(
  relation: LoanItemWithNameRow["items"],
): string | null {
  if (!relation) {
    return null;
  }
  if (Array.isArray(relation)) {
    const first = relation[0];
    return typeof first?.name === "string" && first.name.trim().length > 0
      ? first.name.trim()
      : null;
  }
  return typeof relation.name === "string" && relation.name.trim().length > 0
    ? relation.name.trim()
    : null;
}

function formatSafeErrorTag(error: unknown): string {
  if (error instanceof EmailSendError) {
    return `${error.name}:${error.statusCode ?? "unknown"}`;
  }
  if (error instanceof Error) {
    return error.name;
  }
  return "unknown_error";
}

export async function POST(request: NextRequest): Promise<NextResponse> {
  const student = await getCurrentStudent();
  if (!student) {
    return jsonNoStore(
      {
        error: "Silakan masuk terlebih dahulu.",
        code: "UNAUTHENTICATED",
      },
      401,
    );
  }

  if (needsStudentNimCompletion(student.email, student.profile.nim)) {
    return jsonNoStore(
      {
        error: "Lengkapi NIM mahasiswa kamu terlebih dahulu sebelum meminjam.",
        code: "NIM_REQUIRED",
      },
      403,
    );
  }

  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return jsonNoStore(
      { error: "Format permintaan peminjaman tidak valid." },
      422,
    );
  }

  if (
    typeof rawBody !== "object" ||
    rawBody === null ||
    Array.isArray(rawBody)
  ) {
    return jsonNoStore(
      { error: "Format permintaan peminjaman tidak valid." },
      422,
    );
  }

  const payload = rawBody as Record<string, unknown>;
  const parsed = createLoanSchema.safeParse({
    items: payload.items,
    dueDate: payload.dueDate,
    notes: normalizeOptionalString(payload.notes),
    fullName: normalizeOptionalString(payload.fullName),
  });

  if (!parsed.success) {
    return jsonNoStore(
      {
        error:
          parsed.error.issues[0]?.message ??
          "Data peminjaman tidak valid. Periksa kembali isian kamu.",
      },
      422,
    );
  }

  if (!isValidDueDateWib(parsed.data.dueDate)) {
    return jsonNoStore(
      {
        error: `Tanggal pengembalian harus antara hari ini dan maksimal ${MAX_BORROW_DAYS} hari ke depan (WIB).`,
      },
      422,
    );
  }

  const rpcParams: CreateLoanParams = {
    p_items: parsed.data.items.map((item) => ({
      item_id: item.itemId,
      quantity: item.quantity,
    })),
    p_due_date: parsed.data.dueDate,
    p_notes: parsed.data.notes ?? null,
    p_full_name: parsed.data.fullName ?? null,
  };

  const supabase = await createServerSupabaseClient();
  const { data: rpcData, error: rpcError } = await supabase.rpc(
    "create_loan",
    rpcParams,
  );

  if (rpcError) {
    const parsedError = parseRpcError(rpcError);
    const status = mapRpcErrorStatus(parsedError.code);
    if (status >= 500) {
      console.error("[loans] create_loan RPC failed:", parsedError.code);
    }
    return jsonNoStore(
      { error: parsedError.message, code: parsedError.code },
      status,
    );
  }

  if (!isValidCreateLoanResponse(rpcData)) {
    console.error("[loans] create_loan returned incomplete payload");
    return jsonNoStore(
      {
        error: "Respons transaksi peminjaman tidak lengkap. Periksa riwayat pinjaman kamu.",
        code: "UNKNOWN_ERROR",
      },
      500,
    );
  }

  invalidateCatalogCache();

  const emailStatus = getEmailDeliveryStatus();
  let emailWarning = false;
  let emailSkipped = false;

  if (!emailStatus.configured) {
    emailWarning = true;
    emailSkipped = emailStatus.skipped;
  } else {
    const borrowerName =
      parsed.data.fullName ?? student.profile.full_name.trim();
    const borrowerEmail = student.email;
    const borrowerNim = student.profile.nim;
    const loanId = rpcData.loan_id;
    const loanCode = rpcData.loan_code;
    const dueDate = rpcData.due_date;
    const notes = parsed.data.notes ?? null;

    after(async () => {
      try {
        const { data: loanItemsData, error: loanItemsError } = await supabase
          .from("loan_items")
          .select("item_id, quantity, items(name)")
          .eq("loan_id", loanId);

        if (loanItemsError || !loanItemsData || loanItemsData.length === 0) {
          console.error(
            "[loans] Failed to load loan items for email:",
            loanItemsError?.code ?? "empty_rows",
          );
          return;
        }

        const emailItems: EmailLoanItem[] = [];
        for (const row of loanItemsData as LoanItemWithNameRow[]) {
          const name = extractItemName(row.items);
          if (name && typeof row.quantity === "number" && row.quantity > 0) {
            emailItems.push({ name, quantity: row.quantity });
          }
        }

        if (emailItems.length === 0) {
          console.error("[loans] Loan item names unavailable for confirmation email");
          return;
        }

        const template = buildBorrowConfirmationEmail({
          borrowerName,
          nim: borrowerNim,
          loanCode,
          items: emailItems,
          dueDate,
          notes,
        });

        await sendEmail({
          to: [{ email: borrowerEmail, name: borrowerName }],
          subject: template.subject,
          htmlContent: template.htmlContent,
          textContent: template.textContent,
        });
      } catch (error) {
        console.error(
          "[loans] Confirmation email failed:",
          formatSafeErrorTag(error),
        );
      }
    });
  }

  const responseBody: {
    loanId: string;
    loanCode: string;
    dueDate: string;
    borrowedAt: string;
    emailWarning?: boolean;
    emailSkipped?: boolean;
  } = {
    loanId: rpcData.loan_id,
    loanCode: rpcData.loan_code,
    dueDate: rpcData.due_date,
    borrowedAt: rpcData.borrowed_at,
  };

  if (emailWarning) {
    responseBody.emailWarning = true;
  }
  if (emailSkipped) {
    responseBody.emailSkipped = true;
  }

  return jsonNoStore(responseBody, 201);
}
