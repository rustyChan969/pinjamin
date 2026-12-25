import type { StockUpdateEntry } from "@/lib/cart/cart-reducer";
import type { CategoryFilter } from "@/components/layout/CartProvider";
import type { Item } from "@/types/database";

export type CatalogSortMode = "newest" | "stock_desc" | "name_asc";

export interface CatalogFilterCriteria {
  searchQuery: string;
  selectedCategory: CategoryFilter;
  onlyAvailable: boolean;
  sortBy?: CatalogSortMode;
}

function sortBucket(items: Item[], sortBy: CatalogSortMode): Item[] {
  if (sortBy === "newest") {
    return items;
  }
  const copy = [...items];
  if (sortBy === "stock_desc") {
    copy.sort((a, b) => {
      if (b.quantity_available !== a.quantity_available) {
        return b.quantity_available - a.quantity_available;
      }
      return a.name.localeCompare(b.name, "id");
    });
    return copy;
  }
  copy.sort((a, b) => a.name.localeCompare(b.name, "id"));
  return copy;
}

export function filterCatalogItems(
  items: Item[],
  criteria: CatalogFilterCriteria,
): Item[] {
  const normalizedQuery = criteria.searchQuery.trim().toLowerCase();
  const sortBy = criteria.sortBy ?? "newest";

  const availableMatches: Item[] = [];
  const borrowedMatches: Item[] = [];

  for (const item of items) {
    if (
      criteria.selectedCategory !== "Semua" &&
      item.category !== criteria.selectedCategory
    ) {
      continue;
    }

    if (criteria.onlyAvailable && item.quantity_available <= 0) {
      continue;
    }

    if (normalizedQuery.length > 0) {
      const searchable = [
        item.name,
        item.category,
        item.description ?? "",
        item.location_label,
      ]
        .join(" ")
        .toLowerCase();

      if (!searchable.includes(normalizedQuery)) {
        continue;
      }
    }

    if (item.quantity_available > 0) {
      availableMatches.push(item);
    } else {
      borrowedMatches.push(item);
    }
  }

  return [
    ...sortBucket(availableMatches, sortBy),
    ...sortBucket(borrowedMatches, sortBy),
  ];
}

export function countAvailableItems(items: Item[]): number {
  let count = 0;
  for (const item of items) {
    if (item.quantity_available > 0) {
      count += 1;
    }
  }
  return count;
}

export function isSafeHttpImageUrl(url: string | null): url is string {
  if (!url) {
    return false;
  }
  try {
    const parsed = new URL(url.trim());
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}

export function isSupabaseStorageImageUrl(url: string): boolean {
  try {
    const parsed = new URL(url.trim());
    return (
      parsed.protocol === "https:" &&
      parsed.hostname.endsWith(".supabase.co") &&
      parsed.hostname.length > ".supabase.co".length &&
      parsed.pathname.startsWith("/storage/v1/object/public/")
    );
  } catch {
    return false;
  }
}

export function buildStockSnapshotMap(
  items: Item[],
): Record<string, StockUpdateEntry> {
  const stockById: Record<string, StockUpdateEntry> = {};
  for (const item of items) {
    stockById[item.id] = {
      quantityAvailable: item.quantity_available,
      name: item.name,
      category: item.category,
      photoUrl: item.photo_url,
    };
  }
  return stockById;
}
