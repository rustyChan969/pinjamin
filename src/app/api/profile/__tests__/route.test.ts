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

import { PATCH } from "@/app/api/profile/route";

const TEST_STUDENT = {
  userId: "00000000-0000-4000-8000-0000000000bb",
  email: "mahasiswa.uji@student.ums.ac.id",
  profile: {
    id: "00000000-0000-4000-8000-0000000000bb",
    email: "mahasiswa.uji@student.ums.ac.id",
    nim: "mahasiswa.uji",
    full_name: "Nama Awal Uji",
    role: "student" as const,
    created_at: "2026-12-20T00:00:00Z",
  },
};

function makePatchRequest(body: unknown): NextRequest {
  return new NextRequest("https://pinjam.test/api/profile", {
    method: "PATCH",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

beforeEach(() => {
  vi.clearAllMocks();
  mockGetCurrentStudent.mockResolvedValue(TEST_STUDENT);
  mockSingle.mockResolvedValue({
    data: { full_name: "Nama Baru Uji" },
    error: null,
  });
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("PATCH /api/profile", () => {
  it("returns 401 with no-store when student is unauthenticated", async () => {
    mockGetCurrentStudent.mockResolvedValue(null);

    const response = await PATCH(makePatchRequest({ fullName: "Nama Uji" }));
    const json = await response.json();

    expect(response.status).toBe(401);
    expect(response.headers.get("cache-control")).toBe("private, no-store");
    expect(json.error).toBeTruthy();
    expect(mockFrom).not.toHaveBeenCalled();
  });

  it("returns 422 for malformed JSON, array, or null payload", async () => {
    const badJsonReq = new NextRequest("https://pinjam.test/api/profile", {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: "{not-json",
    });

    const badJsonRes = await PATCH(badJsonReq);
    expect(badJsonRes.status).toBe(422);
    expect(badJsonRes.headers.get("cache-control")).toBe("private, no-store");

    const arrayRes = await PATCH(makePatchRequest(["Nama Uji"]));
    expect(arrayRes.status).toBe(422);

    const nullRes = await PATCH(makePatchRequest(null));
    expect(nullRes.status).toBe(422);

    expect(mockFrom).not.toHaveBeenCalled();
  });

  it.each([
    ["missing fullName", {}],
    ["non-string fullName", { fullName: 12345 }],
    ["blank fullName", { fullName: "   " }],
    ["too short (1 char after trim)", { fullName: " A " }],
    ["too long (121 chars)", { fullName: "A".repeat(121) }],
  ])("returns 422 for %s", async (_label, payload) => {
    const response = await PATCH(makePatchRequest(payload));
    const json = await response.json();

    expect(response.status).toBe(422);
    expect(response.headers.get("cache-control")).toBe("private, no-store");
    expect(json.error).toBeTruthy();
    expect(mockFrom).not.toHaveBeenCalled();
  });

  it("updates only trimmed full_name for authenticated user and ignores extra fields", async () => {
    const response = await PATCH(
      makePatchRequest({
        fullName: "  Nama Baru Uji  ",
        role: "admin",
        email: "lain@example.com",
        nim: "ADMIN001",
        id: "00000000-0000-4000-8000-0000000000ff",
      }),
    );
    const json = await response.json();

    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("private, no-store");
    expect(json).toEqual({ fullName: "Nama Baru Uji" });
    expect(mockFrom).toHaveBeenCalledWith("profiles");
    expect(mockUpdate).toHaveBeenCalledWith({ full_name: "Nama Baru Uji" });
    expect(mockEq).toHaveBeenCalledWith("id", TEST_STUDENT.userId);
    expect(mockSelect).toHaveBeenCalledWith("full_name");
  });

  it("accepts boundary lengths of 2 and 120 characters", async () => {
    mockSingle.mockResolvedValueOnce({
      data: { full_name: "AB" },
      error: null,
    });
    const minRes = await PATCH(makePatchRequest({ fullName: "AB" }));
    expect(minRes.status).toBe(200);

    const maxName = "B".repeat(120);
    mockSingle.mockResolvedValueOnce({
      data: { full_name: maxName },
      error: null,
    });
    const maxRes = await PATCH(makePatchRequest({ fullName: maxName }));
    expect(maxRes.status).toBe(200);
  });

  it.each(["PGRST205", "42P01"])(
    "returns 503 when database table is unavailable (%s)",
    async (errorCode) => {
      const consoleErrorSpy = vi
        .spyOn(console, "error")
        .mockImplementation(() => {});
      mockSingle.mockResolvedValue({
        data: null,
        error: { code: errorCode, message: "relation does not exist" },
      });

      const response = await PATCH(makePatchRequest({ fullName: "Nama Baru" }));
      const json = await response.json();

      expect(response.status).toBe(503);
      expect(response.headers.get("cache-control")).toBe("private, no-store");
      expect(json.error).toContain("migrasi");

      const logged = consoleErrorSpy.mock.calls.flat().join(" ");
      expect(logged).not.toContain(TEST_STUDENT.email);
      expect(logged).not.toContain(TEST_STUDENT.profile.nim);
      expect(logged).not.toContain("Nama Baru");
    },
  );

  it("returns 500 on unexpected DB error and logs only error code without PII", async () => {
    const consoleErrorSpy = vi
      .spyOn(console, "error")
      .mockImplementation(() => {});
    mockSingle.mockResolvedValue({
      data: null,
      error: { code: "23514", message: "check constraint failed for mahasiswa.uji" },
    });

    const response = await PATCH(
      makePatchRequest({ fullName: "Nama Rahasia Uji" }),
    );
    const json = await response.json();

    expect(response.status).toBe(500);
    expect(response.headers.get("cache-control")).toBe("private, no-store");
    expect(json.error).toBeTruthy();

    const logged = consoleErrorSpy.mock.calls.flat().join(" ");
    expect(logged).toContain("23514");
    expect(logged).not.toContain(TEST_STUDENT.email);
    expect(logged).not.toContain(TEST_STUDENT.profile.nim);
    expect(logged).not.toContain("Nama Rahasia Uji");
  });

  it("returns 500 when update succeeds with empty row", async () => {
    mockSingle.mockResolvedValue({
      data: null,
      error: null,
    });

    const response = await PATCH(makePatchRequest({ fullName: "Nama Baru" }));
    expect(response.status).toBe(500);
    expect(response.headers.get("cache-control")).toBe("private, no-store");
  });
});
