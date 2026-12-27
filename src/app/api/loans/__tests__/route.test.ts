import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const scheduledAfterTasks: Array<() => Promise<unknown> | unknown> = [];

vi.mock("next/server", async (importOriginal) => {
  const actual = await importOriginal<typeof import("next/server")>();
  return {
    ...actual,
    after: (callback: () => Promise<unknown> | unknown) => {
      scheduledAfterTasks.push(callback);
    },
  };
});

async function flushAfterTasks() {
  const pending = scheduledAfterTasks.splice(0, scheduledAfterTasks.length);
  for (const task of pending) {
    await task();
  }
}

const mockGetCurrentStudent = vi.fn();
const mockRpc = vi.fn();
const mockLoanItemsEq = vi.fn();
const mockLoanItemsSelect = vi.fn(() => ({ eq: mockLoanItemsEq }));
const mockFrom = vi.fn(() => ({ select: mockLoanItemsSelect }));
const mockCreateServerSupabaseClient = vi.fn(async () => ({
  rpc: mockRpc,
  from: mockFrom,
}));
const mockSendEmail = vi.fn();
const mockGetEmailDeliveryStatus = vi.fn();

vi.mock("@/lib/auth/session", () => ({
  getCurrentStudent: () => mockGetCurrentStudent(),
}));

vi.mock("@/lib/supabase/server", () => ({
  createServerSupabaseClient: () => mockCreateServerSupabaseClient(),
}));

vi.mock("@/lib/email/adapter", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/email/adapter")>();
  return {
    ...actual,
    getEmailDeliveryStatus: () => mockGetEmailDeliveryStatus(),
    sendEmail: (...args: unknown[]) => mockSendEmail(...args),
  };
});

import { EmailSendError } from "@/lib/email/adapter";
import { POST } from "@/app/api/loans/route";

const TEST_ITEM_ID_1 = "00000000-0000-4000-8000-000000000001";
const TEST_ITEM_ID_2 = "00000000-0000-4000-8000-000000000002";
const TEST_LOAN_ID = "00000000-0000-4000-8000-000000000099";

const TEST_STUDENT = {
  userId: "00000000-0000-4000-8000-0000000000aa",
  email: "l200250268@student.ums.ac.id",
  profile: {
    id: "00000000-0000-4000-8000-0000000000aa",
    email: "l200250268@student.ums.ac.id",
    nim: "l200250268",
    full_name: "Mahasiswa Uji",
    role: "student" as const,
    created_at: "2026-12-20T00:00:00Z",
  },
};

function makeLoanRequest(body: unknown): NextRequest {
  return new NextRequest("https://pinjam.test/api/loans", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

beforeEach(() => {
  vi.clearAllMocks();
  scheduledAfterTasks.length = 0;
  vi.useFakeTimers();
  // 2026-12-24 15:00 WIB
  vi.setSystemTime(new Date("2026-12-24T08:00:00Z"));

  mockGetCurrentStudent.mockResolvedValue(TEST_STUDENT);
  mockGetEmailDeliveryStatus.mockReturnValue({
    configured: true,
    skipped: false,
  });
  mockRpc.mockResolvedValue({
    data: {
      loan_id: TEST_LOAN_ID,
      loan_code: "PJM-ABCD",
      due_date: "2026-12-26",
      borrowed_at: "2026-12-24T08:00:00.000Z",
    },
    error: null,
  });
  mockLoanItemsEq.mockResolvedValue({
    data: [
      {
        item_id: TEST_ITEM_ID_1,
        quantity: 1,
        items: { name: "Kabel HDMI Uji" },
      },
    ],
    error: null,
  });
  mockSendEmail.mockResolvedValue({ messageId: "msg-test-1" });
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("POST /api/loans", () => {
  it("returns 403 NIM_REQUIRED when angkatan 26+ UMS student has not completed NIM", async () => {
    mockGetCurrentStudent.mockResolvedValue({
      ...TEST_STUDENT,
      email: "say22777@student.ums.ac.id",
      profile: {
        ...TEST_STUDENT.profile,
        email: "say22777@student.ums.ac.id",
        nim: "",
      },
    });

    const response = await POST(
      makeLoanRequest({
        items: [{ itemId: TEST_ITEM_ID_1, quantity: 1 }],
        dueDate: "2026-12-26",
      }),
    );
    const json = await response.json();

    expect(response.status).toBe(403);
    expect(json.code).toBe("NIM_REQUIRED");
    expect(mockRpc).not.toHaveBeenCalled();
  });

  it("returns 401 with no-store when student is unauthenticated", async () => {
    mockGetCurrentStudent.mockResolvedValue(null);

    const response = await POST(
      makeLoanRequest({
        items: [{ itemId: TEST_ITEM_ID_1, quantity: 1 }],
        dueDate: "2026-12-25",
      }),
    );
    const json = await response.json();

    expect(response.status).toBe(401);
    expect(response.headers.get("cache-control")).toBe("private, no-store");
    expect(json.error).toBeTruthy();
    expect(mockRpc).not.toHaveBeenCalled();
    expect(mockSendEmail).not.toHaveBeenCalled();
  });

  it("returns 422 for malformed JSON or non-object payload", async () => {
    const badJsonReq = new NextRequest("https://pinjam.test/api/loans", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: "{broken",
    });

    const badJsonRes = await POST(badJsonReq);
    expect(badJsonRes.status).toBe(422);
    expect(badJsonRes.headers.get("cache-control")).toBe("private, no-store");

    const arrayRes = await POST(makeLoanRequest([]));
    expect(arrayRes.status).toBe(422);
    expect(mockRpc).not.toHaveBeenCalled();
  });

  it("returns 422 when Zod payload validation fails", async () => {
    const emptyItemsRes = await POST(
      makeLoanRequest({
        items: [],
        dueDate: "2026-12-25",
      }),
    );
    expect(emptyItemsRes.status).toBe(422);

    const duplicateItemsRes = await POST(
      makeLoanRequest({
        items: [
          { itemId: TEST_ITEM_ID_1, quantity: 1 },
          { itemId: TEST_ITEM_ID_1, quantity: 1 },
        ],
        dueDate: "2026-12-25",
      }),
    );
    expect(duplicateItemsRes.status).toBe(422);

    const overQuotaPayloadRes = await POST(
      makeLoanRequest({
        items: [
          { itemId: TEST_ITEM_ID_1, quantity: 2 },
          { itemId: TEST_ITEM_ID_2, quantity: 2 },
        ],
        dueDate: "2026-12-25",
      }),
    );
    expect(overQuotaPayloadRes.status).toBe(422);

    const shortNameRes = await POST(
      makeLoanRequest({
        items: [{ itemId: TEST_ITEM_ID_1, quantity: 1 }],
        dueDate: "2026-12-25",
        fullName: "A",
      }),
    );
    expect(shortNameRes.status).toBe(422);
    expect(mockRpc).not.toHaveBeenCalled();
  });

  it("returns 422 when dueDate is beyond H+3 WIB or in the past", async () => {
    const tooLateRes = await POST(
      makeLoanRequest({
        items: [{ itemId: TEST_ITEM_ID_1, quantity: 1 }],
        dueDate: "2026-12-28",
      }),
    );
    const tooLateJson = await tooLateRes.json();

    expect(tooLateRes.status).toBe(422);
    expect(tooLateJson.error).toContain("3 hari");
    expect(mockRpc).not.toHaveBeenCalled();

    const pastRes = await POST(
      makeLoanRequest({
        items: [{ itemId: TEST_ITEM_ID_1, quantity: 1 }],
        dueDate: "2026-12-23",
      }),
    );
    expect(pastRes.status).toBe(422);
    expect(mockRpc).not.toHaveBeenCalled();
  });

  it("enforces Asia/Jakarta WIB date boundary past midnight WIB", async () => {
    // 2026-12-24 17:30 UTC === 2026-12-25 00:30 WIB
    vi.setSystemTime(new Date("2026-12-24T17:30:00Z"));

    const yesterdayWibRes = await POST(
      makeLoanRequest({
        items: [{ itemId: TEST_ITEM_ID_1, quantity: 1 }],
        dueDate: "2026-12-24",
      }),
    );
    expect(yesterdayWibRes.status).toBe(422);
    expect(mockRpc).not.toHaveBeenCalled();

    const hPlusThreeWibRes = await POST(
      makeLoanRequest({
        items: [{ itemId: TEST_ITEM_ID_1, quantity: 1 }],
        dueDate: "2026-12-28",
      }),
    );
    expect(hPlusThreeWibRes.status).toBe(201);
    expect(mockRpc).toHaveBeenCalledTimes(1);
  });

  it("normalizes empty optional fullName and notes strings to undefined/null", async () => {
    const response = await POST(
      makeLoanRequest({
        items: [{ itemId: TEST_ITEM_ID_1, quantity: 1 }],
        dueDate: "2026-12-26",
        fullName: "   ",
        notes: "",
      }),
    );

    expect(response.status).toBe(201);
    expect(mockRpc).toHaveBeenCalledWith("create_loan", {
      p_items: [{ item_id: TEST_ITEM_ID_1, quantity: 1 }],
      p_due_date: "2026-12-26",
      p_notes: null,
      p_full_name: null,
    });
  });

  it.each([
    ["OVERDUE_BLOCKED", 409, "melewati batas waktu"],
    ["QUOTA_EXCEEDED", 409, "3 unit"],
    ["INSUFFICIENT_STOCK:Kabel HDMI Uji", 409, "Kabel HDMI Uji"],
    ["ITEM_NOT_FOUND:Kabel HDMI Uji", 409, "Kabel HDMI Uji"],
    ["INVALID_DUE_DATE", 422, "3 hari"],
    ["FULL_NAME_REQUIRED", 422, "Nama lengkap"],
    ["INVALID_ITEMS", 422, "Daftar barang"],
    ["UNAUTHORIZED_DOMAIN", 403, "email aktif"],
    ["UNEXPECTED_DB_ERROR", 500, "kendala"],
  ])("maps RPC error %s to HTTP %i", async (rpcMessage, expectedStatus, snippet) => {
    mockRpc.mockResolvedValue({
      data: null,
      error: { message: rpcMessage },
    });

    const response = await POST(
      makeLoanRequest({
        items: [{ itemId: TEST_ITEM_ID_1, quantity: 1 }],
        dueDate: "2026-12-26",
      }),
    );
    const json = await response.json();

    expect(response.status).toBe(expectedStatus);
    expect(response.headers.get("cache-control")).toBe("private, no-store");
    expect(json.error).toContain(snippet);
    expect(mockSendEmail).not.toHaveBeenCalled();
  });

  it("creates loan with snake_case RPC params, schedules confirmation email in after(), and returns 201 immediately", async () => {
    mockLoanItemsEq.mockResolvedValue({
      data: [
        {
          item_id: TEST_ITEM_ID_1,
          quantity: 1,
          items: { name: "Kabel HDMI Uji" },
        },
        {
          item_id: TEST_ITEM_ID_2,
          quantity: 2,
          items: [{ name: "Stop Kontak Uji" }],
        },
      ],
      error: null,
    });

    const response = await POST(
      makeLoanRequest({
        items: [
          { itemId: TEST_ITEM_ID_1, quantity: 1 },
          { itemId: TEST_ITEM_ID_2, quantity: 2 },
        ],
        dueDate: "2026-12-26",
        notes: "Untuk kegiatan uji",
        fullName: "Nama Baru Uji",
      }),
    );
    const json = await response.json();

    expect(response.status).toBe(201);
    expect(response.headers.get("cache-control")).toBe("private, no-store");
    expect(json).toEqual({
      loanId: TEST_LOAN_ID,
      loanCode: "PJM-ABCD",
      dueDate: "2026-12-26",
      borrowedAt: "2026-12-24T08:00:00.000Z",
    });
    expect(mockRpc).toHaveBeenCalledWith("create_loan", {
      p_items: [
        { item_id: TEST_ITEM_ID_1, quantity: 1 },
        { item_id: TEST_ITEM_ID_2, quantity: 2 },
      ],
      p_due_date: "2026-12-26",
      p_notes: "Untuk kegiatan uji",
      p_full_name: "Nama Baru Uji",
    });
    // Email lookup and send are deferred to after() so the 201 response is non-blocking.
    expect(mockSendEmail).not.toHaveBeenCalled();

    await flushAfterTasks();

    expect(mockFrom).toHaveBeenCalledWith("loan_items");
    expect(mockLoanItemsEq).toHaveBeenCalledWith("loan_id", TEST_LOAN_ID);
    expect(mockSendEmail).toHaveBeenCalledTimes(1);

    const emailCall = mockSendEmail.mock.calls[0]?.[0] as {
      to: Array<{ email: string; name?: string }>;
      subject: string;
      textContent: string;
    };
    expect(emailCall.to).toEqual([
      { email: "l200250268@student.ums.ac.id", name: "Nama Baru Uji" },
    ]);
    expect(emailCall.subject).toContain("PJM-ABCD");
    expect(emailCall.textContent).toContain("Kabel HDMI Uji");
    expect(emailCall.textContent).toContain("Stop Kontak Uji (2 unit)");
    expect(emailCall.textContent).toContain("Untuk kegiatan uji");
    expect(emailCall.textContent).toContain("L200250268");
  });

  it("still returns 201 and logs without PII when background sendEmail fails", async () => {
    const consoleErrorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    mockSendEmail.mockRejectedValue(new EmailSendError("Brevo down", 502));

    const response = await POST(
      makeLoanRequest({
        items: [{ itemId: TEST_ITEM_ID_1, quantity: 1 }],
        dueDate: "2026-12-26",
      }),
    );
    const json = await response.json();

    expect(response.status).toBe(201);
    expect(response.headers.get("cache-control")).toBe("private, no-store");
    expect(json).toEqual({
      loanId: TEST_LOAN_ID,
      loanCode: "PJM-ABCD",
      dueDate: "2026-12-26",
      borrowedAt: "2026-12-24T08:00:00.000Z",
    });

    await flushAfterTasks();

    const logged = consoleErrorSpy.mock.calls.flat().join(" ");
    expect(logged).toContain("EmailSendError:502");
    expect(logged).not.toContain(TEST_STUDENT.email);
    expect(logged).not.toContain(TEST_STUDENT.profile.full_name);
    expect(logged).not.toContain(TEST_STUDENT.profile.nim);
  });

  it("returns 201 with emailWarning: true and emailSkipped: true synchronously when email delivery is skipped", async () => {
    mockGetEmailDeliveryStatus.mockReturnValue({
      configured: false,
      skipped: true,
    });

    const response = await POST(
      makeLoanRequest({
        items: [{ itemId: TEST_ITEM_ID_1, quantity: 1 }],
        dueDate: "2026-12-26",
      }),
    );
    const json = await response.json();

    expect(response.status).toBe(201);
    expect(response.headers.get("cache-control")).toBe("private, no-store");
    expect(json).toEqual({
      loanId: TEST_LOAN_ID,
      loanCode: "PJM-ABCD",
      dueDate: "2026-12-26",
      borrowedAt: "2026-12-24T08:00:00.000Z",
      emailWarning: true,
      emailSkipped: true,
    });
    expect(scheduledAfterTasks).toHaveLength(0);
  });

  it("still returns 201 and logs without PII when fetching loan_items fails in background", async () => {
    const consoleErrorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    mockLoanItemsEq.mockResolvedValue({
      data: null,
      error: { code: "PGRST500", message: "query failed" },
    });

    const response = await POST(
      makeLoanRequest({
        items: [{ itemId: TEST_ITEM_ID_1, quantity: 1 }],
        dueDate: "2026-12-26",
      }),
    );
    const json = await response.json();

    expect(response.status).toBe(201);
    expect(json.loanCode).toBe("PJM-ABCD");

    await flushAfterTasks();

    expect(mockSendEmail).not.toHaveBeenCalled();

    const logged = consoleErrorSpy.mock.calls.flat().join(" ");
    expect(logged).toContain("PGRST500");
    expect(logged).not.toContain(TEST_STUDENT.email);
  });

  it("returns 500 if create_loan returns an incomplete payload", async () => {
    mockRpc.mockResolvedValue({
      data: { loan_id: TEST_LOAN_ID },
      error: null,
    });

    const response = await POST(
      makeLoanRequest({
        items: [{ itemId: TEST_ITEM_ID_1, quantity: 1 }],
        dueDate: "2026-12-26",
      }),
    );
    expect(response.status).toBe(500);
    expect(mockSendEmail).not.toHaveBeenCalled();
  });
});
