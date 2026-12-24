"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  LayoutGrid,
  PackageCheck,
  PackagePlus,
  UserRound,
} from "lucide-react";
import { cn } from "@/lib/utils";

interface BottomNavProps {
  activeLoansCount?: number;
  hasOverdue?: boolean;
}

const NAV_TABS = [
  { href: "/", label: "Katalog", Icon: LayoutGrid },
  { href: "/kembalikan", label: "Kembalikan", Icon: PackageCheck },
  { href: "/donasi", label: "Donasi", Icon: PackagePlus },
  { href: "/akun", label: "Akun", Icon: UserRound },
] as const;

export function BottomNav({
  activeLoansCount = 0,
  hasOverdue = false,
}: BottomNavProps) {
  const pathname = usePathname();
  const badgeLabel = activeLoansCount > 9 ? "9+" : String(activeLoansCount);

  return (
    <nav
      aria-label="Navigasi utama"
      className="fixed inset-x-0 bottom-0 z-30 border-t border-border bg-surface pb-[env(safe-area-inset-bottom)] lg:hidden"
    >
      <div className="mx-auto grid h-[66px] max-w-lg grid-cols-4">
        {NAV_TABS.map(({ href, label, Icon }) => {
          const isActive =
            href === "/" ? pathname === "/" : pathname.startsWith(href);
          const showBadge = href === "/kembalikan" && activeLoansCount > 0;

          return (
            <Link
              key={href}
              href={href}
              aria-current={isActive ? "page" : undefined}
              className={cn(
                "relative flex min-h-[44px] flex-col items-center justify-center gap-1 px-1 text-xs transition-colors",
                isActive
                  ? "font-bold text-primary"
                  : "font-medium text-ink-secondary hover:text-ink-primary",
              )}
            >
              {isActive && (
                <span
                  aria-hidden="true"
                  className="absolute top-0 h-[3px] w-10 rounded-b-full bg-primary"
                />
              )}
              <span className="relative inline-flex items-center justify-center">
                <Icon
                  aria-hidden="true"
                  className="size-5"
                  strokeWidth={isActive ? 2.4 : 1.8}
                />
                {showBadge && (
                  <>
                    <span
                      aria-hidden="true"
                      className={cn(
                        "absolute -right-2.5 -top-1.5 inline-flex min-w-[18px] items-center justify-center rounded-full px-1 py-0.5 text-[10px] font-bold leading-none tabular-nums text-primary-foreground ring-2 ring-surface",
                        hasOverdue ? "bg-status-danger-text" : "bg-primary",
                      )}
                    >
                      {badgeLabel}
                    </span>
                    <span className="sr-only">
                      {`, ${activeLoansCount} pinjaman aktif${hasOverdue ? ", ada yang terlambat" : ""}`}
                    </span>
                  </>
                )}
              </span>
              <span className="leading-none">{label}</span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
