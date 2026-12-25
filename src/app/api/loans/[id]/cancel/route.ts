import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { getCurrentStudent } from "@/lib/auth/session";
import { invalidateCatalogCache } from "@/lib/catalog/cache";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import {
  parseRpcError,
  type CancelLoanParams,
  type CancelLoanResponse,
  type RpcErrorCode,
} from "@/types/database";

const loanIdSchema = z.uuid("ID transaksi pinjaman tidak valid.");

function jsonNoStore(body: unknown, status: number): NextResponse {
  const response = NextResponse.json(body, { status });
  response.headers.set("Cache-Control", "private, no-store");
  return response;
}

function mapCancelErrorStatus(code: RpcErrorCode): number {
  switch (code) {
    case "LOAN_NOT_FOUND":
      return 404;
    case "CANCEL_WINDOW_EXPIRED":
    case "LOAN_ALREADY_RETURNED":
    case "LOAN_ALREADY_CANCELLED":
      return 409;
    case "UNAUTHORIZED_DOMAIN":
      return 403;
    default:
      return 500;
  }
}

function isValidCancelLoanResponse(value: unknown): value is CancelLoanResponse {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return false;
  }
  const record = value as Record<string, unknown>;
  return (
    typeof record.loan_id === "string" &&
    record.loan_id.trim().length > 0 &&
    typeof record.loan_code === "string" &&
    record.loan_code.trim().length > 0 &&
    record.status === "cancelled" &&
    typeof record.cancelled_at === "string" &&
    record.cancelled_at.trim().length > 0
  );
}

export async function POST(
  _request: NextRequest,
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

  const rpcParams: CancelLoanParams = {
    p_loan_id: parsedId.data,
  };

  const supabase = await createServerSupabaseClient();
  const { data: rpcData, error: rpcError } = await supabase.rpc(
    "cancel_loan",
    rpcParams,
  );

  if (rpcError) {
    const parsedError = parseRpcError(rpcError);
    const status = mapCancelErrorStatus(parsedError.code);
    if (status >= 500) {
      console.error("[loans/cancel] cancel_loan RPC failed:", parsedError.code);
    }
    return jsonNoStore(
      { error: parsedError.message, code: parsedError.code },
      status,
    );
  }

  if (!isValidCancelLoanResponse(rpcData)) {
    console.error("[loans/cancel] cancel_loan returned incomplete payload");
    return jsonNoStore(
      {
        error:
          "Respons pembatalan tidak lengkap. Muat ulang halaman untuk memastikan status transaksi.",
        code: "UNKNOWN_ERROR",
      },
      500,
    );
  }

  invalidateCatalogCache();

  return jsonNoStore(
    {
      loanId: rpcData.loan_id,
      loanCode: rpcData.loan_code,
      status: rpcData.status,
      cancelledAt: rpcData.cancelled_at,
    },
    200,
  );
}
