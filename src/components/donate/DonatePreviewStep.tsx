"use client";

import type { RefObject } from "react";
import { m } from "motion/react";
import { ItemMedia, StockTag } from "@/components/catalog/ItemCard";
import { AlertCircleIcon, PlusIcon, SpinnerIcon } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { StepProgress } from "@/components/ui/step-progress";
import type { ItemCategory, ItemCondition } from "@/lib/domain/constants";

const DONATE_STEPS = ["Isi Data", "Periksa", "Selesai"] as const;

export interface DonatePreviewStepProps {
  direction: number;
  headingRef: RefObject<HTMLHeadingElement | null>;
  photoUrl: string | null;
  name: string;
  category: ItemCategory;
  quantity: number;
  condition: ItemCondition;
  rackLocation: string;
  description: string;
  donorName: string;
  formattedNim: string;
  studentEmail: string;
  submitError: string | null;
  isSubmitting: boolean;
  onEdit: () => void;
  onConfirm: () => void;
}

export function DonatePreviewStep({
  direction,
  headingRef,
  photoUrl,
  name,
  category,
  quantity,
  condition,
  rackLocation,
  description,
  donorName,
  formattedNim,
  studentEmail,
  submitError,
  isSubmitting,
  onEdit,
  onConfirm,
}: DonatePreviewStepProps) {
  return (
    <m.div
      key="preview"
      initial={{ opacity: 0, x: direction >= 0 ? 18 : -18 }}
      animate={{ opacity: 1, x: 0 }}
      exit={{ opacity: 0, x: direction >= 0 ? -18 : 18 }}
      transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
      className="mx-auto max-w-3xl space-y-5"
    >
      <StepProgress steps={DONATE_STEPS} currentStep={1} />

      <header className="space-y-1.5">
        <h1
          ref={headingRef}
          tabIndex={-1}
          className="rounded-md font-heading text-2xl font-bold tracking-tight text-ink-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary sm:text-3xl"
        >
          Periksa Data Donasi
        </h1>
        <p className="text-sm leading-relaxed text-ink-secondary">
          Pastikan tampilan kartu dan rincian donasi di bawah ini sudah benar.
        </p>
      </header>

      {submitError && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-2xl border border-status-danger-text/30 bg-status-danger-bg p-4 text-sm text-status-danger-text"
        >
          <AlertCircleIcon className="mt-0.5 size-4 shrink-0" />
          <p className="leading-relaxed">{submitError}</p>
        </div>
      )}

      <div className="grid grid-cols-1 items-start gap-6 md:grid-cols-12">
        <figure
          aria-label="Pratinjau kartu katalog"
          className="mx-auto w-full max-w-[260px] space-y-2 md:col-span-5 md:mx-0 md:max-w-none"
        >
          <div className="flex h-full flex-col rounded-2xl border border-border bg-surface p-2.5">
            <div className="relative w-full">
              <ItemMedia
                photoUrl={photoUrl}
                alt={name.trim()}
                category={category}
                sizes="(max-width: 767px) 260px, 320px"
                className="aspect-[4/3] w-full rounded-xl border border-border/60"
              />
              <StockTag
                quantityAvailable={quantity}
                className="absolute left-2 top-2 max-w-[calc(100%-16px)] truncate"
              />
            </div>
            <div className="mt-2.5 flex flex-col gap-0.5 px-0.5">
              <p className="line-clamp-2 font-heading text-[15px] font-bold leading-snug text-ink-primary">
                {name.trim()}
              </p>
              <p className="line-clamp-1 text-xs font-medium text-ink-secondary">
                {category}
              </p>
            </div>
            <div
              aria-hidden="true"
              className="pointer-events-none mt-3 flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-xl border border-border-strong bg-surface px-3 text-sm font-semibold text-ink-primary"
            >
              <PlusIcon className="size-4" strokeWidth={2.1} />
              <span>Pinjam</span>
            </div>
          </div>
          <figcaption className="text-center text-xs text-ink-secondary">
            Pratinjau tampilan kartu di katalog
          </figcaption>
        </figure>

        <section
          aria-label="Rincian donasi"
          className="rounded-2xl border border-border bg-surface px-4 sm:px-5 md:col-span-7"
        >
          <dl className="divide-y divide-border text-sm">
            <div className="flex flex-col gap-1 py-3.5 sm:flex-row sm:justify-between sm:gap-4">
              <dt className="text-ink-secondary">Nama barang</dt>
              <dd className="font-semibold text-ink-primary sm:text-right">
                {name.trim()}
              </dd>
            </div>
            <div className="flex flex-col gap-1 py-3.5 sm:flex-row sm:justify-between sm:gap-4">
              <dt className="text-ink-secondary">Kategori</dt>
              <dd className="font-medium text-ink-primary sm:text-right">
                {category}
              </dd>
            </div>
            <div className="flex flex-col gap-1 py-3.5 sm:flex-row sm:justify-between sm:gap-4">
              <dt className="text-ink-secondary">Jumlah unit</dt>
              <dd className="font-semibold tabular-nums text-ink-primary sm:text-right">
                {quantity} unit
              </dd>
            </div>
            <div className="flex flex-col gap-1 py-3.5 sm:flex-row sm:justify-between sm:gap-4">
              <dt className="text-ink-secondary">Kondisi</dt>
              <dd className="font-medium text-ink-primary sm:text-right">
                {condition}
              </dd>
            </div>
            <div className="flex flex-col gap-1 py-3.5 sm:flex-row sm:justify-between sm:gap-4">
              <dt className="text-ink-secondary">Lokasi rak</dt>
              <dd className="font-medium text-ink-primary sm:text-right">
                {rackLocation}
              </dd>
            </div>
            <div className="flex flex-col gap-1 py-3.5 sm:flex-row sm:justify-between sm:gap-4">
              <dt className="shrink-0 text-ink-secondary">Deskripsi</dt>
              <dd className="whitespace-pre-line text-ink-primary sm:text-right">
                {description.trim().length > 0
                  ? description.trim()
                  : "Tidak ada deskripsi tambahan"}
              </dd>
            </div>
            <div className="flex flex-col gap-1 py-3.5 sm:flex-row sm:justify-between sm:gap-4">
              <dt className="text-ink-secondary">Donatur</dt>
              <dd className="text-ink-primary sm:text-right">
                <span className="block font-semibold">{donorName}</span>
                <span className="block text-xs tabular-nums text-ink-secondary">
                  {formattedNim
                    ? `${formattedNim} (${studentEmail})`
                    : studentEmail}
                </span>
              </dd>
            </div>
          </dl>
        </section>
      </div>

      <div className="flex flex-col-reverse gap-2.5 pt-1 sm:flex-row sm:justify-end">
        <Button
          type="button"
          variant="outline"
          disabled={isSubmitting}
          onClick={onEdit}
          className="h-11 min-h-[44px] rounded-xl border-border-strong bg-surface px-5 text-sm font-semibold text-ink-primary hover:bg-surface-subtle"
        >
          Ubah Data
        </Button>
        <Button
          type="button"
          disabled={isSubmitting}
          onClick={onConfirm}
          className="h-11 min-h-[44px] rounded-xl bg-primary px-6 text-sm font-semibold text-primary-foreground hover:bg-blue-primary-hover"
        >
          {isSubmitting ? (
            <>
              <SpinnerIcon className="size-4 animate-spin" />
              Menyimpan...
            </>
          ) : (
            "Konfirmasi Donasi"
          )}
        </Button>
      </div>
    </m.div>
  );
}
