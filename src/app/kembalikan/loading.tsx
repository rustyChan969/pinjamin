import { AppShell } from "@/components/layout/AppShell";
import { Skeleton } from "@/components/ui/skeleton";

const SKELETON_LOAN_KEYS = [1, 2] as const;

export default function ReturnsLoading() {
  return (
    <AppShell>
      <div
        role="status"
        aria-live="polite"
        aria-busy="true"
        className="space-y-5"
      >
        <p className="sr-only">Memuat daftar pinjaman aktif...</p>

        <div className="space-y-2">
          <Skeleton className="h-8 w-52 rounded-lg" />
          <Skeleton className="h-4 w-72 max-w-full rounded-md" />
        </div>

        <div className="space-y-4">
          {SKELETON_LOAN_KEYS.map((key) => (
            <div
              key={key}
              className="rounded-2xl border border-border bg-surface p-4 sm:p-5"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="space-y-2">
                  <Skeleton className="h-5 w-28 rounded-md" />
                  <Skeleton className="h-4 w-48 rounded-md" />
                </div>
                <Skeleton className="h-7 w-32 rounded-full" />
              </div>

              <div className="mt-4 space-y-3 border-t border-border pt-4">
                <div className="flex items-center gap-3">
                  <Skeleton className="size-14 shrink-0 rounded-xl" />
                  <div className="flex-1 space-y-2">
                    <Skeleton className="h-4 w-44 max-w-full rounded-md" />
                    <Skeleton className="h-3.5 w-24 rounded-md" />
                  </div>
                </div>
              </div>

              <div className="mt-4 flex flex-wrap justify-end gap-2 border-t border-border pt-4">
                <Skeleton className="h-11 w-40 rounded-xl" />
                <Skeleton className="h-11 w-44 rounded-xl" />
              </div>
            </div>
          ))}
        </div>
      </div>
    </AppShell>
  );
}
