export const OTP_LENGTH = 6;

export function applyOtpPaste(raw: string): string {
  return raw.replace(/\D/g, "").slice(0, OTP_LENGTH);
}

export function applyOtpDigitAt(
  current: string,
  index: number,
  char: string,
): string {
  const digits = current.replace(/\D/g, "").slice(0, OTP_LENGTH).split("");
  if (char === "") {
    if (index < digits.length) {
      digits.splice(index, 1);
    }
    return digits.join("");
  }

  const numeric = char.replace(/\D/g, "");
  if (numeric.length === 0) {
    return digits.join("");
  }

  const singleDigit = numeric[numeric.length - 1];
  if (index < digits.length) {
    digits[index] = singleDigit;
  } else {
    digits.push(singleDigit);
  }

  return digits.join("").slice(0, OTP_LENGTH);
}
