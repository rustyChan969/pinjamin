import { publicEnv } from "@/lib/config/env";
import {
  CANCEL_WINDOW_MINUTES,
  MAX_OVERDUE_REMINDERS,
  type ReturnCondition,
} from "@/lib/domain/constants";
import { isValidCalendarDate } from "@/lib/domain/dates";
import { EMAIL_THEME } from "./theme";

const UNCONFIGURED_RACK_LABEL = "Lokasi rak belum dikonfigurasi";

const idDateFormatter = new Intl.DateTimeFormat("id-ID", {
  timeZone: "Asia/Jakarta",
  weekday: "long",
  day: "numeric",
  month: "long",
  year: "numeric",
});

export interface EmailLoanItem {
  name: string;
  quantity: number;
}

export interface EmailReturnItem {
  name: string;
  quantity: number;
  condition: ReturnCondition;
  notes?: string | null;
  photoUrl?: string | null;
}

export interface EmailDamagedItem {
  name: string;
  quantity: number;
  notes: string;
  photoUrl?: string | null;
}

export interface EmailTemplate {
  subject: string;
  htmlContent: string;
  textContent: string;
}

export type ReminderEmailType = "h_minus_1" | "due_today" | "overdue";

export interface BorrowConfirmationEmailData {
  borrowerName: string;
  nim?: string | null;
  loanCode: string;
  items: EmailLoanItem[];
  dueDate: string;
  notes?: string | null;
  rackLocation?: string | null;
  returnUrl?: string | null;
}

export interface ReminderEmailData {
  borrowerName: string;
  nim?: string | null;
  loanCode: string;
  items: EmailLoanItem[];
  dueDate: string;
  daysOverdue?: number;
  overdueReminderNumber?: number;
  rackLocation?: string | null;
  returnUrl?: string | null;
}

export interface ReturnReceiptEmailData {
  borrowerName: string;
  nim?: string | null;
  loanCode: string;
  items: EmailReturnItem[];
  loanCompleted: boolean;
  rackLocation?: string | null;
  returnUrl?: string | null;
}

export interface DamagedItemPicAlertEmailData {
  borrowerName: string;
  nim?: string | null;
  borrowerEmail: string;
  loanCode: string;
  items: EmailDamagedItem[];
  rackLocation?: string | null;
  returnUrl?: string | null;
}

interface BadgeStyle {
  label: string;
  background: string;
  color: string;
}

interface DetailRow {
  label: string;
  value: string;
  tabular?: boolean;
}

function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function sanitizeSubject(value: string): string {
  return value.replace(/[\r\n]+/g, " ").trim();
}

function sanitizeHttpUrl(value: string | null | undefined): string | null {
  const trimmed = value?.trim();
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

function resolveRackLocation(rackLocation: string | null | undefined): string {
  const candidate = rackLocation !== undefined ? rackLocation : publicEnv.rackLocation;
  const trimmed = candidate?.trim();
  return trimmed ? trimmed : UNCONFIGURED_RACK_LABEL;
}

function resolveReturnUrl(returnUrl: string | null | undefined): string | null {
  if (returnUrl !== undefined) {
    return sanitizeHttpUrl(returnUrl);
  }
  const safeAppUrl = sanitizeHttpUrl(publicEnv.appUrl);
  if (!safeAppUrl) {
    return null;
  }
  return `${safeAppUrl.replace(/\/+$/, "")}/kembalikan`;
}

function formatWibDateIndonesian(wibDate: string): string {
  if (!isValidCalendarDate(wibDate)) {
    return wibDate;
  }
  const [year, month, day] = wibDate.split("-").map(Number);
  // UTC midnight corresponds to 07:00 WIB on the same calendar date.
  const date = new Date(Date.UTC(year, month - 1, day, 0, 0, 0));
  return idDateFormatter.format(date);
}

function renderDetailRowsHtml(rows: DetailRow[]): string {
  return rows
    .map(
      (row, index) => `
      <tr>
        <td style="padding:10px 14px;border-top:${index === 0 ? "0" : `1px solid ${EMAIL_THEME.border}`};font-size:13px;color:${EMAIL_THEME.inkSecondary};width:38%;vertical-align:top;">
          ${escapeHtml(row.label)}
        </td>
        <td style="padding:10px 14px;border-top:${index === 0 ? "0" : `1px solid ${EMAIL_THEME.border}`};font-size:14px;font-weight:600;color:${EMAIL_THEME.inkPrimary};vertical-align:top;${row.tabular ? "font-variant-numeric:tabular-nums;" : ""}">
          ${escapeHtml(row.value)}
        </td>
      </tr>`,
    )
    .join("");
}

function renderSimpleItemsHtml(items: EmailLoanItem[]): string {
  const rows = items
    .map(
      (item, index) => `
      <tr>
        <td style="padding:10px 14px;border-top:${index === 0 ? "0" : `1px solid ${EMAIL_THEME.border}`};font-size:14px;color:${EMAIL_THEME.inkPrimary};">
          ${escapeHtml(item.name)}
        </td>
        <td style="padding:10px 14px;border-top:${index === 0 ? "0" : `1px solid ${EMAIL_THEME.border}`};font-size:14px;font-weight:600;color:${EMAIL_THEME.inkSecondary};text-align:right;white-space:nowrap;font-variant-numeric:tabular-nums;">
          ${escapeHtml(String(item.quantity))} unit
        </td>
      </tr>`,
    )
    .join("");

  return `
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="border-collapse:collapse;border:1px solid ${EMAIL_THEME.border};border-radius:12px;overflow:hidden;margin-top:16px;">
      ${rows}
    </table>`;
}

function renderCtaHtml(url: string | null, label: string): string {
  if (!url) {
    return "";
  }
  const escapedUrl = escapeHtml(url);
  return `
    <div style="margin-top:22px;">
      <a href="${escapedUrl}" style="display:inline-block;padding:12px 20px;background-color:${EMAIL_THEME.bluePrimary};color:${EMAIL_THEME.surface};font-size:14px;font-weight:700;text-decoration:none;border-radius:12px;">
        ${escapeHtml(label)}
      </a>
    </div>
    <p style="margin:10px 0 0;font-size:12px;color:${EMAIL_THEME.inkMuted};word-break:break-all;">
      Tautan langsung: <a href="${escapedUrl}" style="color:${EMAIL_THEME.bluePrimary};text-decoration:underline;">${escapedUrl}</a>
    </p>`;
}

function renderEmailShell(options: {
  badge: BadgeStyle;
  title: string;
  greeting: string;
  paragraphs: string[];
  details: DetailRow[];
  bodyHtml: string;
  notesHtml?: string;
  ctaUrl: string | null;
  ctaLabel: string;
}): string {
  const paragraphsHtml = options.paragraphs
    .map(
      (paragraph) =>
        `<p style="margin:0 0 12px;font-size:14px;line-height:1.6;color:${EMAIL_THEME.inkSecondary};">${escapeHtml(paragraph)}</p>`,
    )
    .join("");

  return `<!DOCTYPE html>
<html lang="id">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>${escapeHtml(options.title)}</title>
</head>
<body style="margin:0;padding:24px 12px;background-color:${EMAIL_THEME.bgCanvas};font-family:${EMAIL_THEME.fontBody};color:${EMAIL_THEME.inkPrimary};">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="border-collapse:collapse;max-width:560px;margin:0 auto;">
    <tr>
      <td style="padding:0 4px 14px;font-family:${EMAIL_THEME.fontDisplay};font-size:22px;font-weight:800;letter-spacing:-0.03em;">
        <span style="color:${EMAIL_THEME.inkPrimary};">pinjam</span><span style="color:${EMAIL_THEME.bluePrimary};">.in</span>
      </td>
    </tr>
    <tr>
      <td style="background-color:${EMAIL_THEME.surface};border:1px solid ${EMAIL_THEME.border};border-radius:16px;padding:24px 20px;">
        <div style="margin-bottom:14px;">
          <span style="display:inline-block;padding:4px 10px;border-radius:9999px;background-color:${options.badge.background};color:${options.badge.color};font-size:12px;font-weight:700;">
            ${escapeHtml(options.badge.label)}
          </span>
        </div>
        <h1 style="margin:0 0 14px;font-family:${EMAIL_THEME.fontDisplay};font-size:20px;line-height:1.3;font-weight:700;color:${EMAIL_THEME.inkPrimary};">
          ${escapeHtml(options.title)}
        </h1>
        <p style="margin:0 0 10px;font-size:14px;line-height:1.6;color:${EMAIL_THEME.inkPrimary};">
          ${escapeHtml(options.greeting)}
        </p>
        ${paragraphsHtml}
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="border-collapse:collapse;background-color:${EMAIL_THEME.surfaceSubtle};border:1px solid ${EMAIL_THEME.border};border-radius:12px;overflow:hidden;margin-top:16px;">
          ${renderDetailRowsHtml(options.details)}
        </table>
        ${options.bodyHtml}
        ${options.notesHtml ?? ""}
        ${renderCtaHtml(options.ctaUrl, options.ctaLabel)}
      </td>
    </tr>
    <tr>
      <td style="padding:14px 4px 0;font-size:12px;line-height:1.5;color:${EMAIL_THEME.inkMuted};">
        Email ini dikirim otomatis oleh layanan pinjam.in untuk membantu pengelolaan peminjaman mandiri mahasiswa UMS.
      </td>
    </tr>
  </table>
</body>
</html>`;
}

function formatDetailsText(rows: DetailRow[]): string {
  return rows.map((row) => `${row.label}: ${row.value}`).join("\n");
}

function formatSimpleItemsText(items: EmailLoanItem[]): string {
  return items.map((item) => `- ${item.name} (${item.quantity} unit)`).join("\n");
}

function renderProofPhotoHtml(photoUrl: string | null | undefined): string {
  const safeUrl = sanitizeHttpUrl(photoUrl);
  if (!safeUrl) {
    return "";
  }
  return `<div style="margin-top:6px;font-size:13px;"><a href="${escapeHtml(safeUrl)}" style="color:${EMAIL_THEME.bluePrimary};text-decoration:underline;font-weight:600;">Lihat foto bukti</a></div>`;
}

export function buildBorrowConfirmationEmail(data: BorrowConfirmationEmailData): EmailTemplate {
  const nimDisplay = (data.nim ?? "").trim().toUpperCase();
  const formattedDueDate = formatWibDateIndonesian(data.dueDate);
  const rackLocation = resolveRackLocation(data.rackLocation);
  const returnUrl = resolveReturnUrl(data.returnUrl);
  const trimmedNotes = data.notes?.trim() || null;

  const details: DetailRow[] = [
    { label: "Kode transaksi", value: data.loanCode, tabular: true },
    nimDisplay
      ? { label: "Nama / NIM", value: `${data.borrowerName} (${nimDisplay})`, tabular: true }
      : { label: "Peminjam", value: data.borrowerName },
    { label: "Batas kembali", value: `${formattedDueDate} (WIB)`, tabular: true },
    { label: "Lokasi rak", value: rackLocation },
  ];
  if (trimmedNotes) {
    details.push({ label: "Catatan", value: trimmedNotes });
  }

  const cancelNote = `Salah pilih atau barang tidak ada di rak? Kamu bisa membatalkan peminjaman dalam ${CANCEL_WINDOW_MINUTES} menit pertama lewat menu Kembalikan.`;
  const pickupLine =
    rackLocation === UNCONFIGURED_RACK_LABEL
      ? "Peminjamanmu sudah kami catat. Silakan ambil barang di rak pinjam.in dan pastikan dikembalikan tepat waktu."
      : `Peminjamanmu sudah kami catat. Silakan ambil barang di ${rackLocation} dan kembalikan sesuai batas waktu.`;

  const htmlContent = renderEmailShell({
    badge: {
      label: "Peminjaman tercatat",
      background: EMAIL_THEME.blueSoft,
      color: EMAIL_THEME.bluePrimary,
    },
    title: `Konfirmasi peminjaman ${data.loanCode}`,
    greeting: `Halo ${data.borrowerName},`,
    paragraphs: [pickupLine],
    details,
    bodyHtml: renderSimpleItemsHtml(data.items),
    notesHtml: `<p style="margin:16px 0 0;padding:12px 14px;background-color:${EMAIL_THEME.surfaceWarm};border:1px solid ${EMAIL_THEME.border};border-radius:12px;font-size:13px;line-height:1.5;color:${EMAIL_THEME.inkSecondary};">${escapeHtml(cancelNote)}</p>`,
    ctaUrl: returnUrl,
    ctaLabel: "Buka halaman Kembalikan",
  });

  const textParts = [
    `Halo ${data.borrowerName},`,
    "",
    pickupLine,
    "",
    formatDetailsText(details),
    "",
    "Daftar barang:",
    formatSimpleItemsText(data.items),
    "",
    cancelNote,
  ];
  if (returnUrl) {
    textParts.push("", `Halaman Kembalikan: ${returnUrl}`);
  }
  textParts.push("", "Salam,", "pinjam.in");

  return {
    subject: sanitizeSubject(`[pinjam.in] Konfirmasi peminjaman ${data.loanCode}`),
    htmlContent,
    textContent: textParts.join("\n"),
  };
}

export function buildReminderEmail(type: ReminderEmailType, data: ReminderEmailData): EmailTemplate {
  const nimDisplay = (data.nim ?? "").trim().toUpperCase();
  const formattedDueDate = formatWibDateIndonesian(data.dueDate);
  const rackLocation = resolveRackLocation(data.rackLocation);
  const returnUrl = resolveReturnUrl(data.returnUrl);

  const details: DetailRow[] = [
    { label: "Kode transaksi", value: data.loanCode, tabular: true },
    nimDisplay
      ? { label: "Nama / NIM", value: `${data.borrowerName} (${nimDisplay})`, tabular: true }
      : { label: "Peminjam", value: data.borrowerName },
    { label: "Batas kembali", value: `${formattedDueDate} (WIB)`, tabular: true },
    { label: "Lokasi rak", value: rackLocation },
  ];

  let subject: string;
  let badge: BadgeStyle;
  let title: string;
  let paragraphs: string[];
  let noteText: string | null = null;

  if (type === "h_minus_1") {
    subject = `[pinjam.in] Pengingat H-1 pengembalian ${data.loanCode}`;
    badge = {
      label: "Jatuh tempo besok",
      background: EMAIL_THEME.blueSoft,
      color: EMAIL_THEME.bluePrimary,
    };
    title = `Pengingat H-1 untuk ${data.loanCode}`;
    paragraphs = [
      `Ini pengingat singkat bahwa barang yang kamu pinjam perlu dikembalikan besok (${formattedDueDate}).`,
      rackLocation === UNCONFIGURED_RACK_LABEL
        ? "Setelah selesai dipakai, kembalikan barang ke rak pinjam.in lalu catat pengembaliannya di aplikasi."
        : `Setelah selesai dipakai, kembalikan barang ke ${rackLocation} lalu catat pengembaliannya di aplikasi.`,
    ];
  } else if (type === "due_today") {
    subject = `[pinjam.in] Batas pengembalian hari ini: ${data.loanCode}`;
    badge = {
      label: "Jatuh tempo hari ini",
      background: EMAIL_THEME.statusWarnBg,
      color: EMAIL_THEME.statusWarnText,
    };
    title = `Batas pengembalian hari ini: ${data.loanCode}`;
    paragraphs = [
      `Hari ini (${formattedDueDate}) adalah batas pengembalian untuk pinjamanmu.`,
      rackLocation === UNCONFIGURED_RACK_LABEL
        ? "Mohon taruh kembali barang di rak pinjam.in dan selesaikan pencatatan pengembalian agar mahasiswa lain bisa ikut memakainya."
        : `Mohon taruh kembali barang di ${rackLocation} dan selesaikan pencatatan pengembalian agar mahasiswa lain bisa ikut memakainya.`,
    ];
  } else {
    const overdueDaysText =
      typeof data.daysOverdue === "number" && data.daysOverdue > 0
        ? `selama ${data.daysOverdue} hari`
        : "";
    subject = `[pinjam.in] Peminjaman terlambat: ${data.loanCode}`;
    badge = {
      label:
        typeof data.daysOverdue === "number" && data.daysOverdue > 0
          ? `Terlambat ${data.daysOverdue} hari`
          : "Terlambat",
      background: EMAIL_THEME.statusDangerBg,
      color: EMAIL_THEME.statusDangerText,
    };
    title = `Pengembalian terlambat: ${data.loanCode}`;
    paragraphs = [
      overdueDaysText
        ? `Pinjamanmu sudah melewati batas pengembalian ${overdueDaysText} (jatuh tempo ${formattedDueDate}).`
        : `Pinjamanmu sudah melewati batas pengembalian pada ${formattedDueDate}.`,
      "Selama masih ada barang yang terlambat, akunmu tidak dapat membuat peminjaman baru. Mohon segera mengembalikan barang agar akses peminjaman aktif kembali.",
    ];
    if (typeof data.overdueReminderNumber === "number" && data.overdueReminderNumber > 0) {
      noteText = `Pengingat keterlambatan ke-${data.overdueReminderNumber} dari maksimal ${MAX_OVERDUE_REMINDERS} pengingat harian.`;
    }
  }

  const htmlContent = renderEmailShell({
    badge,
    title,
    greeting: `Halo ${data.borrowerName},`,
    paragraphs,
    details,
    bodyHtml: renderSimpleItemsHtml(data.items),
    notesHtml: noteText
      ? `<p style="margin:16px 0 0;font-size:13px;line-height:1.5;color:${EMAIL_THEME.inkMuted};">${escapeHtml(noteText)}</p>`
      : undefined,
    ctaUrl: returnUrl,
    ctaLabel: "Catat pengembalian sekarang",
  });

  const textParts = [
    `Halo ${data.borrowerName},`,
    "",
    ...paragraphs,
    "",
    formatDetailsText(details),
    "",
    "Barang yang belum dikembalikan:",
    formatSimpleItemsText(data.items),
  ];
  if (noteText) {
    textParts.push("", noteText);
  }
  if (returnUrl) {
    textParts.push("", `Halaman Kembalikan: ${returnUrl}`);
  }
  textParts.push("", "Salam,", "pinjam.in");

  return {
    subject: sanitizeSubject(subject),
    htmlContent,
    textContent: textParts.join("\n"),
  };
}

export function buildReturnReceiptEmail(data: ReturnReceiptEmailData): EmailTemplate {
  const nimDisplay = (data.nim ?? "").trim().toUpperCase();
  const rackLocation = resolveRackLocation(data.rackLocation);
  const returnUrl = resolveReturnUrl(data.returnUrl);
  const hasDamagedItems = data.items.some((item) => item.condition === "damaged");

  const details: DetailRow[] = [
    { label: "Kode transaksi", value: data.loanCode, tabular: true },
    nimDisplay
      ? { label: "Nama / NIM", value: `${data.borrowerName} (${nimDisplay})`, tabular: true }
      : { label: "Peminjam", value: data.borrowerName },
    {
      label: "Status transaksi",
      value: data.loanCompleted ? "Selesai dikembalikan" : "Pengembalian sebagian",
    },
    { label: "Lokasi rak", value: rackLocation },
  ];

  const introParagraphs = [
    data.loanCompleted
      ? "Terima kasih, kami sudah mencatat seluruh barang pada transaksi ini telah dikembalikan."
      : "Terima kasih, kami sudah mencatat pengembalian sebagian barang pada transaksi ini. Masih ada barang lain yang menunggu pengembalian.",
  ];
  if (hasDamagedItems) {
    introParagraphs.push(
      "Untuk barang yang dilaporkan berkendala, kami memindahkannya ke status karantina dan meneruskan laporan ke PIC agar tidak dipinjam mahasiswa berikutnya sebelum diperiksa.",
    );
  }

  const returnItemsHtml = `
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="border-collapse:collapse;border:1px solid ${EMAIL_THEME.border};border-radius:12px;overflow:hidden;margin-top:16px;">
      ${data.items
        .map((item, index) => {
          const isDamaged = item.condition === "damaged";
          const conditionLabel = isDamaged ? "Ada kendala / kerusakan" : "Baik";
          const conditionBg = isDamaged ? EMAIL_THEME.statusWarnBg : EMAIL_THEME.statusOkBg;
          const conditionText = isDamaged ? EMAIL_THEME.statusWarnText : EMAIL_THEME.statusOkText;
          const note = item.notes?.trim();

          return `
          <tr>
            <td style="padding:12px 14px;border-top:${index === 0 ? "0" : `1px solid ${EMAIL_THEME.border}`};vertical-align:top;">
              <div style="font-size:14px;font-weight:600;color:${EMAIL_THEME.inkPrimary};">
                ${escapeHtml(item.name)} <span style="font-weight:400;color:${EMAIL_THEME.inkSecondary};font-variant-numeric:tabular-nums;">(${escapeHtml(String(item.quantity))} unit)</span>
              </div>
              <div style="margin-top:6px;">
                <span style="display:inline-block;padding:2px 8px;border-radius:9999px;background-color:${conditionBg};color:${conditionText};font-size:12px;font-weight:600;">
                  ${escapeHtml(conditionLabel)}
                </span>
              </div>
              ${note ? `<div style="margin-top:6px;font-size:13px;line-height:1.5;color:${EMAIL_THEME.inkSecondary};">Catatan: ${escapeHtml(note)}</div>` : ""}
              ${renderProofPhotoHtml(item.photoUrl)}
            </td>
          </tr>`;
        })
        .join("")}
    </table>`;

  const htmlContent = renderEmailShell({
    badge: data.loanCompleted
      ? {
          label: "Pengembalian selesai",
          background: EMAIL_THEME.statusOkBg,
          color: EMAIL_THEME.statusOkText,
        }
      : {
          label: "Pengembalian sebagian",
          background: EMAIL_THEME.blueSoft,
          color: EMAIL_THEME.bluePrimary,
        },
    title: `Tanda terima pengembalian ${data.loanCode}`,
    greeting: `Halo ${data.borrowerName},`,
    paragraphs: introParagraphs,
    details,
    bodyHtml: returnItemsHtml,
    ctaUrl: data.loanCompleted ? null : returnUrl,
    ctaLabel: "Lihat sisa pinjaman",
  });

  const itemLines = data.items.map((item) => {
    const conditionLabel = item.condition === "damaged" ? "Ada kendala / kerusakan" : "Baik";
    const lines = [`- ${item.name} (${item.quantity} unit) | Kondisi: ${conditionLabel}`];
    const note = item.notes?.trim();
    if (note) {
      lines.push(`  Catatan: ${note}`);
    }
    const safePhotoUrl = sanitizeHttpUrl(item.photoUrl);
    if (safePhotoUrl) {
      lines.push(`  Foto bukti: ${safePhotoUrl}`);
    }
    return lines.join("\n");
  });

  const textParts = [
    `Halo ${data.borrowerName},`,
    "",
    ...introParagraphs,
    "",
    formatDetailsText(details),
    "",
    "Barang yang dikembalikan:",
    ...itemLines,
  ];
  if (!data.loanCompleted && returnUrl) {
    textParts.push("", `Lihat sisa pinjaman: ${returnUrl}`);
  }
  textParts.push("", "Salam,", "pinjam.in");

  return {
    subject: sanitizeSubject(`[pinjam.in] Tanda terima pengembalian ${data.loanCode}`),
    htmlContent,
    textContent: textParts.join("\n"),
  };
}

export function buildDamagedItemPicAlertEmail(
  data: DamagedItemPicAlertEmailData,
): EmailTemplate {
  const nimDisplay = (data.nim ?? "").trim().toUpperCase();
  const rackLocation = resolveRackLocation(data.rackLocation);
  const returnUrl = resolveReturnUrl(data.returnUrl);

  const details: DetailRow[] = [
    { label: "Kode transaksi", value: data.loanCode, tabular: true },
    { label: "Nama peminjam", value: data.borrowerName },
    ...(nimDisplay ? [{ label: "NIM", value: nimDisplay, tabular: true }] : []),
    { label: "Email peminjam", value: data.borrowerEmail },
    { label: "Lokasi rak", value: rackLocation },
  ];

  const paragraphs = [
    "Mahasiswa melaporkan kendala atau kerusakan saat mengembalikan barang. Sistem sudah memindahkan unit terkait ke karantina sehingga tidak langsung tersedia untuk dipinjam ulang.",
    "Mohon periksa kondisi fisik barang di rak dan tindak lanjuti jika diperlukan.",
  ];

  const damagedItemsHtml = `
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="border-collapse:collapse;border:1px solid ${EMAIL_THEME.border};border-radius:12px;overflow:hidden;margin-top:16px;">
      ${data.items
        .map((item, index) => {
          const noteText = item.notes.trim() || "Tidak ada catatan.";
          return `
          <tr>
            <td style="padding:12px 14px;border-top:${index === 0 ? "0" : `1px solid ${EMAIL_THEME.border}`};vertical-align:top;">
              <div style="font-size:14px;font-weight:700;color:${EMAIL_THEME.inkPrimary};">
                ${escapeHtml(item.name)} <span style="font-weight:500;color:${EMAIL_THEME.inkSecondary};font-variant-numeric:tabular-nums;">(${escapeHtml(String(item.quantity))} unit dikarantina)</span>
              </div>
              <div style="margin-top:6px;padding:10px 12px;border-radius:10px;background-color:${EMAIL_THEME.statusWarnBg};color:${EMAIL_THEME.statusWarnText};font-size:13px;line-height:1.5;">
                Catatan kendala: ${escapeHtml(noteText)}
              </div>
              ${renderProofPhotoHtml(item.photoUrl)}
            </td>
          </tr>`;
        })
        .join("")}
    </table>`;

  const htmlContent = renderEmailShell({
    badge: {
      label: "Perlu pemeriksaan PIC",
      background: EMAIL_THEME.statusWarnBg,
      color: EMAIL_THEME.statusWarnText,
    },
    title: `Laporan barang berkendala: ${data.loanCode}`,
    greeting: "Halo PIC pinjam.in,",
    paragraphs,
    details,
    bodyHtml: damagedItemsHtml,
    ctaUrl: returnUrl,
    ctaLabel: "Buka pinjam.in",
  });

  const itemLines = data.items.map((item) => {
    const noteText = item.notes.trim() || "Tidak ada catatan.";
    const lines = [
      `- ${item.name} (${item.quantity} unit dikarantina)`,
      `  Catatan kendala: ${noteText}`,
    ];
    const safePhotoUrl = sanitizeHttpUrl(item.photoUrl);
    if (safePhotoUrl) {
      lines.push(`  Foto bukti: ${safePhotoUrl}`);
    }
    return lines.join("\n");
  });

  const textParts = [
    "Halo PIC pinjam.in,",
    "",
    ...paragraphs,
    "",
    formatDetailsText(details),
    "",
    "Daftar barang berkendala:",
    ...itemLines,
  ];
  if (returnUrl) {
    textParts.push("", `Tautan aplikasi: ${returnUrl}`);
  }
  textParts.push("", "Salam,", "pinjam.in");

  return {
    subject: sanitizeSubject(`[pinjam.in] Laporan barang berkendala: ${data.loanCode}`),
    htmlContent,
    textContent: textParts.join("\n"),
  };
}
