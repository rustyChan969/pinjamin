import { revalidateTag, unstable_cache } from "next/cache";
import { createPublicSupabaseClient } from "@/lib/supabase/server";
import type { Item } from "@/types/database";

export const CATALOG_CACHE_TAG = "catalog";

class CatalogQueryError extends Error {
  readonly code?: string;

  constructor(message: string, code?: string) {
    super(message);
    this.name = "CatalogQueryError";
    this.code = code;
  }
}

const fetchPublishedCatalogItemsCached = unstable_cache(
  async (): Promise<Item[]> => {
    const supabase = createPublicSupabaseClient();
    const { data, error } = await supabase
      .from("items")
      .select(
        "id, name, category, description, condition, photo_url, quantity_total, quantity_available, quantity_quarantined, donor_id, status, location_label, locker_slot_code, created_at",
      )
      .eq("status", "published")
      .order("created_at", { ascending: false });

    if (error) {
      throw new CatalogQueryError(error.message, error.code);
    }

    return (data ?? []) as Item[];
  },
  ["published-catalog-items"],
  {
    tags: [CATALOG_CACHE_TAG],
    revalidate: 60,
  },
);

export async function getPublishedCatalogItems(): Promise<{
  items: Item[];
  errorCode?: string;
  errorMessage?: string;
}> {
  try {
    const items = await fetchPublishedCatalogItemsCached();
    return { items };
  } catch (error) {
    if (error instanceof CatalogQueryError) {
      return {
        items: [],
        errorCode: error.code,
        errorMessage: error.message,
      };
    }
    throw error;
  }
}

export function invalidateCatalogCache(): void {
  try {
    revalidateTag(CATALOG_CACHE_TAG, { expire: 0 });
  } catch {
    // No-op when invoked outside Next.js request/cache context (e.g. unit tests).
  }
}
