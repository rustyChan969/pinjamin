"use client";

import Link from "next/link";
import { m } from "motion/react";
import {
  AlertTriangleIcon,
  ExternalLinkIcon,
  PinLocationIcon,
} from "@/components/icons";
import { BorrowSuccessIllustration } from "@/components/illustrations/EditorialIllustrations";
import { Button } from "@/components/ui/button";
import { CopyCodeCard } from "@/components/ui/copy-code-card";
import { SheetFooter } from "@/components/ui/sheet";
import { CANCEL_WINDOW_MINUTES } from "@/lib/domain/constants";
import { formatWibDate, type SafePicContact } from "@/lib/domain/format";

export interface BorrowSuccessData {
  loanId: string;
  loanCode: string;
  dueDate: string;
  borrowedAt: string;
  emailWarning: boolean;
  emailSkipped: boolean;
}

export interface BorrowSuccessStepProps {
  successData: BorrowSuccessData;
  studentEmail: string | null;
  resolvedRackLocation: string;
  picContact: SafePicContact | null;
  onClose: () => void;
}

export function BorrowSuccessStep({
  successData,
  studentEmail,
  resolvedRackLocation,
  picContact,
  onClose,
}: BorrowSuccessStepProps) {
  return (
    <m.div
      key="success"
      initial={{ opacity: 0, x: 18 }}
      animate={{ opacity: 1, x: 0 }}
      exit={{ opacity: 0, x: -18 }}
      transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
      className="flex min-h-0 flex-1 flex-col"
    >
      <div className="flex-1 space-y-4 overflow-y-auto overscroll-contain px-5 py-5">
        <div className="flex justify-center">
          <BorrowSuccessIllustration />
        </div>

        <CopyCodeCard
          code={successData.loanCode}
          label="Kode transaksi peminjaman"
        />

        {successData.emailSkipped || successData.emailWarning ? (
          <div
            role="status"
            className="flex items-start gap-2 rounded-2xl border border-status-warn-text/30 bg-status-warn-bg px-3.5 py-3 text-xs leading-relaxed text-status-warn-text"
          >
            <AlertTriangleIcon className="mt-0.5 size-4 shrink-0" />
            <span>
              Peminjaman sudah tercatat, tetapi email konfirmasi belum terkirim
              saat ini. Simpan kode transaksi di atas sebagai bukti.
            </span>
          </div>
        ) : (
          studentEmail && (
            <p className="text-center text-xs text-ink-secondary">
              Konfirmasi peminjaman sedang dikirim ke{" "}
              <span className="font-semibold text-ink-primary">
                {studentEmail}
              </span>
              .
            </p>
          )
        )}

        <dl className="divide-y divide-border border-y border-border text-sm">
          <div className="flex items-start justify-between gap-4 py-2.5">
            <dt className="shrink-0 text-ink-secondary">Batas kembali</dt>
            <dd className="text-right font-bold tabular-nums text-primary">
              {formatWibDate(successData.dueDate)} (WIB)
            </dd>
          </div>
          <div className="flex items-start justify-between gap-4 py-2.5">
            <dt className="shrink-0 text-ink-secondary">Lokasi rak</dt>
            <dd className="flex items-center justify-end gap-1.5 text-right font-medium text-ink-primary">
              <PinLocationIcon className="size-3.5 shrink-0 text-primary" />
              <span>{resolvedRackLocation}</span>
            </dd>
          </div>
        </dl>

        <p className="text-xs leading-relaxed text-ink-secondary">
          Salah pilih atau barang tidak tersedia di rak? Kamu bisa membatalkan
          peminjaman dalam{" "}
          <span className="font-semibold tabular-nums text-ink-primary">
            {CANCEL_WINDOW_MINUTES} menit
          </span>{" "}
          lewat halaman{" "}
          <Link
            href="/kembalikan"
            onClick={onClose}
            className="font-semibold text-primary underline underline-offset-4 hover:text-blue-primary-hover"
          >
            Kembalikan
          </Link>
          .
        </p>

        {picContact && (
          <a
            href={picContact.href}
            target={picContact.external ? "_blank" : undefined}
            rel={picContact.external ? "noopener noreferrer" : undefined}
            className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-border-strong bg-surface px-4 text-sm font-semibold text-ink-primary transition-colors hover:bg-surface-subtle"
          >
            <span>{picContact.label}</span>
            {picContact.external && <ExternalLinkIcon className="size-4" />}
          </a>
        )}
      </div>

      <SheetFooter className="border-t border-border bg-surface px-5 pb-[calc(16px+env(safe-area-inset-bottom))] pt-3">
        <Button
          type="button"
          onClick={onClose}
          className="min-h-[48px] w-full rounded-xl text-sm font-semibold hover:bg-blue-primary-hover"
        >
          Kembali ke Katalog
        </Button>
      </SheetFooter>
    </m.div>
  );
}
