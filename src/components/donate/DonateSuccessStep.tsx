"use client";

import type { RefObject } from "react";
import Link from "next/link";
import { m } from "motion/react";
import { ExternalLinkIcon, PinLocationIcon } from "@/components/icons";
import { DonateSuccessIllustration } from "@/components/illustrations/EditorialIllustrations";
import { Button } from "@/components/ui/button";
import { StepProgress } from "@/components/ui/step-progress";
import type { SafePicContact } from "@/lib/domain/format";
import type { Item } from "@/types/database";

const DONATE_STEPS = ["Isi Data", "Periksa", "Selesai"] as const;

export interface DonateSuccessStepProps {
  createdItem: Item;
  picContact: SafePicContact | null;
  headingRef: RefObject<HTMLHeadingElement | null>;
  onDonateAnother: () => void;
}

export function DonateSuccessStep({
  createdItem,
  picContact,
  headingRef,
  onDonateAnother,
}: DonateSuccessStepProps) {
  return (
    <m.section
      key="success"
      initial={{ opacity: 0, x: 18 }}
      animate={{ opacity: 1, x: 0 }}
      exit={{ opacity: 0, x: -18 }}
      transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
      className="mx-auto max-w-xl space-y-5 rounded-2xl border border-border bg-surface p-6 text-center sm:p-8"
    >
      <StepProgress steps={DONATE_STEPS} currentStep={2} />

      <div className="flex justify-center pt-1">
        <DonateSuccessIllustration />
      </div>

      <div className="space-y-1.5">
        <h1
          ref={headingRef}
          tabIndex={-1}
          className="rounded-md font-heading text-2xl font-bold text-ink-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
        >
          Terima kasih, donasi kamu sudah tayang
        </h1>
        <p className="text-sm leading-relaxed text-ink-secondary">
          Barang sudah tercatat tersedia di katalog dan siap dipinjam.
        </p>
      </div>

      <dl className="divide-y divide-border rounded-xl border border-border bg-bg-canvas px-4 text-left text-sm">
        <div className="flex flex-wrap items-center justify-between gap-2 py-3">
          <dt className="text-ink-secondary">Barang</dt>
          <dd className="font-semibold text-ink-primary">{createdItem.name}</dd>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2 py-3">
          <dt className="text-ink-secondary">Jumlah &amp; kondisi</dt>
          <dd className="font-medium text-ink-primary">
            <span className="tabular-nums">
              {createdItem.quantity_total} unit
            </span>{" "}
            ({createdItem.condition})
          </dd>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2 py-3">
          <dt className="text-ink-secondary">Kategori</dt>
          <dd className="font-medium text-ink-primary">
            {createdItem.category}
          </dd>
        </div>
      </dl>

      <div className="flex items-start gap-2.5 rounded-xl bg-blue-soft p-3.5 text-left text-xs leading-relaxed text-primary">
        <PinLocationIcon className="mt-0.5 size-4 shrink-0" />
        <p>
          Letakkan barang fisik di{" "}
          <strong className="font-semibold">
            {createdItem.location_label}
          </strong>{" "}
          agar peminjam dapat segera mengambilnya.
        </p>
      </div>

      <div className="flex flex-col gap-2.5 pt-1 sm:flex-row sm:flex-wrap sm:justify-center">
        {picContact && (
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
          onClick={onDonateAnother}
          className="h-11 min-h-[44px] rounded-xl border-border-strong bg-surface px-5 text-sm font-semibold text-ink-primary hover:bg-surface-subtle"
        >
          Donasi Barang Lain
        </Button>
        <Link
          href="/"
          className="inline-flex min-h-[44px] items-center justify-center rounded-xl bg-primary px-5 text-sm font-semibold text-primary-foreground transition-colors hover:bg-blue-primary-hover"
        >
          Kembali ke Katalog
        </Link>
      </div>
    </m.section>
  );
}
