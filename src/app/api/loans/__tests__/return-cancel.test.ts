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
const mockLoanMaybeSingle = vi.fn();
const mockLoanEq = vi.fn(() => ({ maybeSingle: mockLoanMaybeSingle }));
const mockLoanSelect = vi.fn(() => ({ eq: mockLoanEq }));
const mockFrom = vi.fn(() => ({ select: mockLoanSelect }));
const mockCreateServerSupabaseClient = vi.fn(async () => ({
  rpc: mockRpc,
  from: mockFrom,
}));
const mockSendEmail = vi.fn();
const mockGetEmailDeliveryStatus = vi.fn();
const mockGetServerEnv = vi.fn();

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

vi.mock("@/lib/config/env", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/config/env")>();
  return {
    ...actual,
    getServerEnv: () => mockGetServerEnv(),
  };
});

import { EmailSendError } from "@/lib/email/adapter";
import { POST as cancelPost } from "@/app/api/loans/[id]/cancel/route";
import { POST as returnPost } from "@/app/api/loans/[id]/return/route";

const TEST_LOAN_ID = "00000000-0000-4000-8000-000000000099";
const TEST_LOAN_ITEM_ID_1 = "00000000-0000-4000-8000-000000000101";
const TEST_ITEM_ID_1 = "00000000-0000-4000-8000-000000000201";
const TEST_PIC_EMAIL = "pic.uji@ums.ac.id";
const TEST_SUPABASE_URL = "https://example.supabase.co";
const TEST_PROOF_URL = `${TEST_SUPABASE_URL}/storage/v1/object/public/item-photos/00000000-0000-4000-8000-0000000000aa/returns/bukti.jpg`;
const originalSupabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;

const TEST_STUDENT = {
  userId: "00000000-0000-4000-8000-0000000000aa",
  email: "mahasiswa.uji@student.ums.ac.id",
  profile: {
    id: "00000000-0000-4000-8000-0000000000aa",
    email: "mahasiswa.uji@student.ums.ac.id",
    nim: "mahasiswa.uji",
    full_name: "Mahasiswa Uji",
    role: "student" as const,
    created_at: "2026-12-20T00:00:00Z",
  },
};

function makeContext(id: string) {
  return { params: Promise.resolve({ id }) };
}

function makeCancelRequest(id: string): NextRequest {
  return new NextRequest(`https://pinjam.test/api/loans/${id}/cancel`, {
    method: "POST",
  });
}

function makeReturnRequest(id: string, body: unknown): NextRequest {
  return new NextRequest(`https://pinjam.test/api/loans/${id}/return`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

beforeEach(() => {
  vi.clearAllMocks();
  scheduledAfterTasks.length = 0;
  process.env.NEXT_PUBLIC_SUPABASE_URL = TEST_SUPABASE_URL;
  mockGetCurrentStudent.mockResolvedValue(TEST_STUDENT);
  mockGetEmailDeliveryStatus.mockReturnValue({
    configured: true,
    skipped: false,
  });
  mockGetServerEnv.mockReturnValue({
    supabaseServiceRoleKey: null,
    brevoApiKey: "test-key",
    emailFromAddress: "noreply@pinjam.test",
    emailFromName: "pinjam.in",
    picEmail: TEST_PIC_EMAIL,
    cronSecret: null,
  });
  mockLoanMaybeSingle.mockResolvedValue({
    data: { loan_code: "PJM-TEST" },
    error: null,
  });
  mockSendEmail.mockResolvedValue({ messageId: "msg-test-1" });
});

afterEach(() => {
  if (originalSupabaseUrl === undefined) {
    delete process.env.NEXT_PUBLIC_SUPABASE_URL;
  } else {
    process.env.NEXT_PUBLIC_SUPABASE_URL = originalSupabaseUrl;
  }
  vi.restoreAllMocks();
});

describe("POST /api/loans/[id]/cancel", () => {
  it("returns 401 with no-store when unauthenticated", async () => {
    mockGetCurrentStudent.mockResolvedValue(null);

    const response = await cancelPost(
      makeCancelRequest(TEST_LOAN_ID),
      makeContext(TEST_LOAN_ID),
    );

    expect(response.status).toBe(401);
    expect(response.headers.get("cache-control")).toBe("private, no-store");
    expect(mockRpc).not.toHaveBeenCalled();
  });

  it("returns 422 for malformed UUID path parameter", async () => {
    const response = await cancelPost(
      makeCancelRequest("bukan-uuid"),
      makeContext("bukan-uuid"),
    );

    expect(response.status).toBe(422);
    expect(response.headers.get("cache-control")).toBe("private, no-store");
    expect(mockRpc).not.toHaveBeenCalled();
  });

  it.each([
    ["LOAN_NOT_FOUND", 404, "tidak ditemukan"],
    ["CANCEL_WINDOW_EXPIRED", 409, "15 menit"],
    ["LOAN_ALREADY_RETURNED", 409, "dikembalikan"],
    ["LOAN_ALREADY_CANCELLED", 409, "dibatalkan"],
    ["UNAUTHORIZED_DOMAIN", 403, "email aktif"],
    ["UNEXPECTED_FAILURE", 500, "kendala"],
  ])("maps RPC error %s to HTTP %i", async (rpcMessage, expectedStatus, snippet) => {
    mockRpc.mockResolvedValue({
      data: null,
      error: { message: rpcMessage },
    });

    const response = await cancelPost(
      makeCancelRequest(TEST_LOAN_ID),
      makeContext(TEST_LOAN_ID),
    );
    const json = await response.json();

    expect(response.status).toBe(expectedStatus);
    expect(response.headers.get("cache-control")).toBe("private, no-store");
    expect(json.error).toContain(snippet);
  });

  it("returns 200 on successful cancellation", async () => {
    mockRpc.mockResolvedValue({
      data: {
        loan_id: TEST_LOAN_ID,
        loan_code: "PJM-TEST",
        status: "cancelled",
        cancelled_at: "2026-12-24T08:10:00.000Z",
      },
      error: null,
    });

    const response = await cancelPost(
      makeCancelRequest(TEST_LOAN_ID),
      makeContext(TEST_LOAN_ID),
    );
    const json = await response.json();

    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("private, no-store");
    expect(mockRpc).toHaveBeenCalledWith("cancel_loan", {
      p_loan_id: TEST_LOAN_ID,
    });
    expect(json).toEqual({
      loanId: TEST_LOAN_ID,
      loanCode: "PJM-TEST",
      status: "cancelled",
      cancelledAt: "2026-12-24T08:10:00.000Z",
    });
  });
});

describe("POST /api/loans/[id]/return", () => {
  it("returns 401 with no-store when unauthenticated", async () => {
    mockGetCurrentStudent.mockResolvedValue(null);

    const response = await returnPost(
      makeReturnRequest(TEST_LOAN_ID, {
        returns: [{ loanItemId: TEST_LOAN_ITEM_ID_1, condition: "good" }],
      }),
      makeContext(TEST_LOAN_ID),
    );

    expect(response.status).toBe(401);
    expect(response.headers.get("cache-control")).toBe("private, no-store");
    expect(mockRpc).not.toHaveBeenCalled();
    expect(mockSendEmail).not.toHaveBeenCalled();
  });

  it("returns 422 for malformed UUID path parameter", async () => {
    const response = await returnPost(
      makeReturnRequest("not-a-uuid", {
        returns: [{ loanItemId: TEST_LOAN_ITEM_ID_1, condition: "good" }],
      }),
      makeContext("not-a-uuid"),
    );

    expect(response.status).toBe(422);
    expect(response.headers.get("cache-control")).toBe("private, no-store");
    expect(mockRpc).not.toHaveBeenCalled();
  });

  it("returns 422 when condition is damaged and notes are blank", async () => {
    const response = await returnPost(
      makeReturnRequest(TEST_LOAN_ID, {
        returns: [
          {
            loanItemId: TEST_LOAN_ITEM_ID_1,
            condition: "damaged",
            notes: "   ",
            photoUrl: "",
          },
        ],
      }),
      makeContext(TEST_LOAN_ID),
    );
    const json = await response.json();

    expect(response.status).toBe(422);
    expect(response.headers.get("cache-control")).toBe("private, no-store");
    expect(json.error).toContain("Catatan kendala");
    expect(mockRpc).not.toHaveBeenCalled();
    expect(mockSendEmail).not.toHaveBeenCalled();
  });

  it("returns 422 when photoUrl uses a non-http scheme", async () => {
    const response = await returnPost(
      makeReturnRequest(TEST_LOAN_ID, {
        returns: [
          {
            loanItemId: TEST_LOAN_ITEM_ID_1,
            condition: "good",
            photoUrl: "javascript:alert(1)",
          },
        ],
      }),
      makeContext(TEST_LOAN_ID),
    );

    expect(response.status).toBe(422);
    expect(mockRpc).not.toHaveBeenCalled();
  });

  it("returns 422 when photoUrl points outside the authenticated user storage folder", async () => {
    const externalRes = await returnPost(
      makeReturnRequest(TEST_LOAN_ID, {
        returns: [
          {
            loanItemId: TEST_LOAN_ITEM_ID_1,
            condition: "good",
            photoUrl: "https://evil.example/pixel.png",
          },
        ],
      }),
      makeContext(TEST_LOAN_ID),
    );
    expect(externalRes.status).toBe(422);
    expect((await externalRes.json()).error).toBe(
      "URL foto harus berasal dari penyimpanan resmi aplikasi.",
    );

    const otherUserRes = await returnPost(
      makeReturnRequest(TEST_LOAN_ID, {
        returns: [
          {
            loanItemId: TEST_LOAN_ITEM_ID_1,
            condition: "good",
            photoUrl: `${TEST_SUPABASE_URL}/storage/v1/object/public/item-photos/00000000-0000-4000-8000-0000000000bb/returns/bukti.jpg`,
          },
        ],
      }),
      makeContext(TEST_LOAN_ID),
    );
    expect(otherUserRes.status).toBe(422);
    expect((await otherUserRes.json()).error).toBe(
      "URL foto harus berasal dari penyimpanan resmi aplikasi.",
    );
    expect(mockRpc).not.toHaveBeenCalled();
    expect(mockSendEmail).not.toHaveBeenCalled();
  });

  it("normalizes empty optional notes and photoUrl and sends ONLY borrower receipt for good condition", async () => {
    mockRpc.mockResolvedValue({
      data: {
        loan_status: "completed",
        has_damaged: false,
        returned_items: [
          {
            loan_item_id: TEST_LOAN_ITEM_ID_1,
            item_id: TEST_ITEM_ID_1,
            item_name: "Kabel HDMI Uji",
            quantity: 1,
            condition: "good",
            notes: null,
            photo_url: null,
            returned_at: "2026-12-24T09:00:00.000Z",
          },
        ],
      },
      error: null,
    });

    const response = await returnPost(
      makeReturnRequest(TEST_LOAN_ID, {
        returns: [
          {
            loanItemId: TEST_LOAN_ITEM_ID_1,
            condition: "good",
            notes: "",
            photoUrl: "",
          },
        ],
      }),
      makeContext(TEST_LOAN_ID),
    );
    const json = await response.json();

    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("private, no-store");
    expect(mockRpc).toHaveBeenCalledWith("return_loan_items", {
      p_loan_id: TEST_LOAN_ID,
      p_returns: [
        {
          loan_item_id: TEST_LOAN_ITEM_ID_1,
          condition: "good",
          notes: null,
          photo_url: null,
        },
      ],
    });
    expect(mockSendEmail).not.toHaveBeenCalled();

    await flushAfterTasks();

    expect(mockSendEmail).toHaveBeenCalledTimes(1);
    const receiptCall = mockSendEmail.mock.calls[0]?.[0] as {
      to: Array<{ email: string }>;
      subject: string;
    };
    expect(receiptCall.to[0]?.email).toBe(TEST_STUDENT.email);
    expect(receiptCall.subject).toContain("Tanda terima pengembalian PJM-TEST");
    expect(json).toEqual({
      loanId: TEST_LOAN_ID,
      loanCode: null,
      loanStatus: "completed",
      hasDamaged: false,
      returnedItems: [
        {
          loan_item_id: TEST_LOAN_ITEM_ID_1,
          item_id: TEST_ITEM_ID_1,
          item_name: "Kabel HDMI Uji",
          quantity: 1,
          condition: "good",
          notes: null,
          photo_url: null,
          returned_at: "2026-12-24T09:00:00.000Z",
        },
      ],
    });
  });

  it("sends BOTH borrower receipt and PIC alert email in parallel in after() containing notes and proof photo URL when damaged", async () => {
    mockRpc.mockResolvedValue({
      data: {
        loan_status: "partially_returned",
        has_damaged: true,
        returned_items: [
          {
            loan_item_id: TEST_LOAN_ITEM_ID_1,
            item_id: TEST_ITEM_ID_1,
            item_name: "Kabel HDMI Uji",
            quantity: 1,
            condition: "damaged",
            notes: "Ujung konektor bengkok saat diuji",
            photo_url: TEST_PROOF_URL,
            returned_at: "2026-12-24T09:00:00.000Z",
          },
        ],
      },
      error: null,
    });

    const response = await returnPost(
      makeReturnRequest(TEST_LOAN_ID, {
        returns: [
          {
            loanItemId: TEST_LOAN_ITEM_ID_1,
            condition: "damaged",
            notes: "Ujung konektor bengkok saat diuji",
            photoUrl: TEST_PROOF_URL,
          },
        ],
      }),
      makeContext(TEST_LOAN_ID),
    );
    const json = await response.json();

    expect(response.status).toBe(200);
    expect(json.hasDamaged).toBe(true);
    expect(json.loanStatus).toBe("partially_returned");
    expect(json.emailWarning).toBeUndefined();
    expect(json.picAlertWarning).toBeUndefined();
    expect(mockSendEmail).not.toHaveBeenCalled();

    await flushAfterTasks();

    expect(mockSendEmail).toHaveBeenCalledTimes(2);

    const borrowerCall = mockSendEmail.mock.calls[0]?.[0] as {
      to: Array<{ email: string }>;
      subject: string;
    };
    const picCall = mockSendEmail.mock.calls[1]?.[0] as {
      to: Array<{ email: string }>;
      subject: string;
      textContent: string;
      htmlContent: string;
    };

    expect(borrowerCall.to[0]?.email).toBe(TEST_STUDENT.email);
    expect(picCall.to[0]?.email).toBe(TEST_PIC_EMAIL);
    expect(picCall.subject).toContain("PJM-TEST");
    expect(picCall.textContent).toContain("Ujung konektor bengkok saat diuji");
    expect(picCall.textContent).toContain(TEST_PROOF_URL);
    expect(picCall.htmlContent).toContain(TEST_PROOF_URL);
  });

  it("reports honest picAlertWarning when damaged item is returned and PIC_EMAIL is unset", async () => {
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});
    mockGetServerEnv.mockReturnValue({
      supabaseServiceRoleKey: null,
      brevoApiKey: "test-key",
      emailFromAddress: "noreply@pinjam.test",
      emailFromName: "pinjam.in",
      picEmail: null,
      cronSecret: null,
    });
    mockRpc.mockResolvedValue({
      data: {
        loan_status: "completed",
        has_damaged: true,
        returned_items: [
          {
            loan_item_id: TEST_LOAN_ITEM_ID_1,
            item_id: TEST_ITEM_ID_1,
            item_name: "Kabel HDMI Uji",
            quantity: 1,
            condition: "damaged",
            notes: "Kabel putus",
            photo_url: null,
            returned_at: "2026-12-24T09:00:00.000Z",
          },
        ],
      },
      error: null,
    });

    const response = await returnPost(
      makeReturnRequest(TEST_LOAN_ID, {
        returns: [
          {
            loanItemId: TEST_LOAN_ITEM_ID_1,
            condition: "damaged",
            notes: "Kabel putus",
          },
        ],
      }),
      makeContext(TEST_LOAN_ID),
    );
    const json = await response.json();

    expect(response.status).toBe(200);
    expect(json.picAlertWarning).toBe(true);
    expect(json.emailWarning).toBeUndefined();

    await flushAfterTasks();

    expect(mockSendEmail).toHaveBeenCalledTimes(1);
    const logged = warnSpy.mock.calls.flat().join(" ");
    expect(logged).not.toContain(TEST_STUDENT.email);
  });

  it("reports honest emailWarning and emailSkipped synchronously when email delivery is skipped", async () => {
    mockGetEmailDeliveryStatus.mockReturnValue({
      configured: false,
      skipped: true,
    });
    mockRpc.mockResolvedValue({
      data: {
        loan_status: "completed",
        has_damaged: true,
        returned_items: [
          {
            loan_item_id: TEST_LOAN_ITEM_ID_1,
            item_id: TEST_ITEM_ID_1,
            item_name: "Kabel HDMI Uji",
            quantity: 1,
            condition: "damaged",
            notes: "Retak kecil",
            photo_url: null,
            returned_at: "2026-12-24T09:00:00.000Z",
          },
        ],
      },
      error: null,
    });

    const response = await returnPost(
      makeReturnRequest(TEST_LOAN_ID, {
        returns: [
          {
            loanItemId: TEST_LOAN_ITEM_ID_1,
            condition: "damaged",
            notes: "Retak kecil",
          },
        ],
      }),
      makeContext(TEST_LOAN_ID),
    );
    const json = await response.json();

    expect(response.status).toBe(200);
    expect(json.emailWarning).toBe(true);
    expect(json.emailSkipped).toBe(true);
    expect(json.picAlertWarning).toBe(true);
    expect(json.picAlertSkipped).toBe(true);
    expect(scheduledAfterTasks).toHaveLength(0);
  });

  it("returns 200 immediately and logs without PII when background sendEmail throws", async () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    mockSendEmail
      .mockRejectedValueOnce(new EmailSendError("Brevo down", 502))
      .mockRejectedValueOnce(new EmailSendError("Brevo down", 502));
    mockRpc.mockResolvedValue({
      data: {
        loan_status: "completed",
        has_damaged: true,
        returned_items: [
          {
            loan_item_id: TEST_LOAN_ITEM_ID_1,
            item_id: TEST_ITEM_ID_1,
            item_name: "Kabel HDMI Uji",
            quantity: 1,
            condition: "damaged",
            notes: "Kabel terkelupas",
            photo_url: null,
            returned_at: "2026-12-24T09:00:00.000Z",
          },
        ],
      },
      error: null,
    });

    const response = await returnPost(
      makeReturnRequest(TEST_LOAN_ID, {
        returns: [
          {
            loanItemId: TEST_LOAN_ITEM_ID_1,
            condition: "damaged",
            notes: "Kabel terkelupas",
          },
        ],
      }),
      makeContext(TEST_LOAN_ID),
    );
    const json = await response.json();

    expect(response.status).toBe(200);
    expect(json.hasDamaged).toBe(true);

    await flushAfterTasks();

    const logged = errorSpy.mock.calls.flat().join(" ");
    expect(logged).toContain("EmailSendError:502");
    expect(logged).not.toContain(TEST_STUDENT.email);
    expect(logged).not.toContain(TEST_PIC_EMAIL);
  });

  it.each([
    ["LOAN_NOT_FOUND", 404],
    ["LOAN_ITEM_NOT_FOUND", 404],
    ["LOAN_ALREADY_RETURNED", 409],
    ["LOAN_ALREADY_CANCELLED", 409],
    ["INVALID_RETURN_NOTES", 422],
    ["INVALID_RETURN_ITEMS", 422],
    ["UNAUTHORIZED_DOMAIN", 403],
  ])("maps return_loan_items RPC error %s to HTTP %i", async (rpcMessage, expectedStatus) => {
    mockRpc.mockResolvedValue({
      data: null,
      error: { message: rpcMessage },
    });

    const response = await returnPost(
      makeReturnRequest(TEST_LOAN_ID, {
        returns: [{ loanItemId: TEST_LOAN_ITEM_ID_1, condition: "good" }],
      }),
      makeContext(TEST_LOAN_ID),
    );

    expect(response.status).toBe(expectedStatus);
    expect(response.headers.get("cache-control")).toBe("private, no-store");
    expect(mockSendEmail).not.toHaveBeenCalled();
  });
});
