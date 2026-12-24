import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CANCEL_WINDOW_MINUTES, MAX_OVERDUE_REMINDERS } from "@/lib/domain/constants";
import {
  EmailConfigError,
  EmailSendError,
  sendEmail,
  type SendEmailInput,
} from "@/lib/email/adapter";
import {
  buildBorrowConfirmationEmail,
  buildDamagedItemPicAlertEmail,
  buildReminderEmail,
  buildReturnReceiptEmail,
  type EmailTemplate,
} from "@/lib/email/templates";
import { EMAIL_THEME } from "@/lib/email/theme";

const EMOJI_REGEX = /\p{Extended_Pictographic}/u;

const TRACKED_ENV_KEYS = [
  "BREVO_API_KEY",
  "EMAIL_FROM_ADDRESS",
  "EMAIL_FROM_NAME",
  "NEXT_PUBLIC_APP_URL",
  "NEXT_PUBLIC_RACK_LOCATION",
  "PIC_EMAIL",
] as const;

function makeSampleSendInput(overrides: Partial<SendEmailInput> = {}): SendEmailInput {
  return {
    to: [{ email: "a000000001@student.ums.ac.id", name: "Mahasiswa Uji" }],
    subject: "[pinjam.in] Uji pengiriman",
    htmlContent: "<p>Halo Mahasiswa Uji</p>",
    textContent: "Halo Mahasiswa Uji",
    ...overrides,
  };
}

function assertCleanIndonesianCopy(template: EmailTemplate) {
  for (const field of [template.subject, template.htmlContent, template.textContent]) {
    expect(field).not.toContain("—");
    expect(field).not.toContain(" -- ");
    expect(EMOJI_REGEX.test(field)).toBe(false);
  }
}

describe("email adapter (Brevo)", () => {
  const originalEnv: Record<string, string | undefined> = {};
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    for (const key of TRACKED_ENV_KEYS) {
      originalEnv[key] = process.env[key];
      delete process.env[key];
    }
    vi.restoreAllMocks();
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    for (const key of TRACKED_ENV_KEYS) {
      if (originalEnv[key] === undefined) {
        delete process.env[key];
      } else {
        process.env[key] = originalEnv[key];
      }
    }
    globalThis.fetch = originalFetch;
  });

  it("posts formatted payload and headers to Brevo /v3/smtp/email", async () => {
    process.env.BREVO_API_KEY = "xkeysib-test-secret";
    process.env.EMAIL_FROM_ADDRESS = "noreply@example.test";
    process.env.EMAIL_FROM_NAME = "Tim pinjam.in";

    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ messageId: "<brevo-msg-001@example.test>" }), {
        status: 201,
        headers: { "content-type": "application/json" },
      }),
    );
    globalThis.fetch = fetchMock;

    const result = await sendEmail(
      makeSampleSendInput({
        replyTo: { email: "pic@example.test", name: "PIC Kampus" },
      }),
    );

    expect(result).toEqual({ messageId: "<brevo-msg-001@example.test>" });
    expect(fetchMock).toHaveBeenCalledTimes(1);

    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("https://api.brevo.com/v3/smtp/email");
    expect(init.method).toBe("POST");
    expect(init.headers).toEqual({
      "api-key": "xkeysib-test-secret",
      "content-type": "application/json",
      accept: "application/json",
    });

    const parsedBody = JSON.parse(String(init.body));
    expect(parsedBody).toEqual({
      sender: { email: "noreply@example.test", name: "Tim pinjam.in" },
      to: [{ email: "a000000001@student.ums.ac.id", name: "Mahasiswa Uji" }],
      replyTo: { email: "pic@example.test", name: "PIC Kampus" },
      subject: "[pinjam.in] Uji pengiriman",
      htmlContent: "<p>Halo Mahasiswa Uji</p>",
      textContent: "Halo Mahasiswa Uji",
    });
  });

  it("defaults sender name to pinjam.in and omits empty optional recipient name and replyTo", async () => {
    process.env.BREVO_API_KEY = "xkeysib-test-secret";
    process.env.EMAIL_FROM_ADDRESS = "noreply@example.test";

    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ messageId: "msg-002" }), { status: 201 }),
    );
    globalThis.fetch = fetchMock;

    await sendEmail(
      makeSampleSendInput({
        to: [{ email: "a000000002@student.ums.ac.id" }],
      }),
    );

    const [, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    const parsedBody = JSON.parse(String(init.body));
    expect(parsedBody.sender).toEqual({ email: "noreply@example.test", name: "pinjam.in" });
    expect(parsedBody.to).toEqual([{ email: "a000000002@student.ums.ac.id" }]);
    expect("replyTo" in parsedBody).toBe(false);
  });

  it("skips sending in non-production when BREVO_API_KEY is unset without logging PII", async () => {
    vi.stubEnv("NODE_ENV", "test");
    const fetchMock = vi.fn();
    globalThis.fetch = fetchMock;
    const infoSpy = vi.spyOn(console, "info").mockImplementation(() => {});

    const result = await sendEmail(makeSampleSendInput());

    expect(result).toEqual({ messageId: "dev-skipped", skipped: true });
    expect(fetchMock).not.toHaveBeenCalled();
    expect(infoSpy).toHaveBeenCalledTimes(1);
    const logged = infoSpy.mock.calls[0].join(" ");
    expect(logged).not.toContain("a000000001@student.ums.ac.id");
    expect(logged).not.toContain("Mahasiswa Uji");
  });

  it("throws EmailConfigError in production when BREVO_API_KEY is missing", async () => {
    vi.stubEnv("NODE_ENV", "production");
    process.env.EMAIL_FROM_ADDRESS = "noreply@example.test";
    const fetchMock = vi.fn();
    globalThis.fetch = fetchMock;

    await expect(sendEmail(makeSampleSendInput())).rejects.toBeInstanceOf(EmailConfigError);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("throws EmailConfigError when EMAIL_FROM_ADDRESS is missing in production", async () => {
    vi.stubEnv("NODE_ENV", "production");
    process.env.BREVO_API_KEY = "xkeysib-test-secret";
    const fetchMock = vi.fn();
    globalThis.fetch = fetchMock;

    await expect(sendEmail(makeSampleSendInput())).rejects.toBeInstanceOf(EmailConfigError);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("throws EmailConfigError when BREVO_API_KEY is set in non-production without EMAIL_FROM_ADDRESS", async () => {
    vi.stubEnv("NODE_ENV", "development");
    process.env.BREVO_API_KEY = "xkeysib-test-secret";
    const fetchMock = vi.fn();
    globalThis.fetch = fetchMock;

    await expect(sendEmail(makeSampleSendInput())).rejects.toBeInstanceOf(EmailConfigError);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("throws EmailSendError with HTTP status on non-2xx Brevo response without leaking apiKey", async () => {
    process.env.BREVO_API_KEY = "xkeysib-very-secret";
    process.env.EMAIL_FROM_ADDRESS = "noreply@example.test";

    globalThis.fetch = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ message: "Sender not verified" }), {
        status: 400,
        headers: { "content-type": "application/json" },
      }),
    );

    let caught: unknown;
    try {
      await sendEmail(makeSampleSendInput());
    } catch (error) {
      caught = error;
    }

    expect(caught).toBeInstanceOf(EmailSendError);
    const sendError = caught as EmailSendError;
    expect(sendError.statusCode).toBe(400);
    expect(sendError.message).toContain("400");
    expect(sendError.message).toContain("Sender not verified");
    expect(sendError.message).not.toContain("xkeysib-very-secret");
  });

  it("throws EmailSendError when Brevo 2xx response omits messageId", async () => {
    process.env.BREVO_API_KEY = "xkeysib-test-secret";
    process.env.EMAIL_FROM_ADDRESS = "noreply@example.test";

    globalThis.fetch = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({}), { status: 201 }),
    );

    await expect(sendEmail(makeSampleSendInput())).rejects.toBeInstanceOf(EmailSendError);
  });

  it("throws EmailSendError when recipient list is empty", async () => {
    process.env.BREVO_API_KEY = "xkeysib-test-secret";
    process.env.EMAIL_FROM_ADDRESS = "noreply@example.test";
    const fetchMock = vi.fn();
    globalThis.fetch = fetchMock;

    await expect(sendEmail(makeSampleSendInput({ to: [] }))).rejects.toBeInstanceOf(
      EmailSendError,
    );
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("wraps fetch network failures in EmailSendError", async () => {
    process.env.BREVO_API_KEY = "xkeysib-test-secret";
    process.env.EMAIL_FROM_ADDRESS = "noreply@example.test";

    globalThis.fetch = vi.fn().mockRejectedValue(new TypeError("fetch failed"));

    await expect(sendEmail(makeSampleSendInput())).rejects.toBeInstanceOf(EmailSendError);
  });

  it("passes an AbortSignal timeout to fetch and throws EmailSendError cleanly on timeout without leaking secrets", async () => {
    process.env.BREVO_API_KEY = "xkeysib-timeout-secret";
    process.env.EMAIL_FROM_ADDRESS = "noreply@example.test";

    const fetchMock = vi
      .fn()
      .mockRejectedValue(new DOMException("The operation was aborted due to timeout", "TimeoutError"));
    globalThis.fetch = fetchMock;

    let caught: unknown;
    try {
      await sendEmail(makeSampleSendInput());
    } catch (error) {
      caught = error;
    }

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(init.signal).toBeInstanceOf(AbortSignal);
    expect(caught).toBeInstanceOf(EmailSendError);
    expect((caught as EmailSendError).message).not.toContain("xkeysib-timeout-secret");
  });
});

describe("email templates", () => {
  const originalEnv: Record<string, string | undefined> = {};

  beforeEach(() => {
    for (const key of TRACKED_ENV_KEYS) {
      originalEnv[key] = process.env[key];
      delete process.env[key];
    }
  });

  afterEach(() => {
    for (const key of TRACKED_ENV_KEYS) {
      if (originalEnv[key] === undefined) {
        delete process.env[key];
      } else {
        process.env[key] = originalEnv[key];
      }
    }
  });

  it("builds borrow confirmation email with details, cancel window, rack location, and return URL", () => {
    const email = buildBorrowConfirmationEmail({
      borrowerName: "Mahasiswa Uji",
      nim: "a000000001",
      loanCode: "TEST-101",
      items: [
        { name: "Kabel USB-C", quantity: 1 },
        { name: "Payung Lipat", quantity: 2 },
      ],
      dueDate: "2026-12-27",
      notes: "Untuk praktikum pagi",
      rackLocation: "Rak Uji Ruang 1",
      returnUrl: "https://example.test/kembalikan",
    });

    assertCleanIndonesianCopy(email);
    expect(email.subject).toContain("TEST-101");
    expect(email.htmlContent).toContain("Mahasiswa Uji");
    expect(email.htmlContent).toContain("A000000001");
    expect(email.htmlContent).toContain("Kabel USB-C");
    expect(email.htmlContent).toContain("Payung Lipat");
    expect(email.htmlContent).toContain("27 Desember 2026");
    expect(email.htmlContent).toContain("Untuk praktikum pagi");
    expect(email.htmlContent).toContain("Rak Uji Ruang 1");
    expect(email.htmlContent).toContain("https://example.test/kembalikan");
    expect(email.htmlContent).toContain(`${CANCEL_WINDOW_MINUTES} menit`);

    expect(email.textContent).toContain("TEST-101");
    expect(email.textContent).toContain("A000000001");
    expect(email.textContent).toContain("Kabel USB-C");
    expect(email.textContent).toContain("Rak Uji Ruang 1");
    expect(email.textContent).toContain("https://example.test/kembalikan");
  });

  it("renders honest wording when rackLocation and returnUrl are explicitly null", () => {
    process.env.NEXT_PUBLIC_RACK_LOCATION = "Env Rack Should Not Override Null";
    process.env.NEXT_PUBLIC_APP_URL = "https://env.example.test";

    const email = buildBorrowConfirmationEmail({
      borrowerName: "Mahasiswa Uji",
      nim: "a000000001",
      loanCode: "TEST-102",
      items: [{ name: "Spidol", quantity: 1 }],
      dueDate: "2026-12-26",
      rackLocation: null,
      returnUrl: null,
    });

    assertCleanIndonesianCopy(email);
    expect(email.htmlContent).toContain("Lokasi rak belum dikonfigurasi");
    expect(email.textContent).toContain("Lokasi rak belum dikonfigurasi");
    expect(email.htmlContent).not.toContain("Env Rack Should Not Override Null");
    expect(email.htmlContent).not.toContain("https://env.example.test");
  });

  it("derives rackLocation and returnUrl from public env when omitted", () => {
    process.env.NEXT_PUBLIC_RACK_LOCATION = "Rak Dari Env";
    process.env.NEXT_PUBLIC_APP_URL = "https://pinjam.example.test/";

    const email = buildBorrowConfirmationEmail({
      borrowerName: "Mahasiswa Uji",
      nim: "a000000001",
      loanCode: "TEST-103",
      items: [{ name: "Penghapus", quantity: 1 }],
      dueDate: "2026-12-26",
    });

    expect(email.htmlContent).toContain("Rak Dari Env");
    expect(email.htmlContent).toContain("https://pinjam.example.test/kembalikan");
    expect(email.textContent).toContain("https://pinjam.example.test/kembalikan");
  });

  it("builds H-1 reminder email in Bahasa Indonesia", () => {
    const email = buildReminderEmail("h_minus_1", {
      borrowerName: "Mahasiswa Uji",
      nim: "a000000001",
      loanCode: "TEST-201",
      items: [{ name: "Adaptor HDMI", quantity: 1 }],
      dueDate: "2026-12-26",
      rackLocation: "Rak Uji Ruang 2",
      returnUrl: "https://example.test/kembalikan",
    });

    assertCleanIndonesianCopy(email);
    expect(email.subject).toContain("H-1");
    expect(email.subject).toContain("TEST-201");
    expect(email.htmlContent).toContain("besok");
    expect(email.htmlContent).toContain("26 Desember 2026");
    expect(email.htmlContent).toContain("Rak Uji Ruang 2");
    expect(email.htmlContent).toContain("https://example.test/kembalikan");
    expect(email.textContent).toContain("Adaptor HDMI");
    expect(email.textContent).toContain("https://example.test/kembalikan");
  });

  it("builds due_today reminder email in Bahasa Indonesia", () => {
    const email = buildReminderEmail("due_today", {
      borrowerName: "Mahasiswa Uji",
      nim: "a000000001",
      loanCode: "TEST-202",
      items: [{ name: "Penggaris Besi", quantity: 1 }],
      dueDate: "2026-12-25",
      rackLocation: "Rak Uji Ruang 2",
      returnUrl: "https://example.test/kembalikan",
    });

    assertCleanIndonesianCopy(email);
    expect(email.subject.toLowerCase()).toContain("hari ini");
    expect(email.subject).toContain("TEST-202");
    expect(email.htmlContent).toContain("hari ini");
    expect(email.htmlContent).toContain("25 Desember 2026");
    expect(email.htmlContent).toContain("Rak Uji Ruang 2");
    expect(email.textContent).toContain("Penggaris Besi");
  });

  it("builds overdue reminder email with overdue days and max reminder count", () => {
    const email = buildReminderEmail("overdue", {
      borrowerName: "Mahasiswa Uji",
      nim: "a000000001",
      loanCode: "TEST-203",
      items: [{ name: "Kalkulator Ilmiah", quantity: 1 }],
      dueDate: "2026-12-22",
      daysOverdue: 3,
      overdueReminderNumber: 2,
      rackLocation: "Rak Uji Ruang 2",
      returnUrl: "https://example.test/kembalikan",
    });

    assertCleanIndonesianCopy(email);
    expect(email.subject.toLowerCase()).toContain("terlambat");
    expect(email.subject).toContain("TEST-203");
    expect(email.htmlContent).toContain("3 hari");
    expect(email.htmlContent).toContain(`2 dari maksimal ${MAX_OVERDUE_REMINDERS}`);
    expect(email.htmlContent).toContain("Rak Uji Ruang 2");
    expect(email.htmlContent).toContain("https://example.test/kembalikan");
    expect(email.textContent).toContain("Kalkulator Ilmiah");
    expect(email.textContent).toContain(`2 dari maksimal ${MAX_OVERDUE_REMINDERS}`);
  });

  it("builds completed return receipt email for good items", () => {
    const email = buildReturnReceiptEmail({
      borrowerName: "Mahasiswa Uji",
      nim: "a000000001",
      loanCode: "TEST-301",
      items: [
        {
          name: "Power Bank",
          quantity: 1,
          condition: "good",
          photoUrl: "https://example.test/photos/proof-1.jpg",
        },
      ],
      loanCompleted: true,
      rackLocation: "Rak Uji Ruang 1",
      returnUrl: "https://example.test/kembalikan",
    });

    assertCleanIndonesianCopy(email);
    expect(email.subject).toContain("TEST-301");
    expect(email.htmlContent).toContain("selesai");
    expect(email.htmlContent).toContain("Baik");
    expect(email.htmlContent).toContain("https://example.test/photos/proof-1.jpg");
    expect(email.textContent).toContain("Power Bank");
    expect(email.textContent).toContain("https://example.test/photos/proof-1.jpg");
  });

  it("builds partial return receipt email noting quarantined damaged items", () => {
    const email = buildReturnReceiptEmail({
      borrowerName: "Mahasiswa Uji",
      nim: "a000000001",
      loanCode: "TEST-302",
      items: [
        { name: "Payung Lipat", quantity: 1, condition: "good" },
        {
          name: "Kabel Charger",
          quantity: 1,
          condition: "damaged",
          notes: "Ujung kabel longgar",
        },
      ],
      loanCompleted: false,
      rackLocation: "Rak Uji Ruang 1",
      returnUrl: "https://example.test/kembalikan",
    });

    assertCleanIndonesianCopy(email);
    expect(email.htmlContent).toContain("sebagian");
    expect(email.htmlContent).toContain("Ujung kabel longgar");
    expect(email.htmlContent).toContain("karantina");
    expect(email.textContent).toContain("Ujung kabel longgar");
    expect(email.textContent).toContain("https://example.test/kembalikan");
  });

  it("builds PIC alert email with borrower details, damage notes, and proof photo link", () => {
    const email = buildDamagedItemPicAlertEmail({
      borrowerName: "Mahasiswa Uji",
      nim: "a000000001",
      borrowerEmail: "a000000001@student.ums.ac.id",
      loanCode: "TEST-401",
      items: [
        {
          name: "Payung Lipat",
          quantity: 1,
          notes: "Rangka patah di sisi kiri",
          photoUrl: "https://example.test/photos/damaged-1.webp",
        },
      ],
      rackLocation: "Rak Uji Ruang 3",
      returnUrl: "https://example.test/kembalikan",
    });

    assertCleanIndonesianCopy(email);
    expect(email.subject).toContain("TEST-401");
    expect(email.htmlContent).toContain("Mahasiswa Uji");
    expect(email.htmlContent).toContain("A000000001");
    expect(email.htmlContent).toContain("a000000001@student.ums.ac.id");
    expect(email.htmlContent).toContain("Rangka patah di sisi kiri");
    expect(email.htmlContent).toContain("Rak Uji Ruang 3");
    expect(email.htmlContent).toContain(
      'href="https://example.test/photos/damaged-1.webp"',
    );
    expect(email.textContent).toContain("A000000001");
    expect(email.textContent).toContain("a000000001@student.ums.ac.id");
    expect(email.textContent).toContain("Rangka patah di sisi kiri");
    expect(email.textContent).toContain("https://example.test/photos/damaged-1.webp");
  });

  it("escapes HTML in dynamic fields and strips unsafe photoUrl/returnUrl protocols", () => {
    const picEmail = buildDamagedItemPicAlertEmail({
      borrowerName: '<script>alert("xss")</script>',
      nim: "a000000001",
      borrowerEmail: "a000000001@student.ums.ac.id",
      loanCode: "TEST-501\r\nBcc: evil@example.test",
      items: [
        {
          name: 'Barang "A" & <b>B</b>',
          quantity: 1,
          notes: "<img src=x onerror=alert(1)>",
          photoUrl: "javascript:alert(1)",
        },
      ],
      rackLocation: "Rak <script>1</script>",
      returnUrl: "javascript:alert(2)",
    });

    expect(picEmail.subject).not.toContain("\r");
    expect(picEmail.subject).not.toContain("\n");
    expect(picEmail.htmlContent).not.toContain("<script>");
    expect(picEmail.htmlContent).not.toContain("<img src=x");
    expect(picEmail.htmlContent).not.toContain("javascript:");
    expect(picEmail.htmlContent).toContain("&lt;script&gt;alert(&quot;xss&quot;)&lt;/script&gt;");
    expect(picEmail.htmlContent).toContain("Barang &quot;A&quot; &amp; &lt;b&gt;B&lt;/b&gt;");
    expect(picEmail.htmlContent).toContain("&lt;img src=x onerror=alert(1)&gt;");
    expect(picEmail.textContent).not.toContain("javascript:");
  });

  it("uses inkSecondary rather than inkMuted for detail-row labels on surfaceSubtle", () => {
    const email = buildBorrowConfirmationEmail({
      borrowerName: "Mahasiswa Uji",
      nim: "a000000001",
      loanCode: "TEST-601",
      items: [{ name: "Kabel HDMI", quantity: 1 }],
      dueDate: "2026-12-27",
      rackLocation: "Rak Uji Ruang 1",
      returnUrl: "https://example.test/kembalikan",
    });

    const labelCellMatch = email.htmlContent.match(
      /<td[^>]*width:38%[^>]*>\s*Kode transaksi\s*<\/td>/,
    );
    expect(labelCellMatch).not.toBeNull();
    const labelCellTag = labelCellMatch?.[0] ?? "";
    expect(labelCellTag).toContain(`color:${EMAIL_THEME.inkSecondary}`);
    expect(labelCellTag).not.toContain(`color:${EMAIL_THEME.inkMuted}`);
  });

  it("renders cleanly without empty parentheses or blank NIM row when NIM is empty", () => {
    const confirm = buildBorrowConfirmationEmail({
      borrowerName: "Peminjam Umum",
      nim: "",
      loanCode: "TEST-701",
      items: [{ name: "Kabel HDMI", quantity: 1 }],
      dueDate: "2026-12-27",
      rackLocation: "Rak Uji Ruang 1",
      returnUrl: "https://example.test/kembalikan",
    });
    expect(confirm.htmlContent).toContain("Peminjam Umum");
    expect(confirm.htmlContent).not.toContain("()");
    expect(confirm.textContent).not.toContain("()");

    const pic = buildDamagedItemPicAlertEmail({
      borrowerName: "Peminjam Umum",
      nim: "",
      borrowerEmail: "peminjam@gmail.com",
      loanCode: "TEST-701",
      items: [{ name: "Kabel HDMI", quantity: 1, notes: "Kabel putus" }],
      rackLocation: "Rak Uji Ruang 1",
    });
    expect(pic.htmlContent).toContain("peminjam@gmail.com");
    expect(pic.textContent).not.toContain("NIM:");
  });
});
