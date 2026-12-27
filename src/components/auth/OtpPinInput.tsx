"use client";

import { useEffect, useRef, type ClipboardEvent, type KeyboardEvent } from "react";
import { m, useAnimate, useReducedMotion } from "motion/react";
import {
  applyOtpDigitAt,
  applyOtpPaste,
  OTP_LENGTH,
} from "@/components/auth/otp-pin-helpers";
import { cn } from "@/lib/utils";

export interface OtpPinInputProps {
  id?: string;
  value: string;
  onChange: (next: string) => void;
  disabled?: boolean;
  hasError?: boolean;
  shakeSeq?: number;
  describedBy?: string;
  onFocusIndexChange?: (index: number | null) => void;
}

const SLOT_INDICES = Array.from({ length: OTP_LENGTH }, (_, i) => i);

export function OtpPinInput({
  id,
  value,
  onChange,
  disabled = false,
  hasError = false,
  shakeSeq = 0,
  describedBy,
  onFocusIndexChange,
}: OtpPinInputProps) {
  const inputRefs = useRef<Array<HTMLInputElement | null>>([]);
  const [groupScope, animateGroup] = useAnimate<HTMLDivElement>();
  const lastShakeRef = useRef(0);
  const prefersReducedMotion = useReducedMotion();

  const normalized = value.replace(/\D/g, "").slice(0, OTP_LENGTH);

  useEffect(() => {
    if (
      prefersReducedMotion ||
      shakeSeq === 0 ||
      shakeSeq === lastShakeRef.current ||
      !groupScope.current
    ) {
      return;
    }
    lastShakeRef.current = shakeSeq;
    void animateGroup(
      groupScope.current,
      { x: [0, -7, 7, -5, 5, 0] },
      { duration: 0.34, ease: "easeOut" },
    );
  }, [shakeSeq, prefersReducedMotion, groupScope, animateGroup]);

  function focusSlot(index: number) {
    const clamped = Math.max(0, Math.min(OTP_LENGTH - 1, index));
    inputRefs.current[clamped]?.focus();
    inputRefs.current[clamped]?.select();
  }

  function handleChange(index: number, rawInput: string) {
    const digits = rawInput.replace(/\D/g, "");
    if (digits.length > 1) {
      const pasted = applyOtpPaste(rawInput);
      onChange(pasted);
      focusSlot(Math.min(pasted.length, OTP_LENGTH - 1));
      return;
    }

    const next = applyOtpDigitAt(normalized, index, digits);
    onChange(next);
    if (digits.length === 1 && index < OTP_LENGTH - 1) {
      focusSlot(index + 1);
    }
  }

  function handleKeyDown(
    index: number,
    event: KeyboardEvent<HTMLInputElement>,
  ) {
    if (event.key === "Backspace") {
      event.preventDefault();
      if (normalized[index]) {
        onChange(applyOtpDigitAt(normalized, index, ""));
        focusSlot(index);
      } else if (index > 0) {
        onChange(applyOtpDigitAt(normalized, index - 1, ""));
        focusSlot(index - 1);
      }
      return;
    }

    if (event.key === "ArrowLeft" && index > 0) {
      event.preventDefault();
      focusSlot(index - 1);
      return;
    }

    if (event.key === "ArrowRight" && index < OTP_LENGTH - 1) {
      event.preventDefault();
      focusSlot(index + 1);
    }
  }

  function handlePaste(event: ClipboardEvent<HTMLInputElement>) {
    event.preventDefault();
    const pasted = applyOtpPaste(event.clipboardData.getData("text"));
    if (pasted.length === 0) {
      return;
    }
    onChange(pasted);
    focusSlot(Math.min(pasted.length, OTP_LENGTH - 1));
  }

  return (
    <m.div
      ref={groupScope}
      role="group"
      aria-label="Kode OTP 6 digit"
      className="grid grid-cols-6 gap-2"
    >
      {SLOT_INDICES.map((index) => {
        const digit = normalized[index] ?? "";
        const isFilled = digit.length > 0;
        const isNextActive = index === Math.min(normalized.length, OTP_LENGTH - 1);

        return (
          <input
            key={index}
            ref={(el) => {
              inputRefs.current[index] = el;
            }}
            id={index === 0 ? id : undefined}
            type="text"
            inputMode="numeric"
            pattern="[0-9]*"
            maxLength={OTP_LENGTH}
            autoComplete={index === 0 ? "one-time-code" : "off"}
            value={digit}
            disabled={disabled}
            aria-label={`Digit OTP ke-${index + 1}`}
            aria-invalid={hasError}
            aria-describedby={describedBy}
            onChange={(event) => handleChange(index, event.target.value)}
            onKeyDown={(event) => handleKeyDown(index, event)}
            onPaste={handlePaste}
            onFocus={() => onFocusIndexChange?.(index)}
            onBlur={() => onFocusIndexChange?.(null)}
            className={cn(
              "h-[52px] min-h-[44px] w-full rounded-xl border text-center font-heading text-xl font-bold tabular-nums outline-none transition-colors",
              "focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-primary/25",
              hasError
                ? "border-status-danger-text/60 bg-status-danger-bg/40 text-status-danger-text"
                : isFilled
                  ? "border-border-strong bg-surface text-ink-primary"
                  : isNextActive
                    ? "border-primary/60 bg-surface text-ink-primary"
                    : "border-border bg-surface-subtle text-ink-primary",
              disabled && "opacity-60",
            )}
          />
        );
      })}
    </m.div>
  );
}
