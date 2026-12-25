import { Skeleton } from "@/components/ui/skeleton";

const SKELETON_CATEGORY_KEYS = [1, 2, 3, 4, 5] as const;
const SKELETON_CARD_KEYS = [1, 2, 3, 4, 5, 6, 7, 8] as const;

export default function CatalogLoading() {
  return (
    <div
      role="status"
      aria-live="polite"
      aria-busy="true"
      className="space-y-4"
    >
      <p className="sr-only">Memuat daftar barang di rak...</p>

      {/* Skeleton 1-Tap Category Strip */}
      <div className="-mx-4 grid grid-cols-5 border-b border-border px-2 pb-2 sm:mx-0 sm:flex sm:gap-2 sm:px-0">
        {SKELETON_CATEGORY_KEYS.map((key) => (
          <div
            key={key}
            className="flex min-h-[50px] flex-col items-center justify-center gap-1.5 px-1 sm:min-w-[82px]"
          >
            <Skeleton className="size-5 rounded-md" />
            <Skeleton className="h-3 w-12 rounded-sm" />
          </div>
        ))}
      </div>

      <div className="flex items-end justify-between gap-3">
        <div className="space-y-2">
          <Skeleton className="h-7 w-40 rounded-lg" />
          <Skeleton className="h-4 w-56 rounded-md" />
        </div>
        <Skeleton className="h-[54px] w-[102px] rounded-xl" />
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-3.5 lg:grid-cols-4">
        {SKELETON_CARD_KEYS.map((key) => (
          <div
            key={key}
            className="flex flex-col rounded-2xl border border-border bg-surface p-2.5"
          >
            <Skeleton className="aspect-[4/3] w-full rounded-xl" />
            <div className="mt-2.5 space-y-1.5 px-0.5">
              <Skeleton className="h-4 w-4/5 rounded-md" />
              <Skeleton className="h-3.5 w-3/5 rounded-md" />
            </div>
            <Skeleton className="mt-3 h-11 w-full rounded-xl" />
          </div>
        ))}
      </div>
    </div>
  );
}
