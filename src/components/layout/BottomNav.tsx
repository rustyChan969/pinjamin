"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { m } from "motion/react";
import {
  AccountIcon,
  CatalogIcon,
  DonateIcon,
  ReturnIcon,
} from "@/components/icons";
import { useNavBadge } from "@/components/layout/NavBadgeProvider";
import { cn } from "@/lib/utils";

interface BottomNavProps {
  activeLoansCount?: number;
  hasOverdue?: boolean;
}

const NAV_TABS = [
  { href: "/", label: "Katalog", Icon: CatalogIcon },
  { href: "/kembalikan", label: "Kembalikan", Icon: ReturnIcon },
  { href: "/donasi", label: "Donasi", Icon: DonateIcon },
  { href: "/akun", label: "Akun", Icon: AccountIcon },
] as const;

export function BottomNav({
  activeLoansCount: propLoansCount,
  hasOverdue: propHasOverdue,
}: BottomNavProps) {
  const pathname = usePathname();
  const navBadge = useNavBadge();
  const activeLoansCount = propLoansCount ?? navBadge.activeLoansCount;
  const hasOverdue = propHasOverdue ?? navBadge.hasOverdue;
  const badgeLabel = activeLoansCount > 9 ? "9+" : String(activeLoansCount);

  return (
    <nav
      aria-label="Navigasi utama"
      className="fixed inset-x-0 bottom-0 z-30 border-t border-border bg-surface/95 backdrop-blur-sm pb-[env(safe-area-inset-bottom)] lg:hidden"
    >
      <div className="mx-auto grid h-[68px] max-w-lg grid-cols-4 px-2">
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
                "group relative flex min-h-[44px] flex-col items-center justify-center gap-1 rounded-xl px-1 text-[11px] transition-transform duration-150 active:scale-[0.94]",
                isActive
                  ? "font-bold text-primary"
                  : "font-medium text-ink-secondary hover:text-ink-primary",
              )}
            >
              <span className="relative inline-flex h-8 w-14 items-center justify-center">
                {isActive && (
                  <m.span
                    layoutId="bottom-nav-pill"
                    transition={{
                      type: "spring",
                      stiffness: 460,
                      damping: 34,
                    }}
                    aria-hidden="true"
                    className="absolute inset-0 rounded-full bg-blue-soft"
                  />
                )}
                <Icon
                  active={isActive}
                  className={cn(
                    "relative z-10 size-[21px]",
                    isActive ? "scale-[1.03]" : "group-hover:scale-[1.03]",
                  )}
                />
                {showBadge && (
                  <>
                    <span
                      aria-hidden="true"
                      className={cn(
                        "absolute right-1.5 top-0 z-20 inline-flex min-w-[18px] items-center justify-center rounded-full px-1 py-0.5 text-[10px] font-bold leading-none tabular-nums text-primary-foreground ring-2 ring-surface",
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
