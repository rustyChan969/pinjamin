import { createHash, timingSafeEqual } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { getServerEnv } from "@/lib/config/env";
import {
  determineReminderType,
  diffCalendarDays,
  getWibDateString,
} from "@/lib/domain/dates";
import {
  EmailConfigError,
  EmailSendError,
  sendEmail,
} from "@/lib/email/adapter";
import {
  buildReminderEmail,
  type EmailLoanItem,
} from "@/lib/email/templates";
import { createServiceRoleClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

interface BorrowerProfileRelation {
  email: string | null;
  full_name: string | null;
  nim: string | null;
}

interface LoanItemRelation {
  quantity: number;
  return_status: string;
  items: { name: string | null } | Array<{ name: string | null }> | null;
}

interface ReminderLogRelation {
  reminder_type: string;
  sent_for_date: string;
}

interface OpenLoanRow {
  id: string;
  loan_code: string;
  due_date: string;
  borrowed_at: string;
  profiles: BorrowerProfileRelation | BorrowerProfileRelation[] | null;
  loan_items: LoanItemRelation[] | null;
  reminder_logs: ReminderLogRelation[] | null;
}

function jsonNoStore(body: unknown, status: number): NextResponse {
  return NextResponse.json(body, {
    status,
    headers: { "Cache-Control": "no-store" },
  });
}

function isAuthorizedBearer(
  authorizationHeader: string | null,
  expectedSecret: string,
): boolean {
  if (!authorizationHeader || !authorizationHeader.startsWith("Bearer ")) {
    return false;
  }
  const provided = authorizationHeader.slice("Bearer ".length);
  if (provided.length === 0 || /\s/.test(provided)) {
    return false;
  }

  const expectedDigest = createHash("sha256").update(expectedSecret, "utf8").digest();
  const providedDigest = createHash("sha256").update(provided, "utf8").digest();
  return timingSafeEqual(expectedDigest, providedDigest);
}

function extractSingle<T>(relation: T | T[] | null | undefined): T | null {
  if (!relation) {
    return null;
  }
  return Array.isArray(relation) ? (relation[0] ?? null) : relation;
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

function isMissingTableError(code: string | undefined): boolean {
  return code === "PGRST205" || code === "42P01";
}

export async function GET(request: NextRequest): Promise<NextResponse> {
  const rawCronSecret = getServerEnv().cronSecret;
  const cronSecret = rawCronSecret?.trim() ?? "";

  if (!cronSecret) {
    return jsonNoStore(
      { error: "CRON_SECRET belum dikonfigurasi pada server." },
      503,
    );
  }

  if (!isAuthorizedBearer(request.headers.get("authorization"), cronSecret)) {
    return jsonNoStore({ error: "Akses cron tidak diizinkan." }, 401);
  }

  let supabase: ReturnType<typeof createServiceRoleClient>;
  try {
    supabase = createServiceRoleClient();
  } catch {
    return jsonNoStore(
      { error: "Konfigurasi service role Supabase belum lengkap." },
      503,
    );
  }

  const { data: loansData, error: loansError } = await supabase
    .from("loans")
    .select(
      "id, loan_code, due_date, borrowed_at, profiles(email, full_name, nim), loan_items(quantity, return_status, items(name)), reminder_logs(reminder_type, sent_for_date)",
    )
    .in("status", ["active", "partially_returned"]);

  if (loansError) {
    if (isMissingTableError(loansError.code)) {
      return jsonNoStore(
        { error: "Skema database belum siap untuk pengingat harian." },
        503,
      );
    }
    console.error(
      "[cron/reminders] Failed to query open loans:",
      loansError.code ?? "query_error",
    );
    return jsonNoStore(
      { error: "Gagal memuat daftar pinjaman untuk pengingat." },
      500,
    );
  }

  const loans = (loansData ?? []) as OpenLoanRow[];
  const todayWib = getWibDateString();
  const scanned = loans.length;
  let sent = 0;
  let skipped = 0;
  let failed = 0;

  for (const loan of loans) {
    const profile = extractSingle(loan.profiles);
    const borrowerEmail = profile?.email?.trim() ?? "";
    const nim = profile?.nim?.trim() ?? "";

    if (!borrowerEmail) {
      skipped += 1;
      continue;
    }

    const unreturnedItems: EmailLoanItem[] = [];
    for (const loanItem of loan.loan_items ?? []) {
      if (loanItem.return_status !== "borrowed") {
        continue;
      }
      const itemRecord = extractSingle(loanItem.items);
      const itemName = itemRecord?.name?.trim() ?? "";
      if (itemName && typeof loanItem.quantity === "number" && loanItem.quantity > 0) {
        unreturnedItems.push({ name: itemName, quantity: loanItem.quantity });
      }
    }

    if (unreturnedItems.length === 0) {
      skipped += 1;
      continue;
    }

    const logs = loan.reminder_logs ?? [];
    const overdueCountSent = logs.filter(
      (log) => log.reminder_type === "overdue",
    ).length;

    const reminderType = determineReminderType(
      loan.borrowed_at,
      loan.due_date,
      todayWib,
      overdueCountSent,
    );

    if (!reminderType) {
      skipped += 1;
      continue;
    }

    const alreadySentToday = logs.some(
      (log) =>
        log.reminder_type === reminderType && log.sent_for_date === todayWib,
    );
    if (alreadySentToday) {
      skipped += 1;
      continue;
    }

    const isOneTimeReminder =
      reminderType === "h_minus_1" || reminderType === "due_today";
    if (
      isOneTimeReminder &&
      logs.some((log) => log.reminder_type === reminderType)
    ) {
      skipped += 1;
      continue;
    }

    const borrowerName =
      profile?.full_name?.trim() || nim.toUpperCase() || borrowerEmail;
    const daysOverdue =
      reminderType === "overdue"
        ? Math.max(1, diffCalendarDays(loan.due_date, todayWib))
        : undefined;
    const overdueReminderNumber =
      reminderType === "overdue" ? overdueCountSent + 1 : undefined;

    const template = buildReminderEmail(reminderType, {
      borrowerName,
      nim,
      loanCode: loan.loan_code,
      items: unreturnedItems,
      dueDate: loan.due_date,
      daysOverdue,
      overdueReminderNumber,
    });

    let emailResult: Awaited<ReturnType<typeof sendEmail>>;
    try {
      emailResult = await sendEmail({
        to: [{ email: borrowerEmail, name: borrowerName }],
        subject: template.subject,
        htmlContent: template.htmlContent,
        textContent: template.textContent,
      });
    } catch (error) {
      if (error instanceof EmailConfigError) {
        console.error("[cron/reminders] Email configuration error");
        return jsonNoStore(
          { error: "Konfigurasi layanan email belum lengkap pada server." },
          503,
        );
      }
      console.error(
        "[cron/reminders] Failed to send reminder:",
        loan.id,
        formatSafeErrorTag(error),
      );
      failed += 1;
      continue;
    }

    if (emailResult.skipped) {
      skipped += 1;
      continue;
    }

    const { error: insertError } = await supabase.from("reminder_logs").insert({
      loan_id: loan.id,
      reminder_type: reminderType,
      sent_for_date: todayWib,
      provider_message_id: emailResult.messageId,
    });

    if (insertError) {
      if (insertError.code === "23505") {
        skipped += 1;
        continue;
      }
      console.error(
        "[cron/reminders] Failed to record reminder log:",
        loan.id,
        insertError.code ?? "insert_error",
      );
      failed += 1;
      continue;
    }

    sent += 1;
  }

  return jsonNoStore(
    { dateWib: todayWib, scanned, sent, skipped, failed },
    200,
  );
}
