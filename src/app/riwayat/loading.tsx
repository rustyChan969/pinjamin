import { Skeleton } from "@/components/ui/skeleton";

const SKELETON_ROWS = [1, 2, 3] as const;

export default function HistoryLoading() {
  return (
    <div
      role="status"
      aria-live="polite"
      aria-busy="true"
      className="mx-auto max-w-2xl space-y-5"
    >
      <p className="sr-only">Memuat riwayat transaksi...</p>

      <div className="space-y-2">
        <Skeleton className="h-8 w-36 rounded-lg" />
        <Skeleton className="h-4 w-72 max-w-full rounded-md" />
      </div>

      <div className="grid grid-cols-3 gap-1 rounded-2xl border border-border bg-surface p-1">
        <Skeleton className="h-11 rounded-xl" />
        <Skeleton className="h-11 rounded-xl" />
        <Skeleton className="h-11 rounded-xl" />
      </div>

      <div className="space-y-2.5">
        <Skeleton className="h-5 w-40 rounded-md" />
        <div className="space-y-2 rounded-2xl border border-border bg-surface p-3">
          {SKELETON_ROWS.map((key) => (
            <div key={key} className="flex items-start gap-3 px-2 py-2.5">
              <Skeleton className="size-10 shrink-0 rounded-full" />
              <div className="flex-1 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <Skeleton className="h-4 w-28 rounded-md" />
                  <Skeleton className="h-5 w-16 rounded-full" />
                </div>
                <Skeleton className="h-4 w-3/4 rounded-md" />
                <Skeleton className="h-3.5 w-1/2 rounded-md" />
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
