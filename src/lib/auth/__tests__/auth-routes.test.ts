import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

type MockCookieEntry = {
  name: string;
  value: string;
  options: Record<string, unknown>;
};

type MockSetAll = (
  cookiesToSet: MockCookieEntry[],
  headers?: Record<string, string>,
) => void;

const mockAuth = {
  signInWithOtp: vi.fn(),
  verifyOtp: vi.fn(),
  exchangeCodeForSession: vi.fn(),
  signOut: vi.fn(),
  getUser: vi.fn(),
  getClaims: vi.fn(),
  getSession: vi.fn(),
};

const mockMaybeSingle = vi.fn();
const mockEq = vi.fn(() => ({ maybeSingle: mockMaybeSingle }));
const mockSelect = vi.fn(() => ({ eq: mockEq }));
const mockFrom = vi.fn(() => ({ select: mockSelect }));

let lastServerCookies: {
  getAll: () => Array<{ name: string; value: string }>;
  setAll?: MockSetAll;
} | null = null;

const mockCreateServerClient = vi.fn(
  (
    _url: string,
    _key: string,
    options: {
      cookies: {
        getAll: () => Array<{ name: string; value: string }>;
        setAll?: MockSetAll;
      };
    },
  ) => {
    lastServerCookies = options.cookies;
    return {
      auth: mockAuth,
      from: mockFrom,
    };
  },
);

const mockCreateBrowserClient = vi.fn(() => ({
  auth: mockAuth,
}));

const mockCreateClient = vi.fn(() => ({
  auth: mockAuth,
}));

const mockCookieStore = {
  getAll: vi.fn(() => [] as Array<{ name: string; value: string }>),
  set: vi.fn(),
};

vi.mock("@supabase/ssr", () => ({
  createServerClient: (...args: unknown[]) =>
    mockCreateServerClient(...(args as Parameters<typeof mockCreateServerClient>)),
  createBrowserClient: (...args: unknown[]) =>
    mockCreateBrowserClient(...(args as Parameters<typeof mockCreateBrowserClient>)),
}));

vi.mock("@supabase/supabase-js", () => ({
  createClient: (...args: unknown[]) =>
    mockCreateClient(...(args as Parameters<typeof mockCreateClient>)),
}));

vi.mock("next/headers", () => ({
  cookies: vi.fn(async () => mockCookieStore),
}));

import { POST as otpPost } from "@/app/api/auth/otp/route";
import { GET as callbackGet } from "@/app/auth/callback/route";
import {
  getCurrentStudent,
  getCurrentStudentRead,
  getVerifiedClaims,
} from "@/lib/auth/session";
import { createBrowserSupabaseClient } from "@/lib/supabase/client";
import { updateSession } from "@/lib/supabase/proxy";
import {
  createServerSupabaseClient,
  createServiceRoleClient,
} from "@/lib/supabase/server";
import { config as proxyConfig, proxy } from "@/proxy";

const ORIGINAL_ENV = { ...process.env };

function setTestSupabaseEnv() {
  process.env.NEXT_PUBLIC_SUPABASE_URL = "https://example-project.supabase.co";
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = "sb_publishable_test_key";
  process.env.SUPABASE_SERVICE_ROLE_KEY = "sb_secret_service_role_test_key";
}

function makeJsonRequest(body: unknown): NextRequest {
  return new NextRequest("https://pinjam.test/api/auth/otp", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

beforeEach(() => {
  vi.clearAllMocks();
  mockMaybeSingle.mockReset();
  lastServerCookies = null;
  mockCookieStore.getAll.mockReturnValue([]);
  setTestSupabaseEnv();
});

afterEach(() => {
  process.env = { ...ORIGINAL_ENV };
});

describe("Supabase client env validation", () => {
  it("throws clear Indonesian error when browser public env vars are missing", () => {
    delete process.env.NEXT_PUBLIC_SUPABASE_URL;
    expect(() => createBrowserSupabaseClient()).toThrow(/Supabase/i);
    expect(mockCreateBrowserClient).not.toHaveBeenCalled();
  });

  it("throws clear Indonesian error when server public env vars are missing", async () => {
    delete process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
    await expect(createServerSupabaseClient()).rejects.toThrow(/Supabase/i);
    expect(mockCreateServerClient).not.toHaveBeenCalled();
  });

  it("throws clear Indonesian error when service role key is missing", () => {
    delete process.env.SUPABASE_SERVICE_ROLE_KEY;
    expect(() => createServiceRoleClient()).toThrow(/SUPABASE_SERVICE_ROLE_KEY/);
    expect(mockCreateClient).not.toHaveBeenCalled();
  });

  it("creates service role client without session persistence or auto refresh", () => {
    createServiceRoleClient();
    expect(mockCreateClient).toHaveBeenCalledWith(
      "https://example-project.supabase.co",
      "sb_secret_service_role_test_key",
      {
        auth: {
          persistSession: false,
          autoRefreshToken: false,
        },
      },
    );
  });
});

describe("POST /api/auth/otp", () => {
  it("returns 400 and never calls signInWithOtp for malformed email", async () => {
    const response = await otpPost(
      makeJsonRequest({ action: "send", email: "bukan-email" }),
    );
    const json = await response.json();

    expect(response.status).toBe(400);
    expect(json.error).toContain("email");
    expect(mockCreateServerClient).not.toHaveBeenCalled();
    expect(mockAuth.signInWithOtp).not.toHaveBeenCalled();
  });

  it("normalizes Gmail and UMS emails, calls signInWithOtp, and returns 200", async () => {
    mockAuth.signInWithOtp.mockResolvedValue({ data: {}, error: null });

    const response = await otpPost(
      makeJsonRequest({
        action: "send",
        email: "  User.Test@Gmail.com ",
      }),
    );
    const json = await response.json();

    expect(response.status).toBe(200);
    expect(json.ok).toBe(true);
    expect(json.email).toBe("user.test@gmail.com");
    expect(mockAuth.signInWithOtp).toHaveBeenCalledWith({
      email: "user.test@gmail.com",
      options: { shouldCreateUser: true },
    });
    expect(response.headers.get("cache-control")).toContain("no-store");
  });

  it("returns 429 when Supabase Auth rate-limits OTP sending", async () => {
    mockAuth.signInWithOtp.mockResolvedValue({
      data: {},
      error: { status: 429, code: "over_email_send_rate_limit", message: "rate limit" },
    });

    const response = await otpPost(
      makeJsonRequest({
        action: "send",
        email: "l200250268@student.ums.ac.id",
      }),
    );
    const json = await response.json();

    expect(response.status).toBe(429);
    expect(json.error).toBeTruthy();
  });

  it("returns 500 and logs only non-PII error tag when signInWithOtp fails unexpectedly", async () => {
    const consoleErrorSpy = vi
      .spyOn(console, "error")
      .mockImplementation(() => {});
    mockAuth.signInWithOtp.mockResolvedValue({
      data: {},
      error: {
        status: 500,
        code: "unexpected_failure",
        message: "535 Authentication failed for rahasia@gmail.com",
      },
    });

    const response = await otpPost(
      makeJsonRequest({
        action: "send",
        email: "rahasia@gmail.com",
      }),
    );
    const json = await response.json();

    expect(response.status).toBe(500);
    expect(json.error).toBeTruthy();

    const logged = consoleErrorSpy.mock.calls.flat().join(" ");
    expect(logged).toContain("unexpected_failure");
    expect(logged).not.toContain("rahasia@gmail.com");
    consoleErrorSpy.mockRestore();
  });

  it("returns 400 for malformed JSON body or unknown action", async () => {
    const badJsonReq = new NextRequest("https://pinjam.test/api/auth/otp", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: "{broken",
    });
    const badJsonRes = await otpPost(badJsonReq);
    expect(badJsonRes.status).toBe(400);

    const badActionRes = await otpPost(
      makeJsonRequest({ action: "reset", email: "l200250268@student.ums.ac.id" }),
    );
    expect(badActionRes.status).toBe(400);
    expect(mockAuth.signInWithOtp).not.toHaveBeenCalled();
    expect(mockAuth.verifyOtp).not.toHaveBeenCalled();
  });

  it("returns 400 and never calls verifyOtp for malformed email or invalid token", async () => {
    const malformedEmailRes = await otpPost(
      makeJsonRequest({
        action: "verify",
        email: "not-an-email",
        token: "123456",
      }),
    );
    expect(malformedEmailRes.status).toBe(400);

    const badTokenRes = await otpPost(
      makeJsonRequest({
        action: "verify",
        email: "user@gmail.com",
        token: "12ab56",
      }),
    );
    expect(badTokenRes.status).toBe(400);
    expect(mockAuth.verifyOtp).not.toHaveBeenCalled();
  });

  it("verifies OTP, attaches auth cookies and anti-cache headers on 200", async () => {
    mockMaybeSingle.mockResolvedValueOnce({
      data: { nim: "l200250268" },
      error: null,
    });
    mockAuth.verifyOtp.mockImplementation(async () => {
      lastServerCookies?.setAll?.(
        [
          {
            name: "sb-auth-token",
            value: "session-value",
            options: { path: "/", httpOnly: true, sameSite: "lax" },
          },
        ],
        {
          "Cache-Control": "private, no-cache, no-store, must-revalidate, max-age=0",
          Expires: "0",
          Pragma: "no-cache",
        },
      );
      return {
        data: {
          user: { id: "user-1", email: "l200250268@student.ums.ac.id" },
        },
        error: null,
      };
    });

    const response = await otpPost(
      makeJsonRequest({
        action: "verify",
        email: "L200250268@Student.UMS.ac.id",
        token: "123456",
      }),
    );
    const json = await response.json();

    expect(response.status).toBe(200);
    expect(json.ok).toBe(true);
    expect(json.userId).toBe("user-1");
    expect(json.needsNim).toBe(false);
    expect(mockAuth.verifyOtp).toHaveBeenCalledWith({
      email: "l200250268@student.ums.ac.id",
      token: "123456",
      type: "email",
    });
    expect(response.cookies.get("sb-auth-token")?.value).toBe("session-value");
    expect(response.headers.get("cache-control")).toContain("no-store");
    expect(response.headers.get("pragma")).toBe("no-cache");
  });

  it("returns needsNim=true for angkatan 26+ UMS email with empty or non-NIM profile", async () => {
    mockMaybeSingle.mockResolvedValueOnce({
      data: { nim: "" },
      error: null,
    });
    mockAuth.verifyOtp.mockResolvedValueOnce({
      data: {
        user: { id: "user-26", email: "say22777@student.ums.ac.id" },
      },
      error: null,
    });

    const emptyRes = await otpPost(
      makeJsonRequest({
        action: "verify",
        email: "say22777@student.ums.ac.id",
        token: "123456",
      }),
    );
    const emptyJson = await emptyRes.json();
    expect(emptyRes.status).toBe(200);
    expect(emptyJson.needsNim).toBe(true);

    mockMaybeSingle.mockResolvedValueOnce({
      data: { nim: "say22777" },
      error: null,
    });
    mockAuth.verifyOtp.mockResolvedValueOnce({
      data: {
        user: { id: "user-26-legacy", email: "say22777@student.ums.ac.id" },
      },
      error: null,
    });

    const legacyRes = await otpPost(
      makeJsonRequest({
        action: "verify",
        email: "say22777@student.ums.ac.id",
        token: "123456",
      }),
    );
    const legacyJson = await legacyRes.json();
    expect(legacyRes.status).toBe(200);
    expect(legacyJson.needsNim).toBe(true);
  });

  it("returns needsNim=false on transient profile query error for legacy 1-letter 9-digit UMS emails, and true for angkatan 26+", async () => {
    mockMaybeSingle.mockResolvedValueOnce({
      data: null,
      error: { code: "PGRST000", message: "temporary timeout" },
    });
    mockAuth.verifyOtp.mockResolvedValueOnce({
      data: {
        user: { id: "user-legacy-err", email: "l200250268@student.ums.ac.id" },
      },
      error: null,
    });

    const legacyRes = await otpPost(
      makeJsonRequest({
        action: "verify",
        email: "l200250268@student.ums.ac.id",
        token: "123456",
      }),
    );
    const legacyJson = await legacyRes.json();
    expect(legacyRes.status).toBe(200);
    expect(legacyJson.needsNim).toBe(false);

    mockMaybeSingle.mockResolvedValueOnce({
      data: null,
      error: { code: "PGRST000", message: "temporary timeout" },
    });
    mockAuth.verifyOtp.mockResolvedValueOnce({
      data: {
        user: { id: "user-26-err", email: "say22777@student.ums.ac.id" },
      },
      error: null,
    });

    const angkatan26Res = await otpPost(
      makeJsonRequest({
        action: "verify",
        email: "say22777@student.ums.ac.id",
        token: "123456",
      }),
    );
    const angkatan26Json = await angkatan26Res.json();
    expect(angkatan26Res.status).toBe(200);
    expect(angkatan26Json.needsNim).toBe(true);
  });

  it("returns needsNim=false for general Gmail accounts after OTP verify", async () => {
    mockAuth.verifyOtp.mockResolvedValueOnce({
      data: {
        user: { id: "user-gmail-otp", email: "pengguna@gmail.com" },
      },
      error: null,
    });

    const response = await otpPost(
      makeJsonRequest({
        action: "verify",
        email: "pengguna@gmail.com",
        token: "123456",
      }),
    );
    const json = await response.json();
    expect(response.status).toBe(200);
    expect(json.needsNim).toBe(false);
    expect(mockFrom).not.toHaveBeenCalled();
  });

  it("signs out and returns 403 if verifyOtp returns an invalid or missing user email", async () => {
    mockAuth.verifyOtp.mockResolvedValue({
      data: {
        user: { id: "user-bad", email: "" },
      },
      error: null,
    });
    mockAuth.signOut.mockResolvedValue({ error: null });

    const response = await otpPost(
      makeJsonRequest({
        action: "verify",
        email: "user@gmail.com",
        token: "123456",
      }),
    );
    expect(response.status).toBe(403);
    expect(mockAuth.signOut).toHaveBeenCalledTimes(1);
  });

  it("falls back to local signOut and clears cookies when global signOut fails on invalid email verifyOtp", async () => {
    mockAuth.verifyOtp.mockImplementation(async () => {
      lastServerCookies?.setAll?.(
        [
          {
            name: "sb-auth-token",
            value: "temporary-invalid-otp-session",
            options: { path: "/", httpOnly: true },
          },
        ],
        {
          "Cache-Control": "private, no-cache, no-store, must-revalidate, max-age=0",
        },
      );
      return {
        data: {
          user: { id: "user-bad", email: "invalid-email" },
        },
        error: null,
      };
    });
    mockAuth.signOut.mockImplementationOnce(async () => ({
      error: { message: "logout endpoint unavailable" },
    }));
    mockAuth.signOut.mockImplementationOnce(async () => {
      lastServerCookies?.setAll?.(
        [
          {
            name: "sb-auth-token",
            value: "",
            options: { path: "/", maxAge: 0 },
          },
        ],
        {},
      );
      return { error: null };
    });

    const response = await otpPost(
      makeJsonRequest({
        action: "verify",
        email: "user@gmail.com",
        token: "123456",
      }),
    );

    expect(response.status).toBe(403);
    expect(mockAuth.signOut).toHaveBeenCalledTimes(2);
    expect(mockAuth.signOut).toHaveBeenNthCalledWith(1);
    expect(mockAuth.signOut).toHaveBeenNthCalledWith(2, { scope: "local" });
    expect(response.cookies.get("sb-auth-token")?.value).toBe("");
    expect(response.headers.get("cache-control")).toContain("no-store");
  });

  it("returns 401 when verifyOtp fails", async () => {
    mockAuth.verifyOtp.mockResolvedValue({
      data: { user: null },
      error: { message: "Token has expired or is invalid" },
    });

    const response = await otpPost(
      makeJsonRequest({
        action: "verify",
        email: "l200250268@student.ums.ac.id",
        token: "123456",
      }),
    );
    expect(response.status).toBe(401);
  });
});

describe("GET /auth/callback", () => {
  it("redirects to /masuk?error=auth_failed when code is missing", async () => {
    const request = new NextRequest("https://pinjam.test/auth/callback?next=/donasi");
    const response = await callbackGet(request);

    expect(response.status).toBe(307);
    expect(response.headers.get("location")).toBe(
      "https://pinjam.test/masuk?error=auth_failed",
    );
    expect(mockAuth.exchangeCodeForSession).not.toHaveBeenCalled();
  });

  it("signs out, clears cookies, and redirects to invalid_domain when Google account has missing or invalid email", async () => {
    mockAuth.exchangeCodeForSession.mockImplementation(async () => {
      lastServerCookies?.setAll?.(
        [
          {
            name: "sb-auth-token",
            value: "temporary-invalid-session",
            options: { path: "/", httpOnly: true },
          },
        ],
        {
          "Cache-Control": "private, no-cache, no-store, must-revalidate, max-age=0",
        },
      );
      return {
        data: {
          user: { id: "user-no-email", email: "" },
        },
        error: null,
      };
    });
    mockAuth.signOut.mockImplementation(async () => {
      lastServerCookies?.setAll?.(
        [
          {
            name: "sb-auth-token",
            value: "",
            options: { path: "/", maxAge: 0 },
          },
        ],
        {},
      );
      return { error: null };
    });

    const request = new NextRequest(
      "https://pinjam.test/auth/callback?code=oauth-code-123&next=/kembalikan",
    );
    const response = await callbackGet(request);

    expect(mockAuth.exchangeCodeForSession).toHaveBeenCalledWith("oauth-code-123");
    expect(mockAuth.signOut).toHaveBeenCalledTimes(1);
    expect(response.status).toBe(307);
    expect(response.headers.get("location")).toBe(
      "https://pinjam.test/masuk?error=invalid_domain",
    );
    expect(response.cookies.get("sb-auth-token")?.value).toBe("");
    expect(response.headers.get("cache-control")).toContain("no-store");
  });

  it("falls back to local signOut and clears cookies when global signOut fails on invalid email callback", async () => {
    mockAuth.exchangeCodeForSession.mockImplementation(async () => {
      lastServerCookies?.setAll?.(
        [
          {
            name: "sb-auth-token",
            value: "temporary-invalid-session",
            options: { path: "/", httpOnly: true },
          },
        ],
        {
          "Cache-Control": "private, no-cache, no-store, must-revalidate, max-age=0",
        },
      );
      return {
        data: {
          user: { id: "user-invalid", email: "invalid-email" },
        },
        error: null,
      };
    });
    mockAuth.signOut.mockImplementationOnce(async () => ({
      error: { message: "network error on global logout" },
    }));
    mockAuth.signOut.mockImplementationOnce(async () => {
      lastServerCookies?.setAll?.(
        [
          {
            name: "sb-auth-token",
            value: "",
            options: { path: "/", maxAge: 0 },
          },
        ],
        {},
      );
      return { error: null };
    });

    const request = new NextRequest(
      "https://pinjam.test/auth/callback?code=oauth-code-123&next=/kembalikan",
    );
    const response = await callbackGet(request);

    expect(mockAuth.signOut).toHaveBeenCalledTimes(2);
    expect(mockAuth.signOut).toHaveBeenNthCalledWith(1);
    expect(mockAuth.signOut).toHaveBeenNthCalledWith(2, { scope: "local" });
    expect(response.status).toBe(307);
    expect(response.headers.get("location")).toBe(
      "https://pinjam.test/masuk?error=invalid_domain",
    );
    expect(response.cookies.get("sb-auth-token")?.value).toBe("");
    expect(response.headers.get("cache-control")).toContain("no-store");
  });

  it("sanitizes next=//evil.com to / for valid Gmail accounts and attaches auth cookies", async () => {
    mockAuth.exchangeCodeForSession.mockImplementation(async () => {
      lastServerCookies?.setAll?.(
        [
          {
            name: "sb-auth-token",
            value: "valid-gmail-session",
            options: { path: "/", httpOnly: true },
          },
        ],
        {
          "Cache-Control": "private, no-cache, no-store, must-revalidate, max-age=0",
        },
      );
      return {
        data: {
          user: { id: "user-gmail", email: "mahasiswa@gmail.com" },
        },
        error: null,
      };
    });

    const request = new NextRequest(
      "https://pinjam.test/auth/callback?code=oauth-code-456&next=//evil.com",
    );
    const response = await callbackGet(request);

    expect(mockAuth.signOut).not.toHaveBeenCalled();
    expect(response.status).toBe(307);
    expect(response.headers.get("location")).toBe("https://pinjam.test/");
    expect(response.cookies.get("sb-auth-token")?.value).toBe("valid-gmail-session");
  });

  it("preserves safe internal next path for valid UMS accounts with valid NIM", async () => {
    mockMaybeSingle.mockResolvedValueOnce({
      data: { nim: "l200250268" },
      error: null,
    });
    mockAuth.exchangeCodeForSession.mockResolvedValue({
      data: {
        user: { id: "user-ums", email: "l200250268@student.ums.ac.id" },
      },
      error: null,
    });

    const request = new NextRequest(
      "https://pinjam.test/auth/callback?code=oauth-code-789&next=/kembalikan?tab=1",
    );
    const response = await callbackGet(request);

    expect(response.status).toBe(307);
    expect(response.headers.get("location")).toBe(
      "https://pinjam.test/kembalikan?tab=1",
    );
  });

  it("redirects UMS angkatan 26+ accounts missing valid NIM to /masuk preserving next", async () => {
    mockMaybeSingle.mockResolvedValueOnce({
      data: { nim: "" },
      error: null,
    });
    mockAuth.exchangeCodeForSession.mockResolvedValue({
      data: {
        user: { id: "user-ums-26", email: "say22777@student.ums.ac.id" },
      },
      error: null,
    });

    const request = new NextRequest(
      "https://pinjam.test/auth/callback?code=oauth-code-790&next=/kembalikan",
    );
    const response = await callbackGet(request);

    expect(response.status).toBe(307);
    expect(response.headers.get("location")).toBe(
      "https://pinjam.test/masuk?next=%2Fkembalikan",
    );
  });

  it("does not trap legacy valid-NIM UMS students on transient profile query error in callback", async () => {
    mockMaybeSingle.mockResolvedValueOnce({
      data: null,
      error: { code: "PGRST000", message: "temporary timeout" },
    });
    mockAuth.exchangeCodeForSession.mockResolvedValue({
      data: {
        user: { id: "user-ums-legacy", email: "l200250268@student.ums.ac.id" },
      },
      error: null,
    });

    const request = new NextRequest(
      "https://pinjam.test/auth/callback?code=oauth-code-791&next=/kembalikan",
    );
    const response = await callbackGet(request);

    expect(response.status).toBe(307);
    expect(response.headers.get("location")).toBe(
      "https://pinjam.test/kembalikan",
    );
  });

  it("redirects to /masuk?error=auth_failed when exchangeCodeForSession fails", async () => {
    mockAuth.exchangeCodeForSession.mockResolvedValue({
      data: { user: null },
      error: { message: "invalid grant" },
    });

    const request = new NextRequest(
      "https://pinjam.test/auth/callback?code=bad-code",
    );
    const response = await callbackGet(request);

    expect(response.status).toBe(307);
    expect(response.headers.get("location")).toBe(
      "https://pinjam.test/masuk?error=auth_failed",
    );
  });
});

describe("getCurrentStudent", () => {
  it("uses auth.getUser() and returns null when unauthenticated", async () => {
    mockAuth.getUser.mockResolvedValue({ data: { user: null }, error: null });

    const student = await getCurrentStudent();

    expect(student).toBeNull();
    expect(mockAuth.getUser).toHaveBeenCalledTimes(1);
    expect(mockAuth.getSession).not.toHaveBeenCalled();
    expect(mockFrom).not.toHaveBeenCalled();
  });

  it("returns null for malformed user email without querying profiles", async () => {
    mockAuth.getUser.mockResolvedValue({
      data: { user: { id: "user-bad", email: "invalid-email" } },
      error: null,
    });

    const student = await getCurrentStudent();

    expect(student).toBeNull();
    expect(mockFrom).not.toHaveBeenCalled();
  });

  it("returns session for valid Gmail user with empty optional NIM", async () => {
    const profile = {
      id: "user-gmail",
      email: "pengguna@gmail.com",
      nim: "",
      full_name: "Pengguna Uji",
      role: "student" as const,
      created_at: "2026-12-24T00:00:00Z",
    };
    mockAuth.getUser.mockResolvedValue({
      data: { user: { id: "user-gmail", email: "Pengguna@Gmail.com" } },
      error: null,
    });
    mockMaybeSingle.mockResolvedValue({ data: profile, error: null });

    const student = await getCurrentStudent();

    expect(student).toEqual({
      userId: "user-gmail",
      email: "pengguna@gmail.com",
      profile,
    });
  });

  it("returns userId, normalized email, and matching profile row for valid UMS student", async () => {
    const profile = {
      id: "user-ums",
      email: "l200250268@student.ums.ac.id",
      nim: "l200250268",
      full_name: "Mahasiswa Uji",
      role: "student" as const,
      created_at: "2026-12-24T00:00:00Z",
    };
    mockAuth.getUser.mockResolvedValue({
      data: { user: { id: "user-ums", email: "L200250268@Student.UMS.ac.id" } },
      error: null,
    });
    mockMaybeSingle.mockResolvedValue({ data: profile, error: null });

    const student = await getCurrentStudent();

    expect(mockFrom).toHaveBeenCalledWith("profiles");
    expect(mockEq).toHaveBeenCalledWith("id", "user-ums");
    expect(student).toEqual({
      userId: "user-ums",
      email: "l200250268@student.ums.ac.id",
      profile,
    });
  });

  it("returns null when profile row is missing", async () => {
    mockAuth.getUser.mockResolvedValue({
      data: { user: { id: "user-ums", email: "l200250268@student.ums.ac.id" } },
      error: null,
    });
    mockMaybeSingle.mockResolvedValue({ data: null, error: null });

    const student = await getCurrentStudent();

    expect(student).toBeNull();
  });
});

describe("getVerifiedClaims and getCurrentStudentRead", () => {
  it("verifies JWT claims locally via auth.getClaims() without calling auth.getUser()", async () => {
    mockAuth.getClaims.mockResolvedValue({
      data: {
        claims: {
          sub: "user-fast-1",
          email: "Mahasiswa@Gmail.com",
        },
      },
      error: null,
    });

    const claims = await getVerifiedClaims();

    expect(claims).toEqual({
      userId: "user-fast-1",
      email: "mahasiswa@gmail.com",
    });
    expect(mockAuth.getClaims).toHaveBeenCalledTimes(1);
    expect(mockAuth.getUser).not.toHaveBeenCalled();
  });

  it("loads profile via getCurrentStudentRead using auth.getClaims()", async () => {
    const profile = {
      id: "user-fast-2",
      email: "l200250268@student.ums.ac.id",
      nim: "l200250268",
      full_name: "Mahasiswa Cepat",
      role: "student" as const,
      created_at: "2026-12-24T00:00:00Z",
    };
    mockAuth.getClaims.mockResolvedValue({
      data: {
        claims: {
          sub: "user-fast-2",
          email: "L200250268@Student.UMS.ac.id",
        },
      },
      error: null,
    });
    mockMaybeSingle.mockResolvedValue({ data: profile, error: null });

    const student = await getCurrentStudentRead();

    expect(mockAuth.getClaims).toHaveBeenCalledTimes(1);
    expect(mockAuth.getUser).not.toHaveBeenCalled();
    expect(student).toEqual({
      userId: "user-fast-2",
      email: "l200250268@student.ums.ac.id",
      profile,
    });
  });
});

describe("updateSession and src/proxy.ts", () => {
  it("skips Supabase client creation when public env vars are missing or request is a router prefetch", async () => {
    delete process.env.NEXT_PUBLIC_SUPABASE_URL;
    const request = new NextRequest("https://pinjam.test/");
    const response = await updateSession(request);

    expect(response.status).toBe(200);
    expect(mockCreateServerClient).not.toHaveBeenCalled();

    setTestSupabaseEnv();
    const prefetchRequest = new NextRequest("https://pinjam.test/kembalikan", {
      headers: { "next-router-prefetch": "1" },
    });
    const prefetchResponse = await updateSession(prefetchRequest);
    expect(prefetchResponse.status).toBe(200);
    expect(mockCreateServerClient).not.toHaveBeenCalled();
  });

  it("refreshes cookies via auth.getClaims() and preserves anti-cache headers across repeated setAll calls", async () => {
    mockAuth.getClaims.mockImplementation(async () => {
      lastServerCookies?.setAll?.(
        [
          {
            name: "sb-access-token",
            value: "refreshed-access",
            options: { path: "/", httpOnly: true },
          },
        ],
        {
          "Cache-Control": "private, no-cache, no-store, must-revalidate, max-age=0",
          Expires: "0",
          Pragma: "no-cache",
        },
      );
      lastServerCookies?.setAll?.(
        [
          {
            name: "sb-refresh-token",
            value: "refreshed-refresh",
            options: { path: "/", httpOnly: true },
          },
        ],
        {},
      );
      return { data: null, error: null };
    });

    const request = new NextRequest("https://pinjam.test/kembalikan");
    const response = await proxy(request);

    expect(mockAuth.getClaims).toHaveBeenCalledTimes(1);
    expect(mockAuth.getUser).not.toHaveBeenCalled();
    expect(mockAuth.getSession).not.toHaveBeenCalled();
    expect(response.cookies.get("sb-access-token")?.value).toBe("refreshed-access");
    expect(response.cookies.get("sb-refresh-token")?.value).toBe("refreshed-refresh");
    expect(response.headers.get("cache-control")).toContain("no-store");
    expect(response.headers.get("pragma")).toBe("no-cache");
    expect(response.headers.get("expires")).toBe("0");
  });

  it("deletes cleared cookies from request.cookies instead of setting empty strings", async () => {
    const request = new NextRequest("https://pinjam.test/kembalikan", {
      headers: {
        cookie: "sb-access-token=stale-access; sb-refresh-token=stale-refresh",
      },
    });
    const deleteSpy = vi.spyOn(request.cookies, "delete");
    const setSpy = vi.spyOn(request.cookies, "set");

    mockAuth.getClaims.mockImplementation(async () => {
      lastServerCookies?.setAll?.(
        [
          {
            name: "sb-access-token",
            value: "",
            options: { path: "/", httpOnly: true },
          },
          {
            name: "sb-refresh-token",
            value: "ignored-value",
            options: { path: "/", maxAge: 0, httpOnly: true },
          },
        ],
        {},
      );
      return { data: null, error: null };
    });

    const response = await updateSession(request);

    expect(deleteSpy).toHaveBeenCalledWith("sb-access-token");
    expect(deleteSpy).toHaveBeenCalledWith("sb-refresh-token");
    expect(setSpy).not.toHaveBeenCalledWith("sb-access-token", "");
    expect(setSpy).not.toHaveBeenCalledWith("sb-refresh-token", "ignored-value");
    expect(request.cookies.get("sb-access-token")).toBeUndefined();
    expect(request.cookies.get("sb-refresh-token")).toBeUndefined();
    expect(response.cookies.get("sb-access-token")?.value).toBe("");
    expect(response.cookies.get("sb-refresh-token")?.value).toBe("ignored-value");
  });

  it("excludes api, auth, static assets, service worker, manifest, and image extensions in config.matcher", () => {
    const pattern = proxyConfig.matcher[0];
    expect(pattern).toContain("api/");
    expect(pattern).toContain("auth/");
    expect(pattern).toContain("_next/static");
    expect(pattern).toContain("_next/image");
    expect(pattern).toContain("favicon\\.ico");
    expect(pattern).toContain("sw\\.js");
    expect(pattern).toContain("manifest\\.webmanifest");
    expect(pattern).toContain("svg|png|jpg|jpeg|gif|webp");
  });
});
