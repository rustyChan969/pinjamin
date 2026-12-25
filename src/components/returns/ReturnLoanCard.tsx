"use client";

import { ItemMedia } from "@/components/catalog/ItemCard";
import {
  AlertTriangleIcon,
  CalendarClockIcon,
  CheckCircleIcon,
  ClockIcon,
  PinLocationIcon,
} from "@/components/icons";
import { CancelCountdownButton } from "@/components/returns/CancelCountdownButton";
import type { OpenLoanWithItems } from "@/components/returns/ReturnManager";
import { Button } from "@/components/ui/button";
import { classifyLoanSchedule } from "@/lib/domain/dates";
import { formatWibDate, formatWibDateTime } from "@/lib/domain/format";
import { cn } from "@/lib/utils";

function ScheduleBadge({
  loan,
  todayWib,
}: {
  loan: OpenLoanWithItems;
  todayWib: string;
}) {
  const schedule = classifyLoanSchedule(loan.due_date, todayWib);

  if (schedule.status === "overdue") {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full bg-status-danger-bg px-3 py-1 text-xs font-bold tabular-nums text-status-danger-text">
        <AlertTriangleIcon className="size-3.5" />
        Terlambat {Math.abs(schedule.daysDiff)} Hari
      </span>
    );
  }

  if (schedule.status === "due_today") {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full bg-status-warn-bg px-3 py-1 text-xs font-bold text-status-warn-text">
        <CalendarClockIcon className="size-3.5" />
        Jatuh Tempo Hari Ini
      </span>
    );
  }

  if (loan.status === "partially_returned") {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full bg-blue-soft px-3 py-1 text-xs font-bold text-primary">
        <ClockIcon className="size-3.5" />
        Sebagian Dikembalikan
      </span>
    );
  }

  return (
    <span className="inline-flex items-center gap-1.5 rounded-full bg-status-ok-bg px-3 py-1 text-xs font-bold text-status-ok-text">
      <CheckCircleIcon active className="size-3.5" />
      Aktif
    </span>
  );
}

export interface ReturnLoanCardProps {
  loan: OpenLoanWithItems;
  todayWib: string;
  rackLocation: string | null;
  initialNowMs?: number;
  onStartReturn: (loan: OpenLoanWithItems) => void;
  onRequestCancel: (loan: OpenLoanWithItems) => void;
}

export function ReturnLoanCard({
  loan,
  todayWib,
  rackLocation,
  initialNowMs,
  onStartReturn,
  onRequestCancel,
}: ReturnLoanCardProps) {
  const hasReturnedItem = loan.loan_items.some(
    (line) => line.return_status === "returned",
  );
  const canShowCancelTimer = loan.status === "active" && !hasReturnedItem;
  const borrowedUnits = loan.loan_items
    .filter((line) => line.return_status === "borrowed")
    .reduce((sum, line) => sum + line.quantity, 0);

  return (
    <article className="rounded-2xl border border-border bg-surface p-4 sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="font-heading text-lg font-bold tabular-nums text-ink-primary">
              {loan.loan_code}
            </h2>
            <span className="rounded-full bg-surface-subtle px-2.5 py-0.5 text-xs font-semibold tabular-nums text-ink-secondary">
              {borrowedUnits} unit belum kembali
            </span>
          </div>
          <p className="text-xs text-ink-secondary">
            Dipinjam{" "}
            <span className="tabular-nums">
              {formatWibDateTime(loan.borrowed_at)}
            </span>
          </p>
        </div>
        <ScheduleBadge loan={loan} todayWib={todayWib} />
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-ink-secondary">
        <span>
          Batas kembali:{" "}
          <strong className="font-semibold tabular-nums text-ink-primary">
            {formatWibDate(loan.due_date)}
          </strong>
        </span>
        {rackLocation && (
          <span className="inline-flex items-center gap-1 text-xs text-ink-muted">
            <PinLocationIcon className="size-3.5 text-primary" />
            {rackLocation}
          </span>
        )}
      </div>

      {loan.notes && (
        <p className="mt-2 text-xs leading-relaxed text-ink-secondary">
          Catatan pinjaman: {loan.notes}
        </p>
      )}

      <ul className="mt-4 divide-y divide-border border-t border-border">
        {loan.loan_items.map((line) => {
          const isReturned = line.return_status === "returned";
          const itemName = line.item?.name ?? "Barang tidak tersedia";
          const itemCategory = line.item?.category ?? "Lainnya";
          return (
            <li
              key={line.id}
              className="flex items-center gap-3 py-3 first:pt-3 last:pb-0"
            >
              <ItemMedia
                photoUrl={line.item?.photo_url ?? null}
                alt={itemName}
                category={itemCategory}
                sizes="56px"
                compactFallback
                className="size-14 shrink-0 rounded-xl border border-border/60"
              />
              <div className="min-w-0 flex-1">
                <p className="truncate font-heading text-sm font-semibold text-ink-primary">
                  {itemName}
                </p>
                <p className="text-xs text-ink-muted">
                  {itemCategory} (
                  <span className="tabular-nums">{line.quantity} unit</span>)
                </p>
                {isReturned && (
                  <p
                    className={cn(
                      "mt-1 text-xs font-semibold",
                      line.return_condition === "damaged"
                        ? "text-status-warn-text"
                        : "text-status-ok-text",
                    )}
                  >
                    Sudah dikembalikan (
                    {line.return_condition === "damaged"
                      ? "Ada kendala"
                      : "Baik"}
                    )
                  </p>
                )}
              </div>
            </li>
          );
        })}
      </ul>

      <div className="mt-4 flex flex-col gap-2.5 border-t border-border pt-4 sm:flex-row sm:items-center sm:justify-end">
        {canShowCancelTimer && (
          <CancelCountdownButton
            borrowedAt={loan.borrowed_at}
            initialNowMs={initialNowMs ?? Date.parse(loan.borrowed_at)}
            onCancelClick={() => onRequestCancel(loan)}
          />
        )}
        <Button
          type="button"
          onClick={() => onStartReturn(loan)}
          className="min-h-[44px] w-full rounded-xl bg-primary px-5 font-semibold text-primary-foreground hover:bg-blue-primary-hover sm:w-auto"
        >
          Kembalikan barang
        </Button>
      </div>
    </article>
  );
}
