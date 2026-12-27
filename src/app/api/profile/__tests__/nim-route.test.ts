import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mockGetCurrentStudent = vi.fn();
const mockSingle = vi.fn();
const mockSelect = vi.fn(() => ({ single: mockSingle }));
const mockEq = vi.fn(() => ({ select: mockSelect }));
const mockUpdate = vi.fn(() => ({ eq: mockEq }));
const mockFrom = vi.fn(() => ({ update: mockUpdate }));
const mockCreateServerSupabaseClient = vi.fn(async () => ({
  from: mockFrom,
}));

vi.mock("@/lib/auth/session", () => ({
  getCurrentStudent: () => mockGetCurrentStudent(),
}));

vi.mock("@/lib/supabase/server", () => ({
  createServerSupabaseClient: () => mockCreateServerSupabaseClient(),
}));

import { POST } from "@/app/api/profile/nim/route";

const TEST_ANGKATAN_26_STUDENT = {
  userId: "00000000-0000-4000-8000-000000000026",
  email: "say22777@student.ums.ac.id",
  profile: {
    id: "00000000-0000-4000-8000-000000000026",
    email: "say22777@student.ums.ac.id",
    nim: "",
    full_name: "",
    role: "student" as const,
    created_at: "2026-12-26T00:00:00Z",
  },
};

function makePostRequest(body: unknown): NextRequest {
  return new NextRequest("https://pinjam.test/api/profile/nim", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

beforeEach(() => {
  vi.clearAllMocks();
  mockGetCurrentStudent.mockResolvedValue(TEST_ANGKATAN_26_STUDENT);
  mockSingle.mockResolvedValue({
    data: { nim: "l200260001" },
    error: null,
  });
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("POST /api/profile/nim", () => {
  it("returns 401 with no-store when unauthenticated", async () => {
    mockGetCurrentStudent.mockResolvedValue(null);

    const response = await POST(makePostRequest({ nim: "L200260001" }));
    const json = await response.json();

    expect(response.status).toBe(401);
    expect(response.headers.get("cache-control")).toBe("private, no-store");
    expect(json.code).toBe("UNAUTHENTICATED");
    expect(mockFrom).not.toHaveBeenCalled();
  });

  it("returns 403 when authenticated user does not have a @student.ums.ac.id email", async () => {
    mockGetCurrentStudent.mockResolvedValue({
      ...TEST_ANGKATAN_26_STUDENT,
      email: "pengguna@gmail.com",
      profile: {
        ...TEST_ANGKATAN_26_STUDENT.profile,
        email: "pengguna@gmail.com",
      },
    });

    const response = await POST(makePostRequest({ nim: "L200260001" }));
    const json = await response.json();

    expect(response.status).toBe(403);
    expect(json.code).toBe("NOT_UMS_STUDENT");
    expect(mockFrom).not.toHaveBeenCalled();
  });

  it("returns 409 when UMS student already has a valid NIM recorded", async () => {
    mockGetCurrentStudent.mockResolvedValue({
      ...TEST_ANGKATAN_26_STUDENT,
      email: "l200250268@student.ums.ac.id",
      profile: {
        ...TEST_ANGKATAN_26_STUDENT.profile,
        email: "l200250268@student.ums.ac.id",
        nim: "l200250268",
      },
    });

    const response = await POST(makePostRequest({ nim: "L200260001" }));
    const json = await response.json();

    expect(response.status).toBe(409);
    expect(json.code).toBe("NIM_ALREADY_SET");
    expect(mockFrom).not.toHaveBeenCalled();
  });

  it.each([
    ["missing nim", {}],
    ["blank nim", { nim: "   " }],
    ["non-NIM prefix", { nim: "say22777" }],
    ["missing leading letter", { nim: "1200260001" }],
    ["too short", { nim: "L20026" }],
  ])("returns 422 for %s", async (_label, payload) => {
    const response = await POST(makePostRequest(payload));
    const json = await response.json();

    expect(response.status).toBe(422);
    expect(json.error).toBeTruthy();
    expect(mockFrom).not.toHaveBeenCalled();
  });

  it("returns 422 for malformed JSON payload", async () => {
    const badReq = new NextRequest("https://pinjam.test/api/profile/nim", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: "{bad",
    });

    const response = await POST(badReq);
    expect(response.status).toBe(422);
    expect(mockFrom).not.toHaveBeenCalled();
  });

  it("saves normalized lowercase NIM and returns uppercase NIM for angkatan 26+ student", async () => {
    const response = await POST(makePostRequest({ nim: "  L200260001 " }));
    const json = await response.json();

    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("private, no-store");
    expect(json).toEqual({ nim: "L200260001" });
    expect(mockFrom).toHaveBeenCalledWith("profiles");
    expect(mockUpdate).toHaveBeenCalledWith({ nim: "l200260001" });
    expect(mockEq).toHaveBeenCalledWith("id", TEST_ANGKATAN_26_STUDENT.userId);
    expect(mockSelect).toHaveBeenCalledWith("nim");
  });

  it("allows replacing legacy non-NIM prefix stored before cleanup migration", async () => {
    mockGetCurrentStudent.mockResolvedValue({
      ...TEST_ANGKATAN_26_STUDENT,
      profile: {
        ...TEST_ANGKATAN_26_STUDENT.profile,
        nim: "say22777",
      },
    });

    const response = await POST(makePostRequest({ nim: "L200260001" }));
    const json = await response.json();

    expect(response.status).toBe(200);
    expect(json).toEqual({ nim: "L200260001" });
  });

  it("maps 42501 trigger rejection to 409, 23505 duplicate NIM to 409, permission 42501 to 503, and unexpected DB errors to 500 without PII", async () => {
    const consoleErrorSpy = vi
      .spyOn(console, "error")
      .mockImplementation(() => {});
    mockSingle.mockResolvedValueOnce({
      data: null,
      error: { code: "42501", message: "IMMUTABLE_PROFILE_FIELD" },
    });

    const immutableRes = await POST(makePostRequest({ nim: "L200260001" }));
    const immutableJson = await immutableRes.json();
    expect(immutableRes.status).toBe(409);
    expect(immutableJson.code).toBe("NIM_ALREADY_SET");

    mockSingle.mockResolvedValueOnce({
      data: null,
      error: { code: "23505", message: "duplicate key value violates unique constraint" },
    });

    const duplicateRes = await POST(makePostRequest({ nim: "L200260001" }));
    const duplicateJson = await duplicateRes.json();
    expect(duplicateRes.status).toBe(409);
    expect(duplicateJson.code).toBe("NIM_ALREADY_TAKEN");

    mockSingle.mockResolvedValueOnce({
      data: null,
      error: { code: "42501", message: "permission denied for table profiles" },
    });

    const permRes = await POST(makePostRequest({ nim: "L200260001" }));
    expect(permRes.status).toBe(503);

    mockSingle.mockResolvedValueOnce({
      data: null,
      error: { code: "23514", message: "check failed for say22777" },
    });

    const dbErrRes = await POST(makePostRequest({ nim: "L200260001" }));
    expect(dbErrRes.status).toBe(500);

    const logged = consoleErrorSpy.mock.calls.flat().join(" ");
    expect(logged).toContain("23514");
    expect(logged).not.toContain("say22777");
  });
});
