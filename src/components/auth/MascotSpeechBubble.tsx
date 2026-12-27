"use client";

import { AnimatePresence, m } from "motion/react";
import { cn } from "@/lib/utils";

export type SpeechBubbleTone = "default" | "info" | "error" | "success";

export interface MascotSpeechBubbleProps {
  message: string;
  highlight?: string | null;
  suffix?: string | null;
  tone?: SpeechBubbleTone;
  className?: string;
}

const TONE_SURFACE: Record<SpeechBubbleTone, string> = {
  default: "bg-surface text-ink-primary border-transparent",
  info: "bg-surface text-ink-primary border-transparent",
  error:
    "bg-status-danger-bg text-status-danger-text border-status-danger-text/30",
  success: "bg-status-ok-bg text-status-ok-text border-status-ok-text/25",
};

const TONE_TAIL: Record<SpeechBubbleTone, string> = {
  default: "bg-surface border-transparent",
  info: "bg-surface border-transparent",
  error: "bg-status-danger-bg border-status-danger-text/30",
  success: "bg-status-ok-bg border-status-ok-text/25",
};

export function MascotSpeechBubble({
  message,
  highlight = null,
  suffix = null,
  tone = "default",
  className,
}: MascotSpeechBubbleProps) {
  const isError = tone === "error";
  const contentKey = `${tone}:${message}:${highlight ?? ""}:${suffix ?? ""}`;

  return (
    <div
      role={isError ? "alert" : "status"}
      aria-live={isError ? "assertive" : "polite"}
      className={cn("relative mx-auto w-full max-w-[332px]", className)}
    >
      {/* Ekor segitiga mengarah ke atas ke wajah maskot */}
      <span
        aria-hidden="true"
        className={cn(
          "absolute -top-2 left-1/2 size-4 -translate-x-1/2 rotate-45 rounded-[3px] border-l border-t transition-colors duration-200",
          TONE_TAIL[tone],
        )}
      />

      <div
        className={cn(
          "relative rounded-2xl border px-4 py-3.5 text-sm font-medium leading-relaxed shadow-overlay transition-colors duration-200",
          TONE_SURFACE[tone],
        )}
      >
        <AnimatePresence mode="wait" initial={false}>
          <m.p
            key={contentKey}
            initial={{ opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.16 }}
            className="text-left"
          >
            {message}
            {highlight ? (
              <>
                {" "}
                <span className="inline-block break-all font-bold text-primary">
                  {highlight}
                </span>
              </>
            ) : null}
            {suffix ? suffix : null}
          </m.p>
        </AnimatePresence>
      </div>
    </div>
  );
}
