export const OTP_LENGTH = 6;

export function applyOtpPaste(raw: string): string {
  return raw.replace(/\D/g, "").slice(0, OTP_LENGTH);
}

export function toOtpSlots(value: string): string[] {
  const digits = value.replace(/\D/g, "").slice(0, OTP_LENGTH);
  return Array.from({ length: OTP_LENGTH }, (_, index) => digits[index] ?? "");
}

export function fromOtpSlots(slots: readonly string[]): string {
  return slots
    .slice(0, OTP_LENGTH)
    .map((digit) => digit.replace(/\D/g, "").slice(0, 1))
    .join("");
}

export function applyOtpSlotInput(
  currentSlots: readonly string[],
  index: number,
  rawInput: string,
): { slots: string[]; nextFocusIndex: number } {
  const safeSlots = Array.from(
    { length: OTP_LENGTH },
    (_, i) => (currentSlots[i] ?? "").replace(/\D/g, "").slice(0, 1),
  );
  const digits = rawInput.replace(/\D/g, "");

  if (digits.length === 0) {
    safeSlots[index] = "";
    return { slots: safeSlots, nextFocusIndex: index };
  }

  // Treat genuine multi-digit pastes (3+ digits or full 6-digit string) as full-code fill.
  if (digits.length >= OTP_LENGTH || rawInput.trim().length >= 3) {
    const pasted = applyOtpPaste(rawInput);
    const nextSlots = toOtpSlots(pasted);
    return {
      slots: nextSlots,
      nextFocusIndex: Math.min(pasted.length, OTP_LENGTH - 1),
    };
  }

  // Single-character edit or typing into an already-filled slot (e.g. "8" -> "85" or "58").
  const previousDigit = safeSlots[index];
  let chosenDigit = digits[digits.length - 1];
  if (digits.length === 2 && previousDigit.length === 1) {
    if (digits[0] === previousDigit) {
      chosenDigit = digits[1];
    } else if (digits[1] === previousDigit) {
      chosenDigit = digits[0];
    }
  }

  safeSlots[index] = chosenDigit;
  return {
    slots: safeSlots,
    nextFocusIndex: Math.min(index + 1, OTP_LENGTH - 1),
  };
}

export function applyOtpSlotBackspace(
  currentSlots: readonly string[],
  index: number,
): { slots: string[]; nextFocusIndex: number } {
  const safeSlots = Array.from(
    { length: OTP_LENGTH },
    (_, i) => (currentSlots[i] ?? "").replace(/\D/g, "").slice(0, 1),
  );

  if (safeSlots[index].length > 0) {
    safeSlots[index] = "";
    return { slots: safeSlots, nextFocusIndex: index };
  }

  if (index > 0) {
    safeSlots[index - 1] = "";
    return { slots: safeSlots, nextFocusIndex: index - 1 };
  }

  return { slots: safeSlots, nextFocusIndex: 0 };
}
