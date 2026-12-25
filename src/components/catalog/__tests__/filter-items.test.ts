import { describe, expect, it } from "vitest";
import type { Item } from "@/types/database";
import {
  buildStockSnapshotMap,
  countAvailableItems,
  filterCatalogItems,
  isSafeHttpImageUrl,
  isSupabaseStorageImageUrl,
} from "../filter-items";

const FIXTURE_ITEMS: Item[] = [
  {
    id: "item-1",
    name: "Kabel HDMI 2m",
    category: "Elektronik & Kabel",
    description: "Mendukung tampilan presentasi kelas",
    condition: "Baik / Layak Pakai",
    photo_url: "https://example.supabase.co/storage/v1/object/public/item-photos/a.webp",
    quantity_total: 2,
    quantity_available: 0,
    quantity_quarantined: 0,
    donor_id: null,
    status: "published",
    location_label: "Rak Utama",
    locker_slot_code: "A-01",
    created_at: "2026-12-20T01:00:00.000Z",
  },
  {
    id: "item-2",
    name: "Kalkulator Ilmiah",
    category: "Alat Tulis & Kuliah",
    description: "Cocok untuk ujian teknik dan statistika",
    condition: "Baru",
    photo_url: null,
    quantity_total: 3,
    quantity_available: 2,
    quantity_quarantined: 0,
    donor_id: null,
    status: "published",
    location_label: "Rak Utama",
    locker_slot_code: null,
    created_at: "2026-12-21T01:00:00.000Z",
  },
  {
    id: "item-3",
    name: "Payung Lipat",
    category: "Perlengkapan Harian",
    description: "Ukuran ringkas untuk tas kuliah",
    condition: "Cukup Baik",
    photo_url: "https://cdn.example.org/umbrella.jpg",
    quantity_total: 1,
    quantity_available: 1,
    quantity_quarantined: 0,
    donor_id: null,
    status: "published",
    location_label: "Rak Samping",
    locker_slot_code: "B-03",
    created_at: "2026-12-22T01:00:00.000Z",
  },
];

describe("filterCatalogItems", () => {
  it("places available items ahead of unavailable items while preserving relative order", () => {
    const result = filterCatalogItems(FIXTURE_ITEMS, {
      searchQuery: "",
      selectedCategory: "Semua",
      onlyAvailable: false,
    });

    expect(result.map((item) => item.id)).toEqual(["item-2", "item-3", "item-1"]);
  });

  it("matches query case-insensitively across name, category, description, and location", () => {
    expect(
      filterCatalogItems(FIXTURE_ITEMS, {
        searchQuery: "  PRESENTASI ",
        selectedCategory: "Semua",
        onlyAvailable: false,
      }).map((item) => item.id),
    ).toEqual(["item-1"]);

    expect(
      filterCatalogItems(FIXTURE_ITEMS, {
        searchQuery: "rak samping",
        selectedCategory: "Semua",
        onlyAvailable: false,
      }).map((item) => item.id),
    ).toEqual(["item-3"]);

    expect(
      filterCatalogItems(FIXTURE_ITEMS, {
        searchQuery: "elektronik",
        selectedCategory: "Semua",
        onlyAvailable: false,
      }).map((item) => item.id),
    ).toEqual(["item-1"]);
  });

  it("filters by category and availability", () => {
    expect(
      filterCatalogItems(FIXTURE_ITEMS, {
        searchQuery: "",
        selectedCategory: "Elektronik & Kabel",
        onlyAvailable: true,
      }),
    ).toEqual([]);

    expect(
      filterCatalogItems(FIXTURE_ITEMS, {
        searchQuery: "",
        selectedCategory: "Alat Tulis & Kuliah",
        onlyAvailable: true,
      }).map((item) => item.id),
    ).toEqual(["item-2"]);
  });

  it("sorts available and unavailable buckets by stock_desc and name_asc while keeping available first", () => {
    expect(
      filterCatalogItems(FIXTURE_ITEMS, {
        searchQuery: "",
        selectedCategory: "Semua",
        onlyAvailable: false,
        sortBy: "stock_desc",
      }).map((item) => item.id),
    ).toEqual(["item-2", "item-3", "item-1"]);

    expect(
      filterCatalogItems(FIXTURE_ITEMS, {
        searchQuery: "",
        selectedCategory: "Semua",
        onlyAvailable: false,
        sortBy: "name_asc",
      }).map((item) => item.id),
    ).toEqual(["item-2", "item-3", "item-1"]);
  });
});

describe("countAvailableItems", () => {
  it("counts published entries with quantity_available greater than zero", () => {
    expect(countAvailableItems(FIXTURE_ITEMS)).toBe(2);
    expect(countAvailableItems([])).toBe(0);
  });
});

describe("image url helpers", () => {
  it("accepts only safe http/https URLs", () => {
    expect(isSafeHttpImageUrl("https://example.org/photo.jpg")).toBe(true);
    expect(isSafeHttpImageUrl("http://example.org/photo.jpg")).toBe(true);
    expect(isSafeHttpImageUrl(null)).toBe(false);
    expect(isSafeHttpImageUrl("")).toBe(false);
    expect(isSafeHttpImageUrl("javascript:alert(1)")).toBe(false);
    expect(isSafeHttpImageUrl("data:image/png;base64,abc")).toBe(false);
    expect(isSafeHttpImageUrl("/relative/path.png")).toBe(false);
  });

  it("identifies Supabase public storage URLs matching next.config remotePatterns", () => {
    expect(
      isSupabaseStorageImageUrl(
        "https://abcxyz.supabase.co/storage/v1/object/public/item-photos/test.webp",
      ),
    ).toBe(true);
    expect(
      isSupabaseStorageImageUrl(
        "http://abcxyz.supabase.co/storage/v1/object/public/item-photos/test.webp",
      ),
    ).toBe(false);
    expect(
      isSupabaseStorageImageUrl("https://supabase.co/storage/v1/object/public/a.webp"),
    ).toBe(false);
    expect(
      isSupabaseStorageImageUrl("https://cdn.example.org/storage/v1/object/public/a.webp"),
    ).toBe(false);
    expect(
      isSupabaseStorageImageUrl("https://abcxyz.supabase.co/rest/v1/items"),
    ).toBe(false);
  });
});

describe("buildStockSnapshotMap", () => {
  it("maps items by id for CartProvider.syncStock", () => {
    const map = buildStockSnapshotMap([FIXTURE_ITEMS[1]]);
    expect(map).toEqual({
      "item-2": {
        quantityAvailable: 2,
        name: "Kalkulator Ilmiah",
        category: "Alat Tulis & Kuliah",
        photoUrl: null,
      },
    });
  });
});
