import Link from "next/link";
import { AccountIcon } from "@/components/icons";

export function AccountGuestCard() {
  return (
    <section
      aria-labelledby="account-guest-heading"
      className="rounded-3xl border border-border bg-surface p-5 sm:p-6"
    >
      <div className="flex items-start gap-3.5">
        <span
          aria-hidden="true"
          className="inline-flex size-12 shrink-0 items-center justify-center rounded-2xl bg-blue-soft text-primary"
        >
          <AccountIcon active className="size-6" />
        </span>
        <div className="min-w-0 space-y-1">
          <h1
            id="account-guest-heading"
            className="font-heading text-xl font-bold tracking-tight text-ink-primary sm:text-2xl"
          >
            Masuk ke akun pinjam.in
          </h1>
          <p className="text-sm leading-relaxed text-ink-secondary">
            Pantau kuota pinjaman aktif, catatan riwayat, dan profil mahasiswa
            kamu setelah masuk.
          </p>
        </div>
      </div>

      <div className="mt-5 flex flex-col gap-2.5 sm:flex-row">
        <Link
          href="/masuk?next=%2Fakun"
          className="inline-flex min-h-[48px] flex-1 items-center justify-center rounded-xl bg-primary px-5 text-sm font-semibold text-primary-foreground transition-colors hover:bg-blue-primary-hover"
        >
          Masuk ke pinjam.in
        </Link>
        <Link
          href="/"
          className="inline-flex min-h-[48px] items-center justify-center rounded-xl border border-border-strong bg-surface px-5 text-sm font-semibold text-ink-primary transition-colors hover:bg-surface-subtle"
        >
          Lihat katalog
        </Link>
      </div>
    </section>
  );
}
