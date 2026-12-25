import { getServerEnv } from "@/lib/config/env";

const BREVO_SMTP_ENDPOINT = "https://api.brevo.com/v3/smtp/email";
const BREVO_REQUEST_TIMEOUT_MS = 10_000;
const DEFAULT_SENDER_NAME = "pinjam.in";

export interface EmailRecipient {
  email: string;
  name?: string;
}

export interface SendEmailInput {
  to: EmailRecipient[];
  subject: string;
  htmlContent: string;
  textContent: string;
  replyTo?: EmailRecipient;
}

export interface SendEmailResult {
  messageId: string;
  skipped?: boolean;
}

export class EmailConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "EmailConfigError";
  }
}

export class EmailSendError extends Error {
  readonly statusCode?: number;

  constructor(message: string, statusCode?: number, options?: ErrorOptions) {
    super(message, options);
    this.name = "EmailSendError";
    this.statusCode = statusCode;
  }
}

function formatRecipient(recipient: EmailRecipient): EmailRecipient {
  const name = recipient.name?.trim();
  return name ? { email: recipient.email.trim(), name } : { email: recipient.email.trim() };
}

async function readBrevoErrorDetail(response: Response): Promise<string | null> {
  try {
    const raw = await response.text();
    if (!raw.trim()) {
      return null;
    }
    const parsed = JSON.parse(raw) as { message?: unknown };
    if (typeof parsed.message === "string" && parsed.message.trim()) {
      return parsed.message.trim();
    }
    return null;
  } catch {
    return null;
  }
}

export interface EmailDeliveryStatus {
  configured: boolean;
  skipped: boolean;
}

export function getEmailDeliveryStatus(): EmailDeliveryStatus {
  const { brevoApiKey, emailFromAddress } = getServerEnv();
  const isProduction = process.env.NODE_ENV === "production";

  if (!brevoApiKey && !isProduction) {
    return { configured: false, skipped: true };
  }

  if (!brevoApiKey || !emailFromAddress) {
    return { configured: false, skipped: false };
  }

  return { configured: true, skipped: false };
}

export async function sendEmail(input: SendEmailInput): Promise<SendEmailResult> {
  const { brevoApiKey, emailFromAddress, emailFromName } = getServerEnv();
  const isProduction = process.env.NODE_ENV === "production";

  if (!brevoApiKey && !isProduction) {
    console.info("[email] BREVO_API_KEY belum diatur; pengiriman dilewati di mode non-produksi.");
    return { messageId: "dev-skipped", skipped: true };
  }

  if (!brevoApiKey) {
    throw new EmailConfigError("BREVO_API_KEY wajib diatur di lingkungan produksi.");
  }

  if (!emailFromAddress) {
    throw new EmailConfigError("EMAIL_FROM_ADDRESS wajib diatur sebelum mengirim email.");
  }

  if (input.to.length === 0) {
    throw new EmailSendError("Daftar penerima email tidak boleh kosong.");
  }

  const payload: Record<string, unknown> = {
    sender: {
      email: emailFromAddress,
      name: emailFromName ?? DEFAULT_SENDER_NAME,
    },
    to: input.to.map(formatRecipient),
    subject: input.subject,
    htmlContent: input.htmlContent,
    textContent: input.textContent,
  };

  if (input.replyTo) {
    payload.replyTo = formatRecipient(input.replyTo);
  }

  let response: Response;
  try {
    response = await fetch(BREVO_SMTP_ENDPOINT, {
      method: "POST",
      headers: {
        "api-key": brevoApiKey,
        "content-type": "application/json",
        accept: "application/json",
      },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(BREVO_REQUEST_TIMEOUT_MS),
    });
  } catch (error) {
    throw new EmailSendError("Tidak dapat terhubung ke layanan email Brevo.", undefined, {
      cause: error,
    });
  }

  if (!response.ok) {
    const detail = await readBrevoErrorDetail(response);
    throw new EmailSendError(
      detail
        ? `Gagal mengirim email melalui Brevo (HTTP ${response.status}): ${detail}`
        : `Gagal mengirim email melalui Brevo (HTTP ${response.status}).`,
      response.status,
    );
  }

  let data: { messageId?: unknown };
  try {
    data = (await response.json()) as { messageId?: unknown };
  } catch (error) {
    throw new EmailSendError("Respons Brevo tidak dapat dibaca sebagai JSON.", response.status, {
      cause: error,
    });
  }

  if (typeof data.messageId !== "string" || !data.messageId.trim()) {
    throw new EmailSendError("Respons Brevo tidak menyertakan messageId.", response.status);
  }

  return { messageId: data.messageId.trim() };
}
