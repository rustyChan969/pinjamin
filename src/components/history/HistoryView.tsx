"use client";

import { useState } from "react";
import Link from "next/link";
import { m } from "motion/react";
import {
  AlertCircleIcon,
  DonateIcon,
  MiscBoxIcon,
  ReturnIcon,
} from "@/components/icons";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import type {
  ItemCategory,
  ItemCondition,
  ReturnCondition,
} from "@/lib/domain/constants";
import {
  formatCalendarDateShort,
  formatWibTimestampShort,
} from "@/lib/domain/format";
import { cn } from "@/lib/utils";
import type { ItemStatus } from "@/types/database";

export interface CompletedLoanItemSummary {
  id: string;
  name: string | null;
  quantity: number;
  return_condition: ReturnCondition | null;
}

export interface CompletedLoanSummary {
  id: string;
  loan_code: string;
  status: "completed" | "cancelled";
  due_date: string;
  borrowed_at: string;
  completed_at: string | null;
  cancelled_at: string | null;
  items: CompletedLoanItemSummary[];
}

export interface DonatedItemSummary {
  id: string;
  name: string;
  category: ItemCategory;
  condition: ItemCondition;
  quantity_total: number;
  quantity_available: number;
  status: ItemStatus;
  created_at: string;
}

export interface HistoryViewProps {
  completedLoans: CompletedLoanSummary[];
  completedLoansError: string | null;
  donations: DonatedItemSummary[];
  donationsError: string | null;
}

type HistoryTab = "all" | "loans" | "donations";

function getDonationStatusMeta(status: ItemStatus): {
  label: string;
  className: string;
  dotClass: string;
} {
  if (status === "published") {
    return {
      label: "Tayang",
      className: "bg-status-ok-bg text-status-ok-text",
      dotClass: "bg-status-ok-text",
    };
  }
  if (status === "pending_review") {
    return {
      label: "Menunggu tinjauan",
      className: "bg-status-warn-bg text-status-warn-text",
      dotClass: "bg-status-warn-text",
    };
  }
  return {
    label: "Diarsipkan",
    className: "bg-surface-subtle text-ink-secondary",
    dotClass: "bg-ink-muted",
  };
}

function getLoanStatusMeta(status: "completed" | "cancelled"): {
  label: string;
  className: string;
  dotClass: string;
} {
  if (status === "completed") {
    return {
      label: "Selesai",
      className: "bg-status-ok-bg text-status-ok-text",
      dotClass: "bg-status-ok-text",
    };
  }
  return {
    label: "Dibatalkan",
    className: "bg-surface-subtle text-ink-secondary",
    dotClass: "bg-ink-muted",
  };
}

export function HistoryView({
  completedLoans,
  completedLoansError,
  donations,
  donationsError,
}: HistoryViewProps) {
  const [activeTab, setActiveTab] = useState<HistoryTab>("all");

  const tabs: ReadonlyArray<{ id: HistoryTab; label: string; count: number }> = [
    {
      id: "all",
      label: "Semua",
      count: completedLoans.length + donations.length,
    },
    { id: "loans", label: "Pinjaman", count: completedLoans.length },
    { id: "donations", label: "Donasi", count: donations.length },
  ];

  const showLoans = activeTab === "all" || activeTab === "loans";
  const showDonations = activeTab === "all" || activeTab === "donations";

  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <header className="space-y-1">
        <h1 className="font-heading text-2xl font-bold tracking-tight text-ink-primary sm:text-3xl">
          Riwayat
        </h1>
        <p className="text-sm text-ink-secondary">
          Catatan pinjaman selesai, dibatalkan, dan barang yang kamu donasikan.
        </p>
      </header>

      <div
        role="group"
        aria-label="Filter jenis riwayat"
        className="grid grid-cols-3 gap-1 rounded-2xl border border-border bg-surface p-1"
      >
        {tabs.map((tab) => {
          const isSelected = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              aria-pressed={isSelected}
              onClick={() => setActiveTab(tab.id)}
              className={cn(
                "relative flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl px-3 text-xs transition-colors sm:text-sm",
                isSelected
                  ? "font-bold text-primary"
                  : "font-medium text-ink-secondary hover:text-ink-primary",
              )}
            >
              {isSelected && (
                <m.span
                  layoutId="history-filter-pill"
                  transition={{ type: "spring", stiffness: 460, damping: 36 }}
                  aria-hidden="true"
                  className="absolute inset-0 rounded-xl bg-blue-soft"
                />
              )}
              <span className="relative z-10">{tab.label}</span>
              <span
                className={cn(
                  "relative z-10 rounded-full px-1.5 py-0.5 text-[11px] font-bold leading-none tabular-nums",
                  isSelected
                    ? "bg-primary/12 text-primary"
                    : "bg-surface-subtle text-ink-muted",
                )}
              >
                {tab.count}
              </span>
            </button>
          );
        })}
      </div>

      {showLoans && (
        <section aria-labelledby="history-loans-heading" className="space-y-2.5">
          <div className="flex items-baseline justify-between gap-2 px-1">
            <h2
              id="history-loans-heading"
              className="font-heading text-base font-bold text-ink-primary"
            >
              Riwayat Pinjaman
            </h2>
            {!completedLoansError && completedLoans.length > 0 && (
              <span className="text-xs font-medium tabular-nums text-ink-muted">
                {completedLoans.length} transaksi
              </span>
            )}
          </div>

          <div className="rounded-2xl border border-border bg-surface p-2 sm:p-3">
            {completedLoansError ? (
              <div className="p-2">
                <Alert className="border-status-danger-text/30 bg-status-danger-bg text-status-danger-text">
                  <AlertCircleIcon className="size-4" />
                  <AlertDescription className="text-status-danger-text">
                    {completedLoansError}
                  </AlertDescription>
                </Alert>
              </div>
            ) : completedLoans.length === 0 ? (
              <div className="rounded-xl bg-surface-warm p-4 text-sm text-ink-secondary">
                <p>Belum ada riwayat pinjaman yang selesai atau dibatalkan.</p>
                <Link
                  href="/"
                  className="mt-1 inline-flex min-h-[44px] items-center font-semibold text-primary hover:underline"
                >
                  Lihat katalog barang
                </Link>
              </div>
            ) : (
              <ul className="space-y-1">
                {completedLoans.map((loan) => {
                  const statusMeta = getLoanStatusMeta(loan.status);
                  const itemsText =
                    loan.items.length > 0
                      ? loan.items
                          .map((entry) => {
                            const label =
                              entry.name ?? "Barang tidak lagi tersedia";
                            return entry.quantity > 1
                              ? `${label} (${entry.quantity})`
                              : label;
                          })
                          .join(", ")
                      : "Rincian barang tidak tersedia";
                  const closedAt =
                    loan.status === "cancelled"
                      ? loan.cancelled_at
                      : loan.completed_at;
                  const hasDamagedReturn = loan.items.some(
                    (entry) => entry.return_condition === "damaged",
                  );

                  return (
                    <li
                      key={loan.id}
                      className="flex items-start gap-3 rounded-xl px-2.5 py-3 transition-colors hover:bg-surface-subtle/60"
                    >
                      <div
                        aria-hidden="true"
                        className="relative mt-0.5 flex size-10 shrink-0 items-center justify-center rounded-full bg-surface-subtle text-ink-secondary"
                      >
                        <ReturnIcon className="size-[18px]" />
                        <span
                          className={cn(
                            "absolute -bottom-0.5 -right-0.5 size-3 rounded-full ring-2 ring-surface",
                            hasDamagedReturn
                              ? "bg-status-warn-text"
                              : statusMeta.dotClass,
                          )}
                        />
                      </div>

                      <div className="min-w-0 flex-1 space-y-0.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-heading text-sm font-bold tabular-nums text-ink-primary">
                            {loan.loan_code}
                          </span>
                          <div className="flex flex-wrap items-center gap-1.5">
                            {hasDamagedReturn && (
                              <Badge className="bg-status-warn-bg text-status-warn-text">
                                Ada kendala
                              </Badge>
                            )}
                            <Badge className={statusMeta.className}>
                              {statusMeta.label}
                            </Badge>
                          </div>
                        </div>
                        <p className="text-sm text-ink-primary">{itemsText}</p>
                        <p className="text-xs tabular-nums text-ink-muted">
                          Dipinjam {formatWibTimestampShort(loan.borrowed_at)},
                          jatuh tempo {formatCalendarDateShort(loan.due_date)}
                          {closedAt
                            ? `, ${loan.status === "cancelled" ? "dibatalkan" : "selesai"} ${formatWibTimestampShort(closedAt)}`
                            : ""}
                        </p>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </section>
      )}

      {showDonations && (
        <section
          aria-labelledby="history-donations-heading"
          className="space-y-2.5"
        >
          <div className="flex items-baseline justify-between gap-2 px-1">
            <h2
              id="history-donations-heading"
              className="font-heading text-base font-bold text-ink-primary"
            >
              Riwayat Donasi
            </h2>
            {!donationsError && donations.length > 0 && (
              <span className="text-xs font-medium tabular-nums text-ink-muted">
                {donations.length} donasi
              </span>
            )}
          </div>

          <div className="rounded-2xl border border-border bg-surface p-2 sm:p-3">
            {donationsError ? (
              <div className="p-2">
                <Alert className="border-status-danger-text/30 bg-status-danger-bg text-status-danger-text">
                  <AlertCircleIcon className="size-4" />
                  <AlertDescription className="text-status-danger-text">
                    {donationsError}
                  </AlertDescription>
                </Alert>
              </div>
            ) : donations.length === 0 ? (
              <div className="rounded-xl bg-surface-warm p-4 text-sm text-ink-secondary">
                <div className="flex items-start gap-2.5">
                  <MiscBoxIcon className="mt-0.5 size-4 shrink-0 text-ink-secondary" />
                  <div>
                    <p>Belum ada barang yang kamu donasikan.</p>
                    <Link
                      href="/donasi"
                      className="mt-1 inline-flex min-h-[44px] items-center font-semibold text-primary hover:underline"
                    >
                      Donasi barang sekarang
                    </Link>
                  </div>
                </div>
              </div>
            ) : (
              <ul className="space-y-1">
                {donations.map((item) => {
                  const statusMeta = getDonationStatusMeta(item.status);
                  return (
                    <li
                      key={item.id}
                      className="flex items-start gap-3 rounded-xl px-2.5 py-3 transition-colors hover:bg-surface-subtle/60"
                    >
                      <div
                        aria-hidden="true"
                        className="relative mt-0.5 flex size-10 shrink-0 items-center justify-center rounded-full bg-blue-soft text-primary"
                      >
                        <DonateIcon className="size-[18px]" />
                        <span
                          className={cn(
                            "absolute -bottom-0.5 -right-0.5 size-3 rounded-full ring-2 ring-surface",
                            statusMeta.dotClass,
                          )}
                        />
                      </div>
                      <div className="min-w-0 flex-1 space-y-0.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-heading text-sm font-bold text-ink-primary">
                            {item.name}
                          </span>
                          <Badge className={statusMeta.className}>
                            {statusMeta.label}
                          </Badge>
                        </div>
                        <p className="text-xs text-ink-secondary">
                          {item.category} ({item.condition},{" "}
                          <span className="tabular-nums">
                            {item.quantity_total} unit
                          </span>
                          )
                        </p>
                        <p className="text-xs tabular-nums text-ink-muted">
                          Dicatat {formatWibTimestampShort(item.created_at)}
                        </p>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </section>
      )}
    </div>
  );
}
