import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mockGetServerEnv = vi.fn();
const mockLoansIn = vi.fn();
const mockLoansSelect = vi.fn(() => ({ in: mockLoansIn }));
const mockReminderInsert = vi.fn();
const mockFrom = vi.fn((table: string) => {
  if (table === "loans") {
    return { select: mockLoansSelect };
  }
  if (table === "reminder_logs") {
    return { insert: mockReminderInsert };
  }
  throw new Error(`Unexpected table: ${table}`);
});
const mockCreateServiceRoleClient = vi.fn(() => ({ from: mockFrom }));
const mockSendEmail = vi.fn();

vi.mock("@/lib/config/env", () => ({
  publicEnv: {
    supabaseUrl: "https://example.supabase.co",
    supabasePublishableKey: "test-pub-key",
    appUrl: "https://pinjam.test",
    rackLocation: "Rak Uji Gedung A",
    picContactUrl: null,
    picEmail: null,
  },
  getServerEnv: () => mockGetServerEnv(),
}));

vi.mock("@/lib/supabase/server", () => ({
  createServiceRoleClient: () => mockCreateServiceRoleClient(),
}));

vi.mock("@/lib/email/adapter", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/email/adapter")>();
  return {
    ...actual,
    sendEmail: (...args: unknown[]) => mockSendEmail(...args),
  };
});

import { EmailConfigError, EmailSendError } from "@/lib/email/adapter";
import { GET } from "@/app/api/cron/reminders/route";

const TEST_CRON_SECRET = "cron-secret-uji-panjang-123";

function makeCronRequest(authHeader?: string): NextRequest {
  const headers: Record<string, string> = {};
  if (authHeader !== undefined) {
    headers.authorization = authHeader;
  }
  return new NextRequest("https://pinjam.test/api/cron/reminders", {
    method: "GET",
    headers,
  });
}

function makeLoan(overrides: Record<string, unknown> = {}) {
  return {
    id: "00000000-0000-4000-8000-000000000101",
    loan_code: "PJM-ABCD",
    due_date: "2026-12-26",
    borrowed_at: "2026-12-24T02:00:00Z", // 2026-12-24 09:00 WIB
    profiles: {
      email: "mhs.uji@student.ums.ac.id",
      full_name: "Mahasiswa Uji",
      nim: "mhs.uji",
    },
    loan_items: [
      {
        quantity: 1,
        return_status: "borrowed",
        items: { name: "Kabel HDMI Uji" },
      },
    ],
    reminder_logs: [],
    ...overrides,
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.useFakeTimers();
  // 2026-12-25 08:00 WIB === 2026-12-25 01:00 UTC
  vi.setSystemTime(new Date("2026-12-25T01:00:00Z"));

  mockGetServerEnv.mockReturnValue({
    supabaseServiceRoleKey: "test-service-key",
    brevoApiKey: "test-brevo-key",
    emailFromAddress: "noreply@pinjam.test",
    emailFromName: "pinjam.in",
    picEmail: null,
    cronSecret: TEST_CRON_SECRET,
  });
  mockCreateServiceRoleClient.mockReturnValue({ from: mockFrom });
  mockLoansIn.mockResolvedValue({ data: [], error: null });
  mockReminderInsert.mockResolvedValue({ error: null });
  mockSendEmail.mockResolvedValue({ messageId: "msg-uji-1" });
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("GET /api/cron/reminders", () => {
  it("returns 503 with no-store when CRON_SECRET is unset or empty", async () => {
    mockGetServerEnv.mockReturnValue({ cronSecret: null });

    const unsetRes = await GET(makeCronRequest(`Bearer ${TEST_CRON_SECRET}`));
    expect(unsetRes.status).toBe(503);
    expect(unsetRes.headers.get("cache-control")).toBe("no-store");
    expect(mockCreateServiceRoleClient).not.toHaveBeenCalled();

    mockGetServerEnv.mockReturnValue({ cronSecret: "   " });
    const blankRes = await GET(makeCronRequest("Bearer    "));
    expect(blankRes.status).toBe(503);
    expect(blankRes.headers.get("cache-control")).toBe("no-store");
  });

  it.each([
    undefined,
    "",
    "Basic abc123",
    "Bearer",
    "Bearer ",
    "Bearer wrong-secret",
    `bearer ${TEST_CRON_SECRET}`,
    `Bearer ${TEST_CRON_SECRET.slice(0, -1)}X`,
    `Bearer ${TEST_CRON_SECRET}extra`,
  ])("returns 401 with no-store for invalid authorization header: %s", async (header) => {
    const response = await GET(makeCronRequest(header));
    expect(response.status).toBe(401);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(mockCreateServiceRoleClient).not.toHaveBeenCalled();
  });

  it.each(["PGRST205", "42P01"])(
    "returns 503 when loans table is missing (%s)",
    async (errorCode) => {
      mockLoansIn.mockResolvedValue({
        data: null,
        error: { code: errorCode, message: "missing table" },
      });

      const response = await GET(makeCronRequest(`Bearer ${TEST_CRON_SECRET}`));
      expect(response.status).toBe(503);
      expect(response.headers.get("cache-control")).toBe("no-store");
      expect(mockSendEmail).not.toHaveBeenCalled();
    },
  );

  it("returns 503 when service role client configuration is missing", async () => {
    mockCreateServiceRoleClient.mockImplementation(() => {
      throw new Error("missing service key");
    });

    const response = await GET(makeCronRequest(`Bearer ${TEST_CRON_SECRET}`));
    expect(response.status).toBe(503);
    expect(response.headers.get("cache-control")).toBe("no-store");
  });

  it("returns 500 without PII on unexpected loans query failure", async () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    mockLoansIn.mockResolvedValue({
      data: null,
      error: { code: "XX000", message: "db failure" },
    });

    const response = await GET(makeCronRequest(`Bearer ${TEST_CRON_SECRET}`));
    expect(response.status).toBe(500);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(spy).toHaveBeenCalled();
  });

  it("sends h_minus_1 for >=2-day loan using only unreturned items and logs reminder_logs", async () => {
    mockLoansIn.mockResolvedValue({
      data: [
        makeLoan({
          loan_items: [
            {
              quantity: 1,
              return_status: "returned",
              items: { name: "Barang Sudah Kembali" },
            },
            {
              quantity: 2,
              return_status: "borrowed",
              items: [{ name: "Barang Belum Kembali" }],
            },
          ],
        }),
      ],
      error: null,
    });

    const response = await GET(makeCronRequest(`Bearer ${TEST_CRON_SECRET}`));
    const json = await response.json();

    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(json).toEqual({
      dateWib: "2026-12-25",
      scanned: 1,
      sent: 1,
      skipped: 0,
      failed: 0,
    });
    expect(mockLoansIn).toHaveBeenCalledWith("status", [
      "active",
      "partially_returned",
    ]);
    expect(mockSendEmail).toHaveBeenCalledTimes(1);

    const emailArg = mockSendEmail.mock.calls[0]?.[0] as {
      to: Array<{ email: string; name?: string }>;
      subject: string;
      textContent: string;
      htmlContent: string;
    };
    expect(emailArg.to).toEqual([
      { email: "mhs.uji@student.ums.ac.id", name: "Mahasiswa Uji" },
    ]);
    expect(emailArg.subject).toContain("H-1");
    expect(emailArg.textContent).toContain("Barang Belum Kembali (2 unit)");
    expect(emailArg.textContent).not.toContain("Barang Sudah Kembali");
    expect(emailArg.htmlContent).not.toContain("Barang Sudah Kembali");

    expect(mockReminderInsert).toHaveBeenCalledWith({
      loan_id: "00000000-0000-4000-8000-000000000101",
      reminder_type: "h_minus_1",
      sent_for_date: "2026-12-25",
      provider_message_id: "msg-uji-1",
    });
  });

  it("skips h_minus_1 for 1-day loan due tomorrow WIB", async () => {
    mockLoansIn.mockResolvedValue({
      data: [
        makeLoan({
          borrowed_at: "2026-12-25T00:15:00Z", // 2026-12-25 07:15 WIB
          due_date: "2026-12-26",
        }),
      ],
      error: null,
    });

    const response = await GET(makeCronRequest(`Bearer ${TEST_CRON_SECRET}`));
    const json = await response.json();

    expect(response.status).toBe(200);
    expect(json).toEqual({
      dateWib: "2026-12-25",
      scanned: 1,
      sent: 0,
      skipped: 1,
      failed: 0,
    });
    expect(mockSendEmail).not.toHaveBeenCalled();
    expect(mockReminderInsert).not.toHaveBeenCalled();
  });

  it("dispatches due_today based on Asia/Jakarta WIB date past midnight WIB", async () => {
    // 2026-12-24 17:30 UTC === 2026-12-25 00:30 WIB
    vi.setSystemTime(new Date("2026-12-24T17:30:00Z"));
    mockLoansIn.mockResolvedValue({
      data: [
        makeLoan({
          id: "00000000-0000-4000-8000-000000000102",
          loan_code: "PJM-EFGH",
          borrowed_at: "2026-12-23T02:00:00Z",
          due_date: "2026-12-25",
        }),
      ],
      error: null,
    });

    const response = await GET(makeCronRequest(`Bearer ${TEST_CRON_SECRET}`));
    const json = await response.json();

    expect(response.status).toBe(200);
    expect(json).toEqual({
      dateWib: "2026-12-25",
      scanned: 1,
      sent: 1,
      skipped: 0,
      failed: 0,
    });
    expect(mockSendEmail.mock.calls[0]?.[0]?.subject).toContain("hari ini");
    expect(mockReminderInsert).toHaveBeenCalledWith({
      loan_id: "00000000-0000-4000-8000-000000000102",
      reminder_type: "due_today",
      sent_for_date: "2026-12-25",
      provider_message_id: "msg-uji-1",
    });
  });

  it("dispatches overdue with day count and stops after 7 overdue reminders", async () => {
    const sixOverdueLogs = Array.from({ length: 6 }, (_, idx) => ({
      reminder_type: "overdue",
      sent_for_date: `2026-12-${String(19 + idx).padStart(2, "0")}`,
    }));
    const sevenOverdueLogs = [
      ...sixOverdueLogs,
      { reminder_type: "overdue", sent_for_date: "2026-12-18" },
    ];

    mockLoansIn.mockResolvedValue({
      data: [
        makeLoan({
          id: "00000000-0000-4000-8000-000000000201",
          loan_code: "PJM-OVD6",
          borrowed_at: "2026-12-15T02:00:00Z",
          due_date: "2026-12-18",
          reminder_logs: sixOverdueLogs,
        }),
        makeLoan({
          id: "00000000-0000-4000-8000-000000000202",
          loan_code: "PJM-OVD7",
          borrowed_at: "2026-12-14T02:00:00Z",
          due_date: "2026-12-17",
          reminder_logs: sevenOverdueLogs,
        }),
      ],
      error: null,
    });

    const response = await GET(makeCronRequest(`Bearer ${TEST_CRON_SECRET}`));
    const json = await response.json();

    expect(response.status).toBe(200);
    expect(json).toEqual({
      dateWib: "2026-12-25",
      scanned: 2,
      sent: 1,
      skipped: 1,
      failed: 0,
    });
    expect(mockSendEmail).toHaveBeenCalledTimes(1);
    const emailArg = mockSendEmail.mock.calls[0]?.[0] as {
      subject: string;
      textContent: string;
    };
    expect(emailArg.subject).toContain("PJM-OVD6");
    expect(emailArg.textContent).toContain("7 hari");
    expect(emailArg.textContent).toContain("ke-7 dari maksimal 7");
  });

  it("skips duplicate reminders on same date and prior h_minus_1/due_today on different date", async () => {
    mockLoansIn.mockResolvedValue({
      data: [
        makeLoan({
          id: "00000000-0000-4000-8000-000000000301",
          borrowed_at: "2026-12-24T02:00:00Z",
          due_date: "2026-12-26",
          reminder_logs: [
            { reminder_type: "h_minus_1", sent_for_date: "2026-12-25" },
          ],
        }),
        makeLoan({
          id: "00000000-0000-4000-8000-000000000302",
          borrowed_at: "2026-12-23T02:00:00Z",
          due_date: "2026-12-25",
          reminder_logs: [
            { reminder_type: "due_today", sent_for_date: "2026-12-24" },
          ],
        }),
        makeLoan({
          id: "00000000-0000-4000-8000-000000000303",
          borrowed_at: "2026-12-20T02:00:00Z",
          due_date: "2026-12-23",
          reminder_logs: [
            { reminder_type: "overdue", sent_for_date: "2026-12-25" },
          ],
        }),
      ],
      error: null,
    });

    const response = await GET(makeCronRequest(`Bearer ${TEST_CRON_SECRET}`));
    const json = await response.json();

    expect(response.status).toBe(200);
    expect(json).toEqual({
      dateWib: "2026-12-25",
      scanned: 3,
      sent: 0,
      skipped: 3,
      failed: 0,
    });
    expect(mockSendEmail).not.toHaveBeenCalled();
    expect(mockReminderInsert).not.toHaveBeenCalled();
  });

  it("skips loans with zero unreturned items or missing borrower email", async () => {
    mockLoansIn.mockResolvedValue({
      data: [
        makeLoan({
          id: "00000000-0000-4000-8000-000000000401",
          loan_items: [
            {
              quantity: 1,
              return_status: "returned",
              items: { name: "Sudah Kembali" },
            },
          ],
        }),
        makeLoan({
          id: "00000000-0000-4000-8000-000000000402",
          profiles: { email: "", full_name: "Tanpa Email", nim: "tanpa.email" },
        }),
      ],
      error: null,
    });

    const response = await GET(makeCronRequest(`Bearer ${TEST_CRON_SECRET}`));
    const json = await response.json();

    expect(response.status).toBe(200);
    expect(json).toEqual({
      dateWib: "2026-12-25",
      scanned: 2,
      sent: 0,
      skipped: 2,
      failed: 0,
    });
    expect(mockSendEmail).not.toHaveBeenCalled();
  });

  it("sends reminders to Gmail borrowers whose optional NIM is empty", async () => {
    mockLoansIn.mockResolvedValue({
      data: [
        makeLoan({
          id: "00000000-0000-4000-8000-000000000409",
          profiles: {
            email: "peminjam@gmail.com",
            full_name: "Peminjam Umum",
            nim: "",
          },
        }),
      ],
      error: null,
    });

    const response = await GET(makeCronRequest(`Bearer ${TEST_CRON_SECRET}`));
    const json = await response.json();

    expect(response.status).toBe(200);
    expect(json).toEqual({
      dateWib: "2026-12-25",
      scanned: 1,
      sent: 1,
      skipped: 0,
      failed: 0,
    });
    expect(mockSendEmail).toHaveBeenCalledTimes(1);
    expect(mockSendEmail.mock.calls[0]?.[0]?.to).toEqual([
      { email: "peminjam@gmail.com", name: "Peminjam Umum" },
    ]);
  });

  it("does not insert reminder_logs when sendEmail returns skipped: true", async () => {
    mockSendEmail.mockResolvedValue({
      messageId: "dev-skipped",
      skipped: true,
    });
    mockLoansIn.mockResolvedValue({
      data: [makeLoan()],
      error: null,
    });

    const response = await GET(makeCronRequest(`Bearer ${TEST_CRON_SECRET}`));
    const json = await response.json();

    expect(response.status).toBe(200);
    expect(json).toEqual({
      dateWib: "2026-12-25",
      scanned: 1,
      sent: 0,
      skipped: 1,
      failed: 0,
    });
    expect(mockSendEmail).toHaveBeenCalledTimes(1);
    expect(mockReminderInsert).not.toHaveBeenCalled();
  });

  it("treats unique violation 23505 on reminder_logs insert as race-safe skipped", async () => {
    mockReminderInsert.mockResolvedValue({
      error: { code: "23505", message: "duplicate key" },
    });
    mockLoansIn.mockResolvedValue({
      data: [makeLoan()],
      error: null,
    });

    const response = await GET(makeCronRequest(`Bearer ${TEST_CRON_SECRET}`));
    const json = await response.json();

    expect(response.status).toBe(200);
    expect(json).toEqual({
      dateWib: "2026-12-25",
      scanned: 1,
      sent: 0,
      skipped: 1,
      failed: 0,
    });
  });

  it("continues batch and logs without PII when one sendEmail call throws", async () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    const failingLoan = makeLoan({
      id: "00000000-0000-4000-8000-000000000501",
      loan_code: "PJM-FAIL",
      profiles: {
        email: "rahasia.gagal@student.ums.ac.id",
        full_name: "Nama Rahasia Gagal",
        nim: "rahasia.gagal",
      },
    });
    const okLoan = makeLoan({
      id: "00000000-0000-4000-8000-000000000502",
      loan_code: "PJM-OKAY",
    });

    mockLoansIn.mockResolvedValue({
      data: [failingLoan, okLoan],
      error: null,
    });
    mockSendEmail
      .mockRejectedValueOnce(new EmailSendError("Brevo down", 502))
      .mockResolvedValueOnce({ messageId: "msg-ok-2" });

    const response = await GET(makeCronRequest(`Bearer ${TEST_CRON_SECRET}`));
    const json = await response.json();

    expect(response.status).toBe(200);
    expect(json).toEqual({
      dateWib: "2026-12-25",
      scanned: 2,
      sent: 1,
      skipped: 0,
      failed: 1,
    });
    expect(mockReminderInsert).toHaveBeenCalledTimes(1);
    expect(mockReminderInsert).toHaveBeenCalledWith({
      loan_id: "00000000-0000-4000-8000-000000000502",
      reminder_type: "h_minus_1",
      sent_for_date: "2026-12-25",
      provider_message_id: "msg-ok-2",
    });

    const logged = spy.mock.calls.flat().join(" ");
    expect(logged).toContain("00000000-0000-4000-8000-000000000501");
    expect(logged).toContain("EmailSendError:502");
    expect(logged).not.toContain("rahasia.gagal@student.ums.ac.id");
    expect(logged).not.toContain("Nama Rahasia Gagal");
    expect(logged).not.toContain("rahasia.gagal");
  });

  it("returns 503 and stops processing further loans on EmailConfigError", async () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    const firstLoan = makeLoan({
      id: "00000000-0000-4000-8000-000000000601",
      loan_code: "PJM-CFG1",
      profiles: {
        email: "rahasia.cfg@student.ums.ac.id",
        full_name: "Nama Rahasia Config",
        nim: "rahasia.cfg",
      },
    });
    const secondLoan = makeLoan({
      id: "00000000-0000-4000-8000-000000000602",
      loan_code: "PJM-CFG2",
    });

    mockLoansIn.mockResolvedValue({
      data: [firstLoan, secondLoan],
      error: null,
    });
    mockSendEmail.mockRejectedValueOnce(
      new EmailConfigError("BREVO_API_KEY wajib diatur di lingkungan produksi."),
    );

    const response = await GET(makeCronRequest(`Bearer ${TEST_CRON_SECRET}`));
    const json = await response.json();

    expect(response.status).toBe(503);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(json.error).toBeTruthy();
    expect(mockSendEmail).toHaveBeenCalledTimes(1);
    expect(mockReminderInsert).not.toHaveBeenCalled();

    const logged = spy.mock.calls.flat().join(" ");
    expect(logged).toContain("[cron/reminders] Email configuration error");
    expect(logged).not.toContain("rahasia.cfg@student.ums.ac.id");
    expect(logged).not.toContain("Nama Rahasia Config");
    expect(logged).not.toContain("PJM-CFG1");
  });
});
