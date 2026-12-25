"use client";

import type { RefObject } from "react";
import Link from "next/link";
import { m } from "motion/react";
import { ExternalLinkIcon } from "@/components/icons";
import { ReturnSuccessIllustration } from "@/components/illustrations/EditorialIllustrations";
import { Button } from "@/components/ui/button";
import { CopyCodeCard } from "@/components/ui/copy-code-card";
import { StepProgress } from "@/components/ui/step-progress";
import type { SafePicContact } from "@/lib/domain/format";
import { cn } from "@/lib/utils";
import type { ReturnedLoanItemSummary } from "@/types/database";

export interface ReturnSuccessState {
  loanId: string;
  loanCode: string;
  loanStatus: "partially_returned" | "completed";
  hasDamaged: boolean;
  returnedItems: ReturnedLoanItemSummary[];
  emailWarning: boolean;
  emailSkipped: boolean;
  picAlertWarning: boolean;
  picAlertSkipped: boolean;
}

const RETURN_STEPS = ["Isi Data", "Periksa", "Selesai"] as const;

export interface ReturnSuccessStepProps {
  successState: ReturnSuccessState;
  picContact: SafePicContact | null;
  headingRef: RefObject<HTMLHeadingElement | null>;
  onBackToList: () => void;
}

export function ReturnSuccessStep({
  successState,
  picContact,
  headingRef,
  onBackToList,
}: ReturnSuccessStepProps) {
  return (
    <m.section
      key="success"
      initial={{ opacity: 0, x: 18 }}
      animate={{ opacity: 1, x: 0 }}
      exit={{ opacity: 0, x: -18 }}
      transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
      className="mx-auto max-w-xl space-y-5 rounded-2xl border border-border bg-surface p-6 text-center sm:p-8"
    >
      <StepProgress steps={RETURN_STEPS} currentStep={2} />

      <div className="flex justify-center pt-1">
        <ReturnSuccessIllustration damaged={successState.hasDamaged} />
      </div>

      <h1
        ref={headingRef}
        tabIndex={-1}
        className="rounded-md font-heading text-2xl font-bold text-ink-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
      >
        {successState.hasDamaged
          ? "Pengembalian dicatat dan masuk karantina"
          : successState.loanStatus === "completed"
            ? "Seluruh barang berhasil dikembalikan"
            : "Pengembalian sebagian berhasil dicatat"}
      </h1>

      <CopyCodeCard code={successState.loanCode} label="Kode transaksi" />

      <ul className="divide-y divide-border rounded-xl border border-border bg-bg-canvas px-4 text-left">
        {successState.returnedItems.map((item) => (
          <li
            key={item.loan_item_id}
            className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm"
          >
            <span className="font-semibold text-ink-primary">
              {item.item_name}{" "}
              <span className="font-normal tabular-nums text-ink-secondary">
                ({item.quantity} unit)
              </span>
            </span>
            <span
              className={cn(
                "text-xs font-bold",
                item.condition === "damaged"
                  ? "text-status-warn-text"
                  : "text-status-ok-text",
              )}
            >
              {item.condition === "damaged" ? "Karantina (kendala)" : "Baik"}
            </span>
          </li>
        ))}
      </ul>

      <div className="space-y-2.5 text-left">
        {successState.emailSkipped || successState.emailWarning ? (
          <div className="rounded-xl bg-status-warn-bg p-3.5 text-xs leading-relaxed text-status-warn-text">
            Pengembalian berhasil disimpan, tetapi email tanda terima belum
            terkirim saat ini. Simpan kode transaksi{" "}
            <span className="font-bold tabular-nums">
              {successState.loanCode}
            </span>{" "}
            sebagai bukti.
          </div>
        ) : (
          <div className="rounded-xl bg-status-ok-bg p-3.5 text-xs leading-relaxed text-status-ok-text">
            Tanda terima pengembalian sedang dikirim ke email akunmu.
          </div>
        )}

        {successState.hasDamaged &&
          (successState.picAlertSkipped || successState.picAlertWarning ? (
            <div className="rounded-xl bg-status-warn-bg p-3.5 text-xs leading-relaxed text-status-warn-text">
              Barang sudah dikarantina di sistem, tetapi notifikasi email ke
              PIC belum terkirim. Beri tahu pengelola secara langsung bila
              kondisi barang mendesak.
            </div>
          ) : (
            <div className="rounded-xl bg-blue-soft p-3.5 text-xs leading-relaxed text-primary">
              Laporan kendala dan foto bukti (jika ada) sedang diteruskan ke
              pengelola untuk pemeriksaan.
            </div>
          ))}
      </div>

      <div className="flex flex-col gap-2.5 pt-1 sm:flex-row sm:justify-center">
        {successState.hasDamaged && picContact && (
          <a
            href={picContact.href}
            target={picContact.external ? "_blank" : undefined}
            rel={picContact.external ? "noopener noreferrer" : undefined}
            className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-border-strong bg-surface px-4 text-sm font-semibold text-ink-primary transition-colors hover:bg-surface-subtle"
          >
            {picContact.label}
            {picContact.external && <ExternalLinkIcon className="size-4" />}
          </a>
        )}
        <Button
          type="button"
          variant="outline"
          onClick={onBackToList}
          className="min-h-[44px] rounded-xl border-border-strong px-5 font-semibold"
        >
          Kembali ke daftar pinjaman
        </Button>
        <Link
          href="/"
          className="inline-flex min-h-[44px] items-center justify-center rounded-xl bg-primary px-5 text-sm font-semibold text-primary-foreground transition-colors hover:bg-blue-primary-hover"
        >
          Lihat Katalog
        </Link>
      </div>
    </m.section>
  );
}
