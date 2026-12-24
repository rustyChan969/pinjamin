import { ExternalLink, Mail, MapPin } from "lucide-react";
import { hasPicContactConfigured } from "@/lib/config/env";
import {
  CANCEL_WINDOW_MINUTES,
  MAX_ACTIVE_UNITS,
  MAX_BORROW_DAYS,
} from "@/lib/domain/constants";

export interface HelpRackCardProps {
  rackLocation: string | null;
  picContactUrl: string | null;
  picEmail: string | null;
}

interface SafePicLink {
  href: string;
  label: string;
  external: boolean;
}

function getSafePicLinks(
  picContactUrl: string | null,
  picEmail: string | null,
): SafePicLink[] {
  if (!hasPicContactConfigured({ picContactUrl, picEmail })) {
    return [];
  }

  const links: SafePicLink[] = [];
  const trimmedUrl = picContactUrl?.trim() ?? "";
  if (trimmedUrl.length > 0) {
    try {
      const parsed = new URL(trimmedUrl);
      if (parsed.protocol === "https:" || parsed.protocol === "http:") {
        links.push({
          href: parsed.toString(),
          label: "Hubungi PIC",
          external: true,
        });
      }
    } catch {
      // Ignore malformed contact URL instead of rendering a broken link.
    }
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

export function HelpRackCard({
  rackLocation,
  picContactUrl,
  picEmail,
}: HelpRackCardProps) {
  const safeRackLocation = rackLocation?.trim() || null;
  const picLinks = getSafePicLinks(picContactUrl, picEmail);

  return (
    <section
      aria-labelledby="help-rack-heading"
      className="rounded-2xl border border-border bg-surface p-5 sm:p-6"
    >
      <h2
        id="help-rack-heading"
        className="font-heading text-lg font-bold text-ink-primary"
      >
        Bantuan &amp; Lokasi Rak
      </h2>

      <div className="mt-4 divide-y divide-border">
        <div className="flex items-start gap-3 pb-4">
          <MapPin
            aria-hidden="true"
            className="mt-0.5 size-4 shrink-0 text-primary"
          />
          <div className="min-w-0 space-y-1">
            <p className="text-xs font-semibold text-ink-secondary">
              Lokasi rak self-service
            </p>
            {safeRackLocation ? (
              <p className="text-sm font-medium text-ink-primary">
                {safeRackLocation}
              </p>
            ) : (
              <p className="text-sm text-ink-muted">
                Lokasi rak belum dikonfigurasi.
              </p>
            )}
          </div>
        </div>

        <div className="space-y-2 py-4">
          <p className="text-xs font-semibold text-ink-secondary">
            Ketentuan singkat peminjaman
          </p>
          <p className="text-sm leading-relaxed text-ink-secondary">
            Maksimal{" "}
            <span className="font-semibold tabular-nums text-ink-primary">
              {MAX_ACTIVE_UNITS} unit
            </span>{" "}
            aktif per mahasiswa, durasi pinjam maksimal{" "}
            <span className="font-semibold tabular-nums text-ink-primary">
              {MAX_BORROW_DAYS} hari
            </span>{" "}
            (WIB), dan pembatalan mandiri tersedia selama{" "}
            <span className="font-semibold tabular-nums text-ink-primary">
              {CANCEL_WINDOW_MINUTES} menit
            </span>{" "}
            pertama.
          </p>
        </div>

        <div className="space-y-2.5 pt-4">
          <p className="text-xs font-semibold text-ink-secondary">Kontak PIC</p>
          {picLinks.length > 0 ? (
            <div className="flex flex-wrap gap-2.5">
              {picLinks.map((link) => (
                <a
                  key={link.href}
                  href={link.href}
                  target={link.external ? "_blank" : undefined}
                  rel={link.external ? "noopener noreferrer" : undefined}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-border-strong bg-surface px-4 text-sm font-semibold text-ink-primary transition-colors hover:bg-surface-subtle"
                >
                  {link.external ? (
                    <ExternalLink aria-hidden="true" className="size-4 shrink-0" />
                  ) : (
                    <Mail aria-hidden="true" className="size-4 shrink-0" />
                  )}
                  <span className="break-all">{link.label}</span>
                </a>
              ))}
            </div>
          ) : (
            <p className="text-sm text-ink-muted">
              Kontak PIC belum dikonfigurasi.
            </p>
          )}
        </div>
      </div>
    </section>
  );
}
