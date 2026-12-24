import { AppShell } from "@/components/layout/AppShell";
import { Skeleton } from "@/components/ui/skeleton";

export default function DonateLoading() {
  return (
    <AppShell>
      <div
        role="status"
        aria-live="polite"
        aria-busy="true"
        className="mx-auto max-w-2xl space-y-5"
      >
        <p className="sr-only">Memuat halaman donasi...</p>

        <div className="space-y-2">
          <Skeleton className="h-8 w-44 rounded-lg" />
          <Skeleton className="h-4 w-80 max-w-full rounded-md" />
        </div>

        <div className="space-y-6 rounded-2xl border border-border bg-surface p-4 sm:p-6">
          <div className="space-y-3">
            <Skeleton className="h-5 w-32 rounded-md" />
            <Skeleton className="h-44 w-full rounded-xl" />
          </div>

          <div className="space-y-4 border-t border-border pt-5">
            <Skeleton className="h-5 w-28 rounded-md" />
            <Skeleton className="h-11 w-full rounded-xl" />
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Skeleton className="h-11 w-full rounded-xl" />
              <Skeleton className="h-11 w-full rounded-xl" />
            </div>
            <Skeleton className="h-11 w-full rounded-xl" />
            <Skeleton className="h-24 w-full rounded-xl" />
          </div>

          <div className="flex justify-end gap-2.5 border-t border-border pt-5">
            <Skeleton className="h-11 w-24 rounded-xl" />
            <Skeleton className="h-11 w-36 rounded-xl" />
          </div>
        </div>
      </div>
    </AppShell>
  );
}
