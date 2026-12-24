import { describe, expect, it } from "vitest";
import { parseRpcError } from "@/types/database";

describe("parseRpcError", () => {
  it("maps UNAUTHORIZED_DOMAIN", () => {
    const parsed = parseRpcError({ message: "UNAUTHORIZED_DOMAIN" });
    expect(parsed.code).toBe("UNAUTHORIZED_DOMAIN");
    expect(parsed.message).toContain("@student.ums.ac.id");
    expect(parsed.message).not.toContain("—");
  });

  it("maps OVERDUE_BLOCKED", () => {
    const parsed = parseRpcError({ message: "OVERDUE_BLOCKED" });
    expect(parsed.code).toBe("OVERDUE_BLOCKED");
    expect(parsed.message.length).toBeGreaterThan(0);
    expect(parsed.message).not.toContain("—");
  });

  it("maps QUOTA_EXCEEDED", () => {
    const parsed = parseRpcError({ message: "QUOTA_EXCEEDED" });
    expect(parsed.code).toBe("QUOTA_EXCEEDED");
    expect(parsed.message).toContain("3 unit");
  });

  it("maps INVALID_DUE_DATE", () => {
    const parsed = parseRpcError({ message: "INVALID_DUE_DATE" });
    expect(parsed.code).toBe("INVALID_DUE_DATE");
    expect(parsed.message).toContain("3 hari");
  });

  it("maps INSUFFICIENT_STOCK with item name including colons", () => {
    const parsed = parseRpcError({
      message: "INSUFFICIENT_STOCK:Charger USB-C: 65W",
    });
    expect(parsed.code).toBe("INSUFFICIENT_STOCK");
    expect(parsed.itemName).toBe("Charger USB-C: 65W");
    expect(parsed.message).toContain("Charger USB-C: 65W");
  });

  it("maps INSUFFICIENT_STOCK with empty item suffix safely", () => {
    const parsed = parseRpcError({ message: "INSUFFICIENT_STOCK:" });
    expect(parsed.code).toBe("INSUFFICIENT_STOCK");
    expect(parsed.itemName).toBeUndefined();
    expect(parsed.message.length).toBeGreaterThan(0);
  });

  it("maps FULL_NAME_REQUIRED", () => {
    const parsed = parseRpcError({ message: "FULL_NAME_REQUIRED" });
    expect(parsed.code).toBe("FULL_NAME_REQUIRED");
    expect(parsed.message.length).toBeGreaterThan(0);
  });

  it("maps LOAN_NOT_FOUND", () => {
    const parsed = parseRpcError({ message: "LOAN_NOT_FOUND" });
    expect(parsed.code).toBe("LOAN_NOT_FOUND");
    expect(parsed.message.length).toBeGreaterThan(0);
  });

  it("maps CANCEL_WINDOW_EXPIRED", () => {
    const parsed = parseRpcError({ message: "CANCEL_WINDOW_EXPIRED" });
    expect(parsed.code).toBe("CANCEL_WINDOW_EXPIRED");
    expect(parsed.message).toContain("15 menit");
  });

  it("maps LOAN_ALREADY_RETURNED", () => {
    const parsed = parseRpcError({ message: "LOAN_ALREADY_RETURNED" });
    expect(parsed.code).toBe("LOAN_ALREADY_RETURNED");
    expect(parsed.message.length).toBeGreaterThan(0);
  });

  it("maps LOAN_ALREADY_CANCELLED", () => {
    const parsed = parseRpcError({ message: "LOAN_ALREADY_CANCELLED" });
    expect(parsed.code).toBe("LOAN_ALREADY_CANCELLED");
    expect(parsed.message.length).toBeGreaterThan(0);
  });

  it("maps INVALID_RETURN_NOTES", () => {
    const parsed = parseRpcError({ message: "INVALID_RETURN_NOTES" });
    expect(parsed.code).toBe("INVALID_RETURN_NOTES");
    expect(parsed.message.length).toBeGreaterThan(0);
  });

  it("maps ITEM_NOT_FOUND with item name", () => {
    const parsed = parseRpcError({ message: "ITEM_NOT_FOUND:Payung Lipat" });
    expect(parsed.code).toBe("ITEM_NOT_FOUND");
    expect(parsed.itemName).toBe("Payung Lipat");
    expect(parsed.message).toContain("Payung Lipat");
  });

  it("maps INVALID_ITEMS, INVALID_RETURN_ITEMS, and LOAN_ITEM_NOT_FOUND", () => {
    expect(parseRpcError({ message: "INVALID_ITEMS" }).code).toBe("INVALID_ITEMS");
    expect(parseRpcError({ message: "INVALID_RETURN_ITEMS" }).code).toBe(
      "INVALID_RETURN_ITEMS",
    );
    expect(parseRpcError({ message: "LOAN_ITEM_NOT_FOUND" }).code).toBe(
      "LOAN_ITEM_NOT_FOUND",
    );
  });

  it("handles surrounding whitespace and falls back cleanly for unknown or missing errors", () => {
    expect(parseRpcError({ message: "  OVERDUE_BLOCKED  " }).code).toBe(
      "OVERDUE_BLOCKED",
    );

    const unknown = parseRpcError({ message: "SOME_UNEXPECTED_ERROR" });
    expect(unknown.code).toBe("UNKNOWN_ERROR");
    expect(unknown.rawMessage).toBe("SOME_UNEXPECTED_ERROR");
    expect(unknown.message).not.toContain("—");

    expect(parseRpcError(null).code).toBe("UNKNOWN_ERROR");
    expect(parseRpcError(undefined).code).toBe("UNKNOWN_ERROR");
    expect(parseRpcError({}).code).toBe("UNKNOWN_ERROR");
  });
});
