"use client";

import {
  useEffect,
  useRef,
  useState,
  type ClipboardEvent,
  type KeyboardEvent,
} from "react";
import { m, useAnimate, useReducedMotion } from "motion/react";
import {
  applyOtpPaste,
  applyOtpSlotBackspace,
  applyOtpSlotInput,
  fromOtpSlots,
  OTP_LENGTH,
  toOtpSlots,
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

  const [slots, setSlots] = useState<string[]>(() => toOtpSlots(value));
  const [activeSlot, setActiveSlot] = useState<number | null>(null);

  const normalizedProp = value.replace(/\D/g, "").slice(0, OTP_LENGTH);
  const displayedSlots =
    normalizedProp === "" && fromOtpSlots(slots) !== ""
      ? toOtpSlots("")
      : fromOtpSlots(slots) === normalizedProp
        ? slots
        : toOtpSlots(normalizedProp);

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

  function commitSlots(nextSlots: string[], nextFocusIndex: number) {
    setSlots(nextSlots);
    onChange(fromOtpSlots(nextSlots));
    focusSlot(nextFocusIndex);
  }

  function handleChange(index: number, rawInput: string) {
    const result = applyOtpSlotInput(displayedSlots, index, rawInput);
    commitSlots(result.slots, result.nextFocusIndex);
  }

  function handleKeyDown(
    index: number,
    event: KeyboardEvent<HTMLInputElement>,
  ) {
    if (event.key === "Backspace") {
      event.preventDefault();
      const result = applyOtpSlotBackspace(displayedSlots, index);
      commitSlots(result.slots, result.nextFocusIndex);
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
    commitSlots(toOtpSlots(pasted), Math.min(pasted.length, OTP_LENGTH - 1));
  }

  const firstEmptySlot = displayedSlots.findIndex((digit) => digit === "");

  return (
    <m.div
      ref={groupScope}
      role="group"
      aria-label="Kode OTP 6 digit"
      className="grid grid-cols-6 gap-2"
    >
      {SLOT_INDICES.map((index) => {
        const digit = displayedSlots[index] ?? "";
        const isFilled = digit.length > 0;
        const isHighlighted =
          activeSlot === index ||
          (activeSlot === null &&
            index === (firstEmptySlot === -1 ? OTP_LENGTH - 1 : firstEmptySlot));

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
            autoComplete={index === 0 ? "one-time-code" : "off"}
            value={digit}
            disabled={disabled}
            aria-label={`Digit OTP ke-${index + 1}`}
            aria-invalid={hasError}
            aria-describedby={describedBy}
            onChange={(event) => handleChange(index, event.target.value)}
            onKeyDown={(event) => handleKeyDown(index, event)}
            onPaste={handlePaste}
            onFocus={() => {
              setActiveSlot(index);
              onFocusIndexChange?.(index);
            }}
            onBlur={() => {
              setActiveSlot(null);
              onFocusIndexChange?.(null);
            }}
            className={cn(
              "h-[52px] min-h-[44px] w-full rounded-xl border text-center font-heading text-xl font-bold tabular-nums outline-none transition-colors",
              "focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-primary/25",
              hasError
                ? "border-status-danger-text/60 bg-status-danger-bg/40 text-status-danger-text"
                : isHighlighted
                  ? "border-primary bg-blue-soft/30 text-ink-primary"
                  : isFilled
                    ? "border-border-strong bg-surface text-ink-primary"
                    : "border-border-strong bg-surface text-ink-primary",
              disabled && "opacity-60",
            )}
          />
        );
      })}
    </m.div>
  );
}
