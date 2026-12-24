import { AppShell } from "@/components/layout/AppShell";
import { Skeleton } from "@/components/ui/skeleton";

export default function AccountLoading() {
  return (
    <AppShell>
      <div
        role="status"
        aria-live="polite"
        aria-busy="true"
        className="mx-auto max-w-2xl space-y-5"
      >
        <p className="sr-only">Memuat halaman akun...</p>

        <div className="space-y-5 rounded-2xl border border-border bg-surface p-5 sm:p-6">
          <div className="flex items-center gap-3.5">
            <Skeleton className="size-12 shrink-0 rounded-2xl" />
            <div className="flex-1 space-y-2">
              <Skeleton className="h-6 w-44 max-w-full rounded-md" />
              <Skeleton className="h-4 w-56 max-w-full rounded-md" />
              <Skeleton className="h-3.5 w-28 rounded-md" />
            </div>
          </div>

          <div className="space-y-2 border-t border-border pt-4">
            <Skeleton className="h-4 w-40 rounded-md" />
            <Skeleton className="h-2 w-full rounded-full" />
          </div>

          <div className="space-y-2 border-t border-border pt-4">
            <Skeleton className="h-4 w-28 rounded-md" />
            <Skeleton className="h-11 w-full rounded-xl" />
          </div>
        </div>

        <div className="space-y-3 rounded-2xl border border-border bg-surface p-5 sm:p-6">
          <Skeleton className="h-5 w-48 rounded-md" />
          <Skeleton className="h-16 w-full rounded-xl" />
        </div>

        <div className="space-y-3 rounded-2xl border border-border bg-surface p-5 sm:p-6">
          <Skeleton className="h-5 w-36 rounded-md" />
          <Skeleton className="h-16 w-full rounded-xl" />
        </div>
      </div>
    </AppShell>
  );
}
