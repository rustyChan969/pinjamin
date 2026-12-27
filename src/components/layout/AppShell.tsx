"use client";

import { usePathname } from "next/navigation";
import { BottomNav } from "@/components/layout/BottomNav";
import { TopNav } from "@/components/layout/TopNav";
import { cn } from "@/lib/utils";

export interface AppShellProps {
  children: React.ReactNode;
  activeLoansCount?: number;
  hasOverdue?: boolean;
  className?: string;
}

export function AppShell({
  children,
  activeLoansCount,
  hasOverdue,
  className,
}: AppShellProps) {
  const pathname = usePathname();
  const isStandaloneAuthRoute =
    pathname === "/masuk" || pathname.startsWith("/masuk/");

  if (isStandaloneAuthRoute) {
    return (
      <div className="flex min-h-dvh flex-col bg-bg-canvas text-ink-primary">
        <a
          href="#main-content"
          className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-2 focus:z-[60] focus:inline-flex focus:min-h-[44px] focus:items-center focus:rounded-lg focus:bg-surface focus:px-4 focus:text-sm focus:font-semibold focus:text-primary focus:shadow-overlay"
        >
          Lewati ke konten utama
        </a>
        <main id="main-content" className={cn("flex-1", className)}>
          {children}
        </main>
      </div>
    );
  }

  return (
    <div className="flex min-h-dvh flex-col bg-bg-canvas text-ink-primary">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-2 focus:z-[60] focus:inline-flex focus:min-h-[44px] focus:items-center focus:rounded-lg focus:bg-primary focus:px-4 focus:text-sm focus:font-semibold focus:text-primary-foreground focus:shadow-overlay"
      >
        Lewati ke konten utama
      </a>
      <TopNav activeLoansCount={activeLoansCount} hasOverdue={hasOverdue} />
      <main
        id="main-content"
        className={cn(
          "mx-auto w-full max-w-5xl flex-1 px-4 pb-[calc(88px+env(safe-area-inset-bottom))] pt-3 sm:px-6 sm:pt-5 lg:pb-12",
          className,
        )}
      >
        {children}
      </main>
      <BottomNav activeLoansCount={activeLoansCount} hasOverdue={hasOverdue} />
    </div>
  );
}
