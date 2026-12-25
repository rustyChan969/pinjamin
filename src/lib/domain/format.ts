import { hasPicContactConfigured, publicEnv } from "@/lib/config/env";
import { isValidCalendarDate } from "@/lib/domain/dates";

export const UNCONFIGURED_RACK_LABEL = "Lokasi rak belum ditetapkan";

const idFullDateFormatter = new Intl.DateTimeFormat("id-ID", {
  timeZone: "Asia/Jakarta",
  weekday: "long",
  day: "numeric",
  month: "long",
  year: "numeric",
});

const idShortDateFormatter = new Intl.DateTimeFormat("id-ID", {
  timeZone: "Asia/Jakarta",
  day: "numeric",
  month: "short",
});

const idDateTimeFormatter = new Intl.DateTimeFormat("id-ID", {
  timeZone: "Asia/Jakarta",
  day: "numeric",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
});

const idWibDayMonthYearFormatter = new Intl.DateTimeFormat("id-ID", {
  timeZone: "Asia/Jakarta",
  day: "numeric",
  month: "short",
  year: "numeric",
});

const idUtcCalendarFormatter = new Intl.DateTimeFormat("id-ID", {
  timeZone: "UTC",
  day: "numeric",
  month: "short",
  year: "numeric",
});

export function formatWibDate(wibDate: string, short = false): string {
  if (!isValidCalendarDate(wibDate)) {
    return wibDate;
  }
  const [year, month, day] = wibDate.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day, 0, 0, 0));
  return (short ? idShortDateFormatter : idFullDateFormatter).format(date);
}

export function formatWibDateTime(isoString: string): string {
  const ms = Date.parse(isoString);
  if (Number.isNaN(ms)) {
    return isoString;
  }
  return `${idDateTimeFormatter.format(new Date(ms))} WIB`;
}

export function formatCalendarDateShort(dateString: string): string {
  if (!isValidCalendarDate(dateString)) {
    return dateString;
  }
  const [year, month, day] = dateString.split("-").map(Number);
  return idUtcCalendarFormatter.format(new Date(Date.UTC(year, month - 1, day)));
}

export function formatWibTimestampShort(isoString: string): string {
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) {
    return isoString;
  }
  return idWibDayMonthYearFormatter.format(date);
}

export function sanitizeHttpUrl(url: string | null | undefined): string | null {
  if (!url) {
    return null;
  }
  const trimmed = url.trim();
  if (!trimmed) {
    return null;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      return null;
    }
    return parsed.toString();
  } catch {
    return null;
  }
}

export interface SafePicContact {
  href: string;
  label: string;
  external: boolean;
}

export function getSafePicContact(
  config: {
    picContactUrl: string | null;
    picEmail: string | null;
  } = publicEnv,
): SafePicContact | null {
  if (!hasPicContactConfigured(config)) {
    return null;
  }
  const safeUrl = sanitizeHttpUrl(config.picContactUrl);
  if (safeUrl) {
    return {
      href: safeUrl,
      label: "Hubungi PIC",
      external: true,
    };
  }
  const rawEmail = config.picEmail?.trim() ?? "";
  if (rawEmail && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(rawEmail)) {
    return {
      href: `mailto:${rawEmail}`,
      label: "Email PIC",
      external: false,
    };
  }
  return null;
}

export function getSafePicLinks(
  picContactUrl: string | null,
  picEmail: string | null,
): SafePicContact[] {
  if (!hasPicContactConfigured({ picContactUrl, picEmail })) {
    return [];
  }

  const links: SafePicContact[] = [];
  const safeUrl = sanitizeHttpUrl(picContactUrl);
  if (safeUrl) {
    links.push({
      href: safeUrl,
      label: "Hubungi PIC",
      external: true,
    });
  }

  const trimmedEmail = picEmail?.trim() ?? "";
  if (
    trimmedEmail.length > 0 &&
    /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)
  ) {
    links.push({
      href: `mailto:${trimmedEmail}`,
      label: trimmedEmail,
      external: false,
    });
  }

  return links;
}
