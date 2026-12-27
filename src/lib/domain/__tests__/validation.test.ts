import { describe, expect, it } from "vitest";
import {
  createLoanSchema,
  donateItemSchema,
  extractAutoNimFromEmail,
  extractNimFromEmail,
  isOwnedStoragePhotoUrl,
  isUmsStudentEmail,
  isValidEmail,
  isValidUmsNim,
  needsStudentNimCompletion,
  normalizeEmail,
  normalizeNim,
  otpRequestSchema,
  otpVerifySchema,
  returnItemsSchema,
  sanitizeNextPath,
  umsNimSchema,
} from "@/lib/domain/validation";

const ITEM_ID_1 = "11111111-1111-4111-8111-111111111111";
const ITEM_ID_2 = "22222222-2222-4222-8222-222222222222";
const LOAN_ID = "33333333-3333-4333-8333-333333333333";
const LOAN_ITEM_ID = "44444444-4444-4444-8444-444444444444";

describe("email normalization, UMS domain validation, and NIM extraction", () => {
  it("normalizes surrounding whitespace and uppercase characters", () => {
    expect(normalizeEmail("  L200250268@Student.UMS.ac.id ")).toBe(
      "l200250268@student.ums.ac.id",
    );
  });

  it("accepts valid UMS student email with whitespace and mixed case", () => {
    expect(isUmsStudentEmail("  L200250268@Student.UMS.ac.id ")).toBe(true);
  });

  it("extracts uppercase NIM from valid UMS student email", () => {
    expect(extractNimFromEmail("  L200250268@Student.UMS.ac.id ")).toBe("L200250268");
  });

  it("accepts general valid emails and rejects malformed emails in isValidEmail", () => {
    expect(isValidEmail("  User.Name@Gmail.com ")).toBe(true);
    expect(isValidEmail("l200250268@student.ums.ac.id")).toBe(true);
    expect(isValidEmail("not-an-email")).toBe(false);
    expect(isValidEmail("user@localhost")).toBe(false);
    expect(isValidEmail("@gmail.com")).toBe(false);
  });

  it("rejects non-UMS and malformed emails", () => {
    expect(isUmsStudentEmail("user@gmail.com")).toBe(false);
    expect(isUmsStudentEmail("user@student.ums.ac.id.evil.com")).toBe(false);
    expect(isUmsStudentEmail("@student.ums.ac.id")).toBe(false);
    expect(isUmsStudentEmail("user@ums.ac.id")).toBe(false);
    expect(() => extractNimFromEmail("user@gmail.com")).toThrow();
    expect(() => extractNimFromEmail("say22777@student.ums.ac.id")).toThrow();
  });

  it("validates 1-letter + 9-digit UMS NIM format and normalizes for storage", () => {
    expect(isValidUmsNim("L200250268")).toBe(true);
    expect(isValidUmsNim("  l200260001 ")).toBe(true);
    expect(isValidUmsNim("say22777")).toBe(false);
    expect(isValidUmsNim("1200250268")).toBe(false);
    expect(isValidUmsNim("L20025026")).toBe(false);
    expect(isValidUmsNim("L2002502689")).toBe(false);
    expect(isValidUmsNim("")).toBe(false);
    expect(normalizeNim("  L200260001 ")).toBe("l200260001");
  });

  it("auto-extracts NIM only for legacy 1-letter + 9-digit UMS prefixes", () => {
    expect(extractAutoNimFromEmail("  L200250268@Student.UMS.ac.id ")).toBe(
      "L200250268",
    );
    expect(extractAutoNimFromEmail("say22777@student.ums.ac.id")).toBeNull();
    expect(extractAutoNimFromEmail("user@gmail.com")).toBeNull();
  });

  it("detects when UMS student accounts need post-OTP NIM completion", () => {
    expect(needsStudentNimCompletion("say22777@student.ums.ac.id", "")).toBe(
      true,
    );
    expect(
      needsStudentNimCompletion("say22777@student.ums.ac.id", "say22777"),
    ).toBe(true);
    expect(
      needsStudentNimCompletion("l200250268@student.ums.ac.id", "l200250268"),
    ).toBe(false);
    expect(needsStudentNimCompletion("user@gmail.com", "")).toBe(false);
  });

  it("validates and normalizes student NIM via umsNimSchema", () => {
    const valid = umsNimSchema.safeParse("  L200260001 ");
    expect(valid.success).toBe(true);
    if (valid.success) {
      expect(valid.data).toBe("l200260001");
    }

    const invalid = umsNimSchema.safeParse("say22777");
    expect(invalid.success).toBe(false);
    if (!invalid.success) {
      expect(invalid.error.issues[0]?.message).toContain("L200260001");
    }
  });
});

describe("sanitizeNextPath", () => {
  it("preserves safe single-slash internal paths and query strings", () => {
    expect(sanitizeNextPath("/kembalikan")).toBe("/kembalikan");
    expect(sanitizeNextPath("/kembalikan?tab=1")).toBe("/kembalikan?tab=1");
    expect(sanitizeNextPath("/donasi?step=preview")).toBe("/donasi?step=preview");
  });

  it("blocks protocol-relative, absolute, backslash, control-char, and empty targets", () => {
    expect(sanitizeNextPath("//evil.com")).toBe("/");
    expect(sanitizeNextPath("https://evil.com")).toBe("/");
    expect(sanitizeNextPath("/\\evil.com")).toBe("/");
    expect(sanitizeNextPath("/\t/evil.com")).toBe("/");
    expect(sanitizeNextPath("/\u0000/evil.com")).toBe("/");
    expect(sanitizeNextPath("javascript:alert(1)")).toBe("/");
    expect(sanitizeNextPath("")).toBe("/");
    expect(sanitizeNextPath(null)).toBe("/");
    expect(sanitizeNextPath(undefined)).toBe("/");
  });
});

describe("otp schemas", () => {
  it("accepts and normalizes Gmail and campus emails in otpRequestSchema", () => {
    const campusResult = otpRequestSchema.safeParse({
      email: "  L200250268@Student.UMS.ac.id ",
    });
    expect(campusResult.success).toBe(true);
    if (campusResult.success) {
      expect(campusResult.data.email).toBe("l200250268@student.ums.ac.id");
    }

    const gmailResult = otpRequestSchema.safeParse({
      email: "  User.Test@Gmail.com ",
    });
    expect(gmailResult.success).toBe(true);
    if (gmailResult.success) {
      expect(gmailResult.data.email).toBe("user.test@gmail.com");
    }
  });

  it("rejects malformed email in otpRequestSchema", () => {
    expect(otpRequestSchema.safeParse({ email: "bukan-email" }).success).toBe(
      false,
    );
    expect(otpRequestSchema.safeParse({ email: "user@localhost" }).success).toBe(
      false,
    );
  });

  it("validates 6-digit numeric OTP in otpVerifySchema", () => {
    expect(
      otpVerifySchema.safeParse({ email: "l200250268@student.ums.ac.id", token: "123456" }).success,
    ).toBe(true);
    expect(
      otpVerifySchema.safeParse({ email: "l200250268@student.ums.ac.id", token: "12345" }).success,
    ).toBe(false);
    expect(
      otpVerifySchema.safeParse({ email: "l200250268@student.ums.ac.id", token: "12a456" }).success,
    ).toBe(false);
  });
});

describe("createLoanSchema", () => {
  it("accepts valid loan request up to 3 total units", () => {
    const result = createLoanSchema.safeParse({
      items: [
        { itemId: ITEM_ID_1, quantity: 2 },
        { itemId: ITEM_ID_2, quantity: 1 },
      ],
      dueDate: "2026-12-27",
      notes: "Untuk praktikum",
    });
    expect(result.success).toBe(true);
  });

  it("rejects combined quantities exceeding 3 units", () => {
    const result = createLoanSchema.safeParse({
      items: [
        { itemId: ITEM_ID_1, quantity: 2 },
        { itemId: ITEM_ID_2, quantity: 2 },
      ],
      dueDate: "2026-12-27",
    });
    expect(result.success).toBe(false);
  });

  it("rejects duplicate itemId entries in one request", () => {
    const result = createLoanSchema.safeParse({
      items: [
        { itemId: ITEM_ID_1, quantity: 1 },
        { itemId: ITEM_ID_1, quantity: 1 },
      ],
      dueDate: "2026-12-27",
    });
    expect(result.success).toBe(false);
  });

  it("rejects invalid calendar dates for dueDate", () => {
    const result = createLoanSchema.safeParse({
      items: [{ itemId: ITEM_ID_1, quantity: 1 }],
      dueDate: "2026-02-30",
    });
    expect(result.success).toBe(false);
  });
});

describe("returnItemsSchema", () => {
  it("rejects damaged condition with blank or whitespace notes", () => {
    expect(
      returnItemsSchema.safeParse({
        loanId: LOAN_ID,
        returns: [{ loanItemId: LOAN_ITEM_ID, condition: "damaged", notes: "" }],
      }).success,
    ).toBe(false);

    expect(
      returnItemsSchema.safeParse({
        loanId: LOAN_ID,
        returns: [{ loanItemId: LOAN_ITEM_ID, condition: "damaged", notes: "   " }],
      }).success,
    ).toBe(false);
  });

  it("accepts damaged condition with non-empty notes and good condition without notes", () => {
    expect(
      returnItemsSchema.safeParse({
        loanId: LOAN_ID,
        returns: [
          { loanItemId: LOAN_ITEM_ID, condition: "damaged", notes: "Kabel putus di ujung" },
        ],
      }).success,
    ).toBe(true);

    expect(
      returnItemsSchema.safeParse({
        loanId: LOAN_ID,
        returns: [{ loanItemId: LOAN_ITEM_ID, condition: "good" }],
      }).success,
    ).toBe(true);
  });

  it("rejects non-http photoUrl schemes", () => {
    const result = returnItemsSchema.safeParse({
      loanId: LOAN_ID,
      returns: [
        {
          loanItemId: LOAN_ITEM_ID,
          condition: "good",
          photoUrl: "javascript:alert(1)",
        },
      ],
    });
    expect(result.success).toBe(false);
  });
});

describe("donateItemSchema", () => {
  it("rejects empty or invalid photoUrl", () => {
    expect(
      donateItemSchema.safeParse({
        photoUrl: "",
        name: "Charger Type-C",
        category: "Elektronik & Kabel",
        quantity: 1,
        condition: "Baik / Layak Pakai",
      }).success,
    ).toBe(false);

    expect(
      donateItemSchema.safeParse({
        photoUrl: "ftp://example.com/photo.webp",
        name: "Charger Type-C",
        category: "Elektronik & Kabel",
        quantity: 1,
        condition: "Baik / Layak Pakai",
      }).success,
    ).toBe(false);

    expect(
      donateItemSchema.safeParse({
        photoUrl: "https://example.com/a b.webp",
        name: "Charger Type-C",
        category: "Elektronik & Kabel",
        quantity: 1,
        condition: "Baik / Layak Pakai",
      }).success,
    ).toBe(false);

    expect(
      donateItemSchema.safeParse({
        photoUrl: "https://example.com/a\tb.webp",
        name: "Charger Type-C",
        category: "Elektronik & Kabel",
        quantity: 1,
        condition: "Baik / Layak Pakai",
      }).success,
    ).toBe(false);

    expect(
      donateItemSchema.safeParse({
        photoUrl: "https://example.com/a\u0000b.webp",
        name: "Charger Type-C",
        category: "Elektronik & Kabel",
        quantity: 1,
        condition: "Baik / Layak Pakai",
      }).success,
    ).toBe(false);

    expect(
      donateItemSchema.safeParse({
        photoUrl: `https://example.com/${"a".repeat(2040)}.webp`,
        name: "Charger Type-C",
        category: "Elektronik & Kabel",
        quantity: 1,
        condition: "Baik / Layak Pakai",
      }).success,
    ).toBe(false);
  });

  it("accepts valid donation payload and defaults quantity to 1", () => {
    const result = donateItemSchema.safeParse({
      photoUrl: "https://example.com/photo.webp",
      name: "Charger Type-C",
      category: "Elektronik & Kabel",
      condition: "Baru",
      description: "Panjang kabel 1 meter",
    });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.quantity).toBe(1);
    }
  });

  it("accepts quantity 100 and rejects quantity 101 or 0", () => {
    const validMax = donateItemSchema.safeParse({
      photoUrl: "https://example.com/photo.webp",
      name: "Pulpen Biru",
      category: "Alat Tulis & Kuliah",
      quantity: 100,
      condition: "Baru",
    });
    expect(validMax.success).toBe(true);

    const overMax = donateItemSchema.safeParse({
      photoUrl: "https://example.com/photo.webp",
      name: "Pulpen Biru",
      category: "Alat Tulis & Kuliah",
      quantity: 101,
      condition: "Baru",
    });
    expect(overMax.success).toBe(false);
    if (!overMax.success) {
      expect(overMax.error.issues[0]?.message).toBe("Jumlah unit maksimal 100.");
    }

    const zeroQty = donateItemSchema.safeParse({
      photoUrl: "https://example.com/photo.webp",
      name: "Pulpen Biru",
      category: "Alat Tulis & Kuliah",
      quantity: 0,
      condition: "Baru",
    });
    expect(zeroQty.success).toBe(false);
  });
});

describe("isOwnedStoragePhotoUrl", () => {
  const SUPABASE_URL = "https://example.supabase.co";
  const OWNER_ID = "00000000-0000-4000-8000-0000000000aa";
  const OTHER_ID = "00000000-0000-4000-8000-0000000000bb";

  it("accepts valid item and return photo URLs owned by the user", () => {
    expect(
      isOwnedStoragePhotoUrl(
        `${SUPABASE_URL}/storage/v1/object/public/item-photos/${OWNER_ID}/items/123-kabel.webp`,
        SUPABASE_URL,
        OWNER_ID,
      ),
    ).toBe(true);

    expect(
      isOwnedStoragePhotoUrl(
        `${SUPABASE_URL}/storage/v1/object/public/item-photos/${OWNER_ID}/returns/loan-1/bukti.jpg`,
        `${SUPABASE_URL}/`,
        OWNER_ID,
      ),
    ).toBe(true);
  });

  it("supports local http Supabase origins with exact port matching", () => {
    const localUrl = "http://127.0.0.1:54321";
    expect(
      isOwnedStoragePhotoUrl(
        `${localUrl}/storage/v1/object/public/item-photos/${OWNER_ID}/items/a.png`,
        localUrl,
        OWNER_ID,
      ),
    ).toBe(true);
    expect(
      isOwnedStoragePhotoUrl(
        `http://127.0.0.1:9999/storage/v1/object/public/item-photos/${OWNER_ID}/items/a.png`,
        localUrl,
        OWNER_ID,
      ),
    ).toBe(false);
  });

  it("rejects external origins, wrong buckets, other users, and prefix collisions", () => {
    expect(
      isOwnedStoragePhotoUrl("https://evil.example/pixel.png", SUPABASE_URL, OWNER_ID),
    ).toBe(false);
    expect(
      isOwnedStoragePhotoUrl(
        `http://example.supabase.co/storage/v1/object/public/item-photos/${OWNER_ID}/items/a.webp`,
        SUPABASE_URL,
        OWNER_ID,
      ),
    ).toBe(false);
    expect(
      isOwnedStoragePhotoUrl(
        `${SUPABASE_URL}/storage/v1/object/public/other-bucket/${OWNER_ID}/items/a.webp`,
        SUPABASE_URL,
        OWNER_ID,
      ),
    ).toBe(false);
    expect(
      isOwnedStoragePhotoUrl(
        `${SUPABASE_URL}/storage/v1/object/public/item-photos/${OTHER_ID}/items/a.webp`,
        SUPABASE_URL,
        OWNER_ID,
      ),
    ).toBe(false);
    expect(
      isOwnedStoragePhotoUrl(
        `${SUPABASE_URL}/storage/v1/object/public/item-photos/abcxyz/items/a.webp`,
        SUPABASE_URL,
        "abc",
      ),
    ).toBe(false);
    expect(
      isOwnedStoragePhotoUrl(
        `${SUPABASE_URL}/storage/v1/object/public/item-photos/${OWNER_ID}/`,
        SUPABASE_URL,
        OWNER_ID,
      ),
    ).toBe(false);
  });

  it("rejects traversal, encoded slashes/dots, query/hash, userinfo, and missing config", () => {
    expect(
      isOwnedStoragePhotoUrl(
        `${SUPABASE_URL}/storage/v1/object/public/item-photos/${OWNER_ID}/../${OTHER_ID}/a.webp`,
        SUPABASE_URL,
        OWNER_ID,
      ),
    ).toBe(false);
    expect(
      isOwnedStoragePhotoUrl(
        `${SUPABASE_URL}/storage/v1/object/public/item-photos/${OWNER_ID}/%2e%2e/${OTHER_ID}/a.webp`,
        SUPABASE_URL,
        OWNER_ID,
      ),
    ).toBe(false);
    expect(
      isOwnedStoragePhotoUrl(
        `${SUPABASE_URL}/storage/v1/object/public/item-photos/${OWNER_ID}/items%2fa.webp`,
        SUPABASE_URL,
        OWNER_ID,
      ),
    ).toBe(false);
    expect(
      isOwnedStoragePhotoUrl(
        `${SUPABASE_URL}/storage/v1/object/public/item-photos/${OWNER_ID}//items/a.webp`,
        SUPABASE_URL,
        OWNER_ID,
      ),
    ).toBe(false);
    expect(
      isOwnedStoragePhotoUrl(
        `${SUPABASE_URL}/storage/v1/object/public/item-photos/${OWNER_ID}/items/a.webp?redirect=evil`,
        SUPABASE_URL,
        OWNER_ID,
      ),
    ).toBe(false);
    expect(
      isOwnedStoragePhotoUrl(
        `${SUPABASE_URL}/storage/v1/object/public/item-photos/${OWNER_ID}/items/a.webp#frag`,
        SUPABASE_URL,
        OWNER_ID,
      ),
    ).toBe(false);
    expect(
      isOwnedStoragePhotoUrl(
        `https://user:pass@example.supabase.co/storage/v1/object/public/item-photos/${OWNER_ID}/items/a.webp`,
        SUPABASE_URL,
        OWNER_ID,
      ),
    ).toBe(false);
    expect(
      isOwnedStoragePhotoUrl(
        `${SUPABASE_URL}/storage/v1/object/public/item-photos/${OWNER_ID}/items/a.webp`,
        null,
        OWNER_ID,
      ),
    ).toBe(false);
    expect(
      isOwnedStoragePhotoUrl(
        `${SUPABASE_URL}/storage/v1/object/public/item-photos/${OWNER_ID}/items/a.webp`,
        SUPABASE_URL,
        "../bad",
      ),
    ).toBe(false);
  });
});
