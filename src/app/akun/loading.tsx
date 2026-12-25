import { Skeleton } from "@/components/ui/skeleton";

export default function AccountLoading() {
  return (
    <div
      role="status"
      aria-live="polite"
      aria-busy="true"
      className="mx-auto max-w-2xl space-y-6"
    >
      <p className="sr-only">Memuat halaman akun...</p>

      {/* Skeleton Campus Pass */}
      <div className="space-y-5 rounded-3xl bg-primary/12 p-5 sm:p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="flex items-center gap-3.5">
            <Skeleton className="size-14 shrink-0 rounded-2xl bg-primary/20" />
            <div className="space-y-2">
              <Skeleton className="h-6 w-40 rounded-md bg-primary/20" />
              <Skeleton className="h-4 w-52 max-w-full rounded-md bg-primary/15" />
            </div>
          </div>
          <Skeleton className="h-11 w-24 rounded-xl bg-primary/20" />
        </div>

        <div className="space-y-2.5 border-t border-primary/15 pt-4">
          <div className="flex items-center justify-between gap-2">
            <Skeleton className="h-3.5 w-32 rounded-md bg-primary/15" />
            <Skeleton className="h-5 w-16 rounded-md bg-primary/20" />
          </div>
          <Skeleton className="h-2.5 w-full rounded-full bg-primary/20" />
          <Skeleton className="h-3.5 w-48 rounded-md bg-primary/15" />
        </div>
      </div>

      {/* Skeleton Data Profil */}
      <div className="space-y-2.5">
        <Skeleton className="h-5 w-24 rounded-md" />
        <div className="space-y-3 rounded-2xl border border-border bg-surface p-4 sm:p-5">
          <Skeleton className="h-4 w-28 rounded-md" />
          <div className="flex flex-col gap-2.5 sm:flex-row">
            <Skeleton className="h-11 flex-1 rounded-xl" />
            <Skeleton className="h-11 w-full rounded-xl sm:w-32" />
          </div>
          <Skeleton className="h-3.5 w-64 max-w-full rounded-md" />
        </div>
      </div>

      {/* Skeleton Bantuan & Lokasi Rak */}
      <div className="space-y-2.5">
        <Skeleton className="h-5 w-40 rounded-md" />
        <div className="space-y-4 rounded-2xl border border-border bg-surface p-4 sm:p-5">
          <Skeleton className="h-10 w-full rounded-xl" />
          <Skeleton className="h-12 w-full rounded-xl" />
          <Skeleton className="h-11 w-36 rounded-xl" />
        </div>
      </div>
    </div>
  );
}
