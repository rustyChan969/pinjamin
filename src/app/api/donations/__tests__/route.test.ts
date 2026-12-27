import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mockGetCurrentStudent = vi.fn();
const mockProfileUpdateEq = vi.fn();
const mockProfileUpdate = vi.fn(() => ({ eq: mockProfileUpdateEq }));
const mockItemInsertSingle = vi.fn();
const mockItemInsertSelect = vi.fn(() => ({ single: mockItemInsertSingle }));
const mockItemInsert = vi.fn(() => ({ select: mockItemInsertSelect }));
const mockFrom = vi.fn((table: string) => {
  if (table === "profiles") {
    return { update: mockProfileUpdate };
  }
  if (table === "items") {
    return { insert: mockItemInsert };
  }
  throw new Error(`Unexpected table: ${table}`);
});
const mockCreateServerSupabaseClient = vi.fn(async () => ({
  from: mockFrom,
}));

vi.mock("@/lib/auth/session", () => ({
  getCurrentStudent: () => mockGetCurrentStudent(),
}));

vi.mock("@/lib/supabase/server", () => ({
  createServerSupabaseClient: () => mockCreateServerSupabaseClient(),
}));

import { POST } from "@/app/api/donations/route";

const TEST_STUDENT_WITH_NAME = {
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

const TEST_STUDENT_BLANK_NAME = {
  ...TEST_STUDENT_WITH_NAME,
  profile: {
    ...TEST_STUDENT_WITH_NAME.profile,
    full_name: "",
  },
};

const TEST_SUPABASE_URL = "https://example.supabase.co";
const VALID_PHOTO_URL = `${TEST_SUPABASE_URL}/storage/v1/object/public/item-photos/${TEST_STUDENT_WITH_NAME.userId}/items/123-kabel.webp`;

const CREATED_ITEM_ROW = {
  id: "00000000-0000-4000-8000-000000000055",
  name: "Kabel HDMI Uji",
  category: "Elektronik & Kabel",
  description: "Panjang 2 meter",
  condition: "Baik / Layak Pakai",
  photo_url: VALID_PHOTO_URL,
  quantity_total: 2,
  quantity_available: 2,
  quantity_quarantined: 0,
  donor_id: TEST_STUDENT_WITH_NAME.userId,
  status: "published",
  location_label: "Rak Uji Gedung A",
  locker_slot_code: null,
  created_at: "2026-12-24T08:00:00.000Z",
};

function makeDonationRequest(body: unknown): NextRequest {
  return new NextRequest("https://pinjam.test/api/donations", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

function validPayload(overrides: Record<string, unknown> = {}) {
  return {
    photoUrl: VALID_PHOTO_URL,
    name: "Kabel HDMI Uji",
    category: "Elektronik & Kabel",
    quantity: 2,
    condition: "Baik / Layak Pakai",
    description: "Panjang 2 meter",
    ...overrides,
  };
}

const originalRackLocation = process.env.NEXT_PUBLIC_RACK_LOCATION;
const originalSupabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;

beforeEach(() => {
  vi.clearAllMocks();
  process.env.NEXT_PUBLIC_RACK_LOCATION = "Rak Uji Gedung A";
  process.env.NEXT_PUBLIC_SUPABASE_URL = TEST_SUPABASE_URL;
  mockGetCurrentStudent.mockResolvedValue(TEST_STUDENT_WITH_NAME);
  mockProfileUpdateEq.mockResolvedValue({ error: null });
  mockItemInsertSingle.mockResolvedValue({
    data: CREATED_ITEM_ROW,
    error: null,
  });
});

afterEach(() => {
  if (originalRackLocation === undefined) {
    delete process.env.NEXT_PUBLIC_RACK_LOCATION;
  } else {
    process.env.NEXT_PUBLIC_RACK_LOCATION = originalRackLocation;
  }
  if (originalSupabaseUrl === undefined) {
    delete process.env.NEXT_PUBLIC_SUPABASE_URL;
  } else {
    process.env.NEXT_PUBLIC_SUPABASE_URL = originalSupabaseUrl;
  }
  vi.restoreAllMocks();
});

describe("POST /api/donations", () => {
  it("returns 403 NIM_REQUIRED when angkatan 26+ UMS student has not completed NIM", async () => {
    mockGetCurrentStudent.mockResolvedValue({
      ...TEST_STUDENT_WITH_NAME,
      email: "say22777@student.ums.ac.id",
      profile: {
        ...TEST_STUDENT_WITH_NAME.profile,
        email: "say22777@student.ums.ac.id",
        nim: "",
      },
    });

    const response = await POST(
      makeDonationRequest({
        photoUrl: VALID_PHOTO_URL,
        name: "Kabel HDMI Uji",
        category: "Elektronik & Kabel",
        quantity: 1,
        condition: "Baik / Layak Pakai",
      }),
    );
    const json = await response.json();

    expect(response.status).toBe(403);
    expect(json.code).toBe("NIM_REQUIRED");
    expect(mockFrom).not.toHaveBeenCalled();
  });

  it("returns 401 with private no-store when unauthenticated", async () => {
    mockGetCurrentStudent.mockResolvedValue(null);

    const response = await POST(makeDonationRequest(validPayload()));
    const json = await response.json();

    expect(response.status).toBe(401);
    expect(response.headers.get("cache-control")).toBe("private, no-store");
    expect(json.error).toBeTruthy();
    expect(mockFrom).not.toHaveBeenCalled();
  });

  it("returns 422 for malformed JSON or non-object body", async () => {
    const malformedReq = new NextRequest("https://pinjam.test/api/donations", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: "{bad-json",
    });

    const malformedRes = await POST(malformedReq);
    expect(malformedRes.status).toBe(422);
    expect(malformedRes.headers.get("cache-control")).toBe("private, no-store");

    const arrayRes = await POST(makeDonationRequest([]));
    expect(arrayRes.status).toBe(422);
    expect(mockFrom).not.toHaveBeenCalled();
  });

  it("returns 422 when photoUrl is missing, non-http(s), or exceeds 2048 chars", async () => {
    const missingPhotoRes = await POST(
      makeDonationRequest(validPayload({ photoUrl: "" })),
    );
    expect(missingPhotoRes.status).toBe(422);

    const jsPhotoRes = await POST(
      makeDonationRequest(validPayload({ photoUrl: "javascript:alert(1)" })),
    );
    expect(jsPhotoRes.status).toBe(422);

    const ftpPhotoRes = await POST(
      makeDonationRequest(validPayload({ photoUrl: "ftp://example.com/a.webp" })),
    );
    expect(ftpPhotoRes.status).toBe(422);

    const spacePhotoRes = await POST(
      makeDonationRequest(validPayload({ photoUrl: "https://example.com/a b.webp" })),
    );
    expect(spacePhotoRes.status).toBe(422);

    const ctrlCharPhotoRes = await POST(
      makeDonationRequest(validPayload({ photoUrl: "https://example.com/a\nb.webp" })),
    );
    expect(ctrlCharPhotoRes.status).toBe(422);

    const nullBytePhotoRes = await POST(
      makeDonationRequest(validPayload({ photoUrl: "https://example.com/a\u0000b.webp" })),
    );
    expect(nullBytePhotoRes.status).toBe(422);

    const hugePhotoRes = await POST(
      makeDonationRequest(
        validPayload({
          photoUrl: `https://example.supabase.co/${"a".repeat(2050)}.webp`,
        }),
      ),
    );
    expect(hugePhotoRes.status).toBe(422);
    expect(mockFrom).not.toHaveBeenCalled();
  });

  it("returns 422 when photoUrl points outside the authenticated user storage folder", async () => {
    const externalRes = await POST(
      makeDonationRequest(
        validPayload({ photoUrl: "https://evil.example/pixel.png" }),
      ),
    );
    expect(externalRes.status).toBe(422);
    expect((await externalRes.json()).error).toBe(
      "URL foto harus berasal dari penyimpanan resmi aplikasi.",
    );

    const otherUserRes = await POST(
      makeDonationRequest(
        validPayload({
          photoUrl: `${TEST_SUPABASE_URL}/storage/v1/object/public/item-photos/00000000-0000-4000-8000-0000000000bb/items/123-kabel.webp`,
        }),
      ),
    );
    expect(otherUserRes.status).toBe(422);
    expect((await otherUserRes.json()).error).toBe(
      "URL foto harus berasal dari penyimpanan resmi aplikasi.",
    );

    const traversalRes = await POST(
      makeDonationRequest(
        validPayload({
          photoUrl: `${TEST_SUPABASE_URL}/storage/v1/object/public/item-photos/${TEST_STUDENT_WITH_NAME.userId}/%2e%2e/other/a.webp`,
        }),
      ),
    );
    expect(traversalRes.status).toBe(422);

    const queryRes = await POST(
      makeDonationRequest(
        validPayload({
          photoUrl: `${VALID_PHOTO_URL}?tracking=1`,
        }),
      ),
    );
    expect(queryRes.status).toBe(422);
    expect(mockFrom).not.toHaveBeenCalled();
  });

  it("returns 422 when quantity is less than 1, greater than 100, or non-integer", async () => {
    expect(
      (await POST(makeDonationRequest(validPayload({ quantity: 0 })))).status,
    ).toBe(422);
    expect(
      (await POST(makeDonationRequest(validPayload({ quantity: 101 })))).status,
    ).toBe(422);
    expect(
      (await POST(makeDonationRequest(validPayload({ quantity: 1.5 })))).status,
    ).toBe(422);
    expect(mockFrom).not.toHaveBeenCalled();
  });

  it("returns 503 without inventing a default location when NEXT_PUBLIC_RACK_LOCATION is unset", async () => {
    delete process.env.NEXT_PUBLIC_RACK_LOCATION;

    const response = await POST(makeDonationRequest(validPayload()));
    const json = await response.json();

    expect(response.status).toBe(503);
    expect(response.headers.get("cache-control")).toBe("private, no-store");
    expect(json.error).toBeTruthy();
    expect(mockItemInsert).not.toHaveBeenCalled();
  });

  it("returns 503 when NEXT_PUBLIC_RACK_LOCATION is whitespace or exceeds 80 chars", async () => {
    process.env.NEXT_PUBLIC_RACK_LOCATION = "   ";
    expect((await POST(makeDonationRequest(validPayload()))).status).toBe(503);

    process.env.NEXT_PUBLIC_RACK_LOCATION = "R".repeat(81);
    expect((await POST(makeDonationRequest(validPayload()))).status).toBe(503);
    expect(mockItemInsert).not.toHaveBeenCalled();
  });

  it("returns 422 when first-time OTP user has blank profile name and omits fullName or sends empty string", async () => {
    mockGetCurrentStudent.mockResolvedValue(TEST_STUDENT_BLANK_NAME);

    const omittedRes = await POST(makeDonationRequest(validPayload()));
    expect(omittedRes.status).toBe(422);
    expect((await omittedRes.json()).error).toContain("Nama lengkap");

    const blankRes = await POST(
      makeDonationRequest(validPayload({ fullName: "   " })),
    );
    expect(blankRes.status).toBe(422);
    expect(mockItemInsert).not.toHaveBeenCalled();
    expect(mockProfileUpdate).not.toHaveBeenCalled();
  });

  it("updates profiles.full_name when profile name is empty and student provides a valid fullName", async () => {
    mockGetCurrentStudent.mockResolvedValue(TEST_STUDENT_BLANK_NAME);

    const response = await POST(
      makeDonationRequest(validPayload({ fullName: "  Nama Baru Mahasiswa  " })),
    );

    expect(response.status).toBe(201);
    expect(mockProfileUpdate).toHaveBeenCalledWith({
      full_name: "Nama Baru Mahasiswa",
    });
    expect(mockProfileUpdateEq).toHaveBeenCalledWith(
      "id",
      TEST_STUDENT_BLANK_NAME.userId,
    );
    expect(mockItemInsert).toHaveBeenCalledTimes(1);
  });

  it("returns 500 and aborts item insert when updating empty profile full_name fails", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    mockGetCurrentStudent.mockResolvedValue(TEST_STUDENT_BLANK_NAME);
    mockProfileUpdateEq.mockResolvedValue({
      error: { code: "42501", message: "permission denied" },
    });

    const response = await POST(
      makeDonationRequest(validPayload({ fullName: "Nama Baru Mahasiswa" })),
    );

    expect(response.status).toBe(500);
    expect(mockItemInsert).not.toHaveBeenCalled();
  });

  it("normalizes empty description and fullName strings to undefined when profile already has a name", async () => {
    const response = await POST(
      makeDonationRequest(
        validPayload({
          description: "   ",
          fullName: "",
        }),
      ),
    );

    expect(response.status).toBe(201);
    expect(mockProfileUpdate).not.toHaveBeenCalled();
    expect(mockItemInsert).toHaveBeenCalledWith({
      name: "Kabel HDMI Uji",
      category: "Elektronik & Kabel",
      description: null,
      condition: "Baik / Layak Pakai",
      photo_url: VALID_PHOTO_URL,
      quantity_total: 2,
      quantity_available: 2,
      quantity_quarantined: 0,
      donor_id: TEST_STUDENT_WITH_NAME.userId,
      status: "published",
      location_label: "Rak Uji Gedung A",
    });
  });

  it("inserts published item with exact schema values and returns 201 with private no-store", async () => {
    const response = await POST(
      makeDonationRequest(validPayload({ quantity: 100 })),
    );
    const json = await response.json();

    expect(response.status).toBe(201);
    expect(response.headers.get("cache-control")).toBe("private, no-store");
    expect(mockItemInsert).toHaveBeenCalledWith({
      name: "Kabel HDMI Uji",
      category: "Elektronik & Kabel",
      description: "Panjang 2 meter",
      condition: "Baik / Layak Pakai",
      photo_url: VALID_PHOTO_URL,
      quantity_total: 100,
      quantity_available: 100,
      quantity_quarantined: 0,
      donor_id: TEST_STUDENT_WITH_NAME.userId,
      status: "published",
      location_label: "Rak Uji Gedung A",
    });
    expect(json).toEqual({ item: CREATED_ITEM_ROW });
  });

  it("returns 503 for PGRST205 missing table error and 500 for unexpected database errors", async () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});

    mockItemInsertSingle.mockResolvedValueOnce({
      data: null,
      error: { code: "PGRST205", message: "table not found" },
    });
    const missingTableRes = await POST(makeDonationRequest(validPayload()));
    expect(missingTableRes.status).toBe(503);
    expect((await missingTableRes.json()).error).toContain("migrasi");

    mockItemInsertSingle.mockResolvedValueOnce({
      data: null,
      error: { code: "23514", message: "constraint failed" },
    });
    const genericErrorRes = await POST(makeDonationRequest(validPayload()));
    expect(genericErrorRes.status).toBe(500);

    const logged = errorSpy.mock.calls.flat().join(" ");
    expect(logged).not.toContain(TEST_STUDENT_WITH_NAME.email);
    expect(logged).not.toContain(TEST_STUDENT_WITH_NAME.profile.full_name);
  });
});
