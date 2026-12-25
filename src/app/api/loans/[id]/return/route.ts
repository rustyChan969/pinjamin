import { after, NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { getCurrentStudent } from "@/lib/auth/session";
import { invalidateCatalogCache } from "@/lib/catalog/cache";
import { getServerEnv, publicEnv } from "@/lib/config/env";
import {
  isOwnedStoragePhotoUrl,
  returnItemsSchema,
} from "@/lib/domain/validation";
import {
  EmailSendError,
  getEmailDeliveryStatus,
  sendEmail,
} from "@/lib/email/adapter";
import {
  buildDamagedItemPicAlertEmail,
  buildReturnReceiptEmail,
  type EmailDamagedItem,
  type EmailReturnItem,
} from "@/lib/email/templates";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import {
  parseRpcError,
  type ReturnedLoanItemSummary,
  type ReturnLoanItemsParams,
  type ReturnLoanItemsResponse,
  type RpcErrorCode,
} from "@/types/database";

const loanIdSchema = z.uuid("ID transaksi pinjaman tidak valid.");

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

function sanitizeHttpUrl(value: string | null | undefined): string | null {
  if (typeof value !== "string") {
    return null;
  }
  const trimmed = value.trim();
  if (!trimmed) {
    return null;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      return null;
    }
    return parsed.toString();
  } catch {
    return null;
  }
}

function mapReturnErrorStatus(code: RpcErrorCode): number {
  switch (code) {
    case "LOAN_NOT_FOUND":
    case "LOAN_ITEM_NOT_FOUND":
      return 404;
    case "LOAN_ALREADY_RETURNED":
    case "LOAN_ALREADY_CANCELLED":
      return 409;
    case "INVALID_RETURN_NOTES":
    case "INVALID_RETURN_ITEMS":
      return 422;
    case "UNAUTHORIZED_DOMAIN":
      return 403;
    default:
      return 500;
  }
}

function isValidReturnedItem(value: unknown): value is ReturnedLoanItemSummary {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return false;
  }
  const record = value as Record<string, unknown>;
  return (
    typeof record.loan_item_id === "string" &&
    record.loan_item_id.trim().length > 0 &&
    typeof record.item_id === "string" &&
    record.item_id.trim().length > 0 &&
    typeof record.item_name === "string" &&
    record.item_name.trim().length > 0 &&
    typeof record.quantity === "number" &&
    record.quantity > 0 &&
    (record.condition === "good" || record.condition === "damaged") &&
    (record.notes === null || typeof record.notes === "string") &&
    (record.photo_url === null || typeof record.photo_url === "string") &&
    typeof record.returned_at === "string"
  );
}

function isValidReturnResponse(value: unknown): value is ReturnLoanItemsResponse {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return false;
  }
  const record = value as Record<string, unknown>;
  return (
    (record.loan_status === "partially_returned" ||
      record.loan_status === "completed") &&
    typeof record.has_damaged === "boolean" &&
    Array.isArray(record.returned_items) &&
    record.returned_items.every(isValidReturnedItem)
  );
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

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
): Promise<NextResponse> {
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

  const { id } = await context.params;
  const parsedId = loanIdSchema.safeParse(id);
  if (!parsedId.success) {
    return jsonNoStore(
      {
        error: "ID transaksi pinjaman tidak valid.",
        code: "INVALID_LOAN_ID",
      },
      422,
    );
  }

  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return jsonNoStore(
      { error: "Format permintaan pengembalian tidak valid." },
      422,
    );
  }

  if (
    typeof rawBody !== "object" ||
    rawBody === null ||
    Array.isArray(rawBody)
  ) {
    return jsonNoStore(
      { error: "Format permintaan pengembalian tidak valid." },
      422,
    );
  }

  const payload = rawBody as Record<string, unknown>;
  const normalizedReturns = Array.isArray(payload.returns)
    ? payload.returns.map((entry) => {
        if (typeof entry !== "object" || entry === null || Array.isArray(entry)) {
          return entry;
        }
        const row = entry as Record<string, unknown>;
        return {
          loanItemId: row.loanItemId,
          condition: row.condition,
          notes: normalizeOptionalString(row.notes),
          photoUrl: normalizeOptionalString(row.photoUrl),
        };
      })
    : payload.returns;

  const parsed = returnItemsSchema.safeParse({
    loanId: parsedId.data,
    returns: normalizedReturns,
  });

  if (!parsed.success) {
    return jsonNoStore(
      {
        error:
          parsed.error.issues[0]?.message ??
          "Data pengembalian tidak valid. Periksa kembali isian kamu.",
      },
      422,
    );
  }

  if (publicEnv.supabaseUrl) {
    const hasInvalidPhotoUrl = parsed.data.returns.some(
      (entry) =>
        entry.photoUrl !== undefined &&
        !isOwnedStoragePhotoUrl(
          entry.photoUrl,
          publicEnv.supabaseUrl,
          student.userId,
        ),
    );
    if (hasInvalidPhotoUrl) {
      return jsonNoStore(
        { error: "URL foto harus berasal dari penyimpanan resmi aplikasi." },
        422,
      );
    }
  }

  const rpcParams: ReturnLoanItemsParams = {
    p_loan_id: parsed.data.loanId,
    p_returns: parsed.data.returns.map((entry) => ({
      loan_item_id: entry.loanItemId,
      condition: entry.condition,
      notes: entry.notes ?? null,
      photo_url: entry.photoUrl ? sanitizeHttpUrl(entry.photoUrl) : null,
    })),
  };

  const supabase = await createServerSupabaseClient();
  const { data: rpcData, error: rpcError } = await supabase.rpc(
    "return_loan_items",
    rpcParams,
  );

  if (rpcError) {
    const parsedError = parseRpcError(rpcError);
    const status = mapReturnErrorStatus(parsedError.code);
    if (status >= 500) {
      console.error("[loans/return] return_loan_items RPC failed:", parsedError.code);
    }
    return jsonNoStore(
      { error: parsedError.message, code: parsedError.code },
      status,
    );
  }

  if (!isValidReturnResponse(rpcData)) {
    console.error("[loans/return] return_loan_items returned incomplete payload");
    return jsonNoStore(
      {
        error:
          "Respons pengembalian tidak lengkap. Muat ulang halaman untuk memastikan status transaksi.",
        code: "UNKNOWN_ERROR",
      },
      500,
    );
  }

  invalidateCatalogCache();

  const emailStatus = getEmailDeliveryStatus();
  const { picEmail } = getServerEnv();
  const loanCode: string | null = null;
  let emailWarning = false;
  let emailSkipped = false;
  let picAlertWarning = false;
  let picAlertSkipped = false;

  if (!emailStatus.configured) {
    emailWarning = true;
    emailSkipped = emailStatus.skipped;
    if (rpcData.has_damaged) {
      picAlertWarning = true;
      picAlertSkipped = emailStatus.skipped;
    }
  } else {
    if (rpcData.has_damaged && !picEmail) {
      console.warn(
        "[loans/return] PIC_EMAIL belum diatur; laporan kerusakan tidak dapat dikirim ke PIC.",
      );
      picAlertWarning = true;
    }

    const loanId = parsed.data.loanId;
    const borrowerEmail = student.email;
    const borrowerNim = student.profile.nim;
    const borrowerName =
      student.profile.full_name.trim() ||
      student.profile.nim.trim().toUpperCase() ||
      student.email;
    const returnedItems = rpcData.returned_items;
    const loanCompleted = rpcData.loan_status === "completed";
    const hasDamaged = rpcData.has_damaged;

    after(async () => {
      try {
        const { data: loanRow, error: loanLookupError } = await supabase
          .from("loans")
          .select("loan_code")
          .eq("id", loanId)
          .maybeSingle();

        if (
          loanLookupError ||
          !loanRow ||
          typeof (loanRow as { loan_code?: unknown }).loan_code !== "string" ||
          !(loanRow as { loan_code: string }).loan_code.trim()
        ) {
          console.error(
            "[loans/return] Failed to load loan_code for return email:",
            loanLookupError?.code ?? "missing_row",
          );
          return;
        }

        const resolvedLoanCode = (loanRow as { loan_code: string }).loan_code.trim();

        const receiptItems: EmailReturnItem[] = returnedItems.map((item) => ({
          name: item.item_name,
          quantity: item.quantity,
          condition: item.condition,
          notes: item.notes,
          photoUrl: sanitizeHttpUrl(item.photo_url),
        }));

        const tasks: Array<Promise<void>> = [
          (async () => {
            try {
              const receiptTemplate = buildReturnReceiptEmail({
                borrowerName,
                nim: borrowerNim,
                loanCode: resolvedLoanCode,
                items: receiptItems,
                loanCompleted,
              });

              await sendEmail({
                to: [{ email: borrowerEmail, name: borrowerName }],
                subject: receiptTemplate.subject,
                htmlContent: receiptTemplate.htmlContent,
                textContent: receiptTemplate.textContent,
              });
            } catch (error) {
              console.error(
                "[loans/return] Return receipt email failed:",
                formatSafeErrorTag(error),
              );
            }
          })(),
        ];

        if (hasDamaged && picEmail) {
          const damagedItems: EmailDamagedItem[] = returnedItems
            .filter((item) => item.condition === "damaged")
            .map((item) => ({
              name: item.item_name,
              quantity: item.quantity,
              notes: item.notes?.trim() ?? "",
              photoUrl: sanitizeHttpUrl(item.photo_url),
            }));

          if (damagedItems.length > 0) {
            tasks.push(
              (async () => {
                try {
                  const picTemplate = buildDamagedItemPicAlertEmail({
                    borrowerName,
                    nim: borrowerNim,
                    borrowerEmail,
                    loanCode: resolvedLoanCode,
                    items: damagedItems,
                  });

                  await sendEmail({
                    to: [{ email: picEmail, name: "PIC pinjam.in" }],
                    subject: picTemplate.subject,
                    htmlContent: picTemplate.htmlContent,
                    textContent: picTemplate.textContent,
                    replyTo: { email: borrowerEmail, name: borrowerName },
                  });
                } catch (error) {
                  console.error(
                    "[loans/return] PIC damage alert email failed:",
                    formatSafeErrorTag(error),
                  );
                }
              })(),
            );
          }
        }

        await Promise.allSettled(tasks);
      } catch (error) {
        console.error(
          "[loans/return] Post-return notification error:",
          formatSafeErrorTag(error),
        );
      }
    });
  }

  const responseBody: {
    loanId: string;
    loanCode: string | null;
    loanStatus: "partially_returned" | "completed";
    returnedItems: ReturnedLoanItemSummary[];
    hasDamaged: boolean;
    emailWarning?: boolean;
    emailSkipped?: boolean;
    picAlertWarning?: boolean;
    picAlertSkipped?: boolean;
  } = {
    loanId: parsed.data.loanId,
    loanCode,
    loanStatus: rpcData.loan_status,
    returnedItems: rpcData.returned_items,
    hasDamaged: rpcData.has_damaged,
  };

  if (emailWarning) {
    responseBody.emailWarning = true;
  }
  if (emailSkipped) {
    responseBody.emailSkipped = true;
  }
  if (picAlertWarning) {
    responseBody.picAlertWarning = true;
  }
  if (picAlertSkipped) {
    responseBody.picAlertSkipped = true;
  }

  return jsonNoStore(responseBody, 200);
}
