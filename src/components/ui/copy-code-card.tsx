"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { CheckIcon, CopyIcon } from "@/components/icons";
import { cn } from "@/lib/utils";

export interface CopyCodeCardProps {
  code: string;
  label?: string;
  className?: string;
}

export function CopyCodeCard({
  code,
  label = "Kode transaksi",
  className,
}: CopyCodeCardProps) {
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!copied) {
      return;
    }
    const timer = window.setTimeout(() => setCopied(false), 2000);
    return () => window.clearTimeout(timer);
  }, [copied]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      toast.success(`Kode ${code} tersalin`);
    } catch {
      toast.error("Tidak dapat menyalin kode secara otomatis.");
    }
  };

  return (
    <div
      className={cn(
        "flex items-center justify-between gap-3 rounded-2xl border border-blue-soft-border bg-blue-soft px-4 py-3.5",
        className,
      )}
    >
      <div className="min-w-0 text-left">
        <p className="text-xs font-medium text-ink-secondary">{label}</p>
        <p className="mt-0.5 font-heading text-2xl font-extrabold tracking-tight tabular-nums text-primary">
          {code}
        </p>
      </div>
      <button
        type="button"
        onClick={() => void handleCopy()}
        aria-label={`Salin kode transaksi ${code}`}
        className={cn(
          "inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-xl border px-3.5 text-xs font-semibold transition-colors",
          copied
            ? "border-status-ok-text/30 bg-status-ok-bg text-status-ok-text"
            : "border-blue-soft-border bg-surface text-primary hover:border-primary hover:bg-primary hover:text-primary-foreground",
        )}
      >
        {copied ? (
          <>
            <CheckIcon className="size-4" />
            <span>Tersalin</span>
          </>
        ) : (
          <>
            <CopyIcon className="size-4" />
            <span>Salin</span>
          </>
        )}
      </button>
    </div>
  );
}
