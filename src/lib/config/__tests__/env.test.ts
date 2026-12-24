import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { getServerEnv, hasPicContactConfigured, publicEnv } from "@/lib/config/env";

const TRACKED_KEYS = [
  "NEXT_PUBLIC_SUPABASE_URL",
  "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY",
  "NEXT_PUBLIC_APP_URL",
  "NEXT_PUBLIC_RACK_LOCATION",
  "NEXT_PUBLIC_PIC_CONTACT_URL",
  "NEXT_PUBLIC_PIC_EMAIL",
  "SUPABASE_SERVICE_ROLE_KEY",
  "BREVO_API_KEY",
  "EMAIL_FROM_ADDRESS",
  "EMAIL_FROM_NAME",
  "PIC_EMAIL",
  "CRON_SECRET",
] as const;

describe("env config", () => {
  const originalEnv: Record<string, string | undefined> = {};

  beforeEach(() => {
    for (const key of TRACKED_KEYS) {
      originalEnv[key] = process.env[key];
      delete process.env[key];
    }
  });

  afterEach(() => {
    for (const key of TRACKED_KEYS) {
      if (originalEnv[key] === undefined) {
        delete process.env[key];
      } else {
        process.env[key] = originalEnv[key];
      }
    }
  });

  it("returns null for unset public env values without fake defaults", () => {
    expect(publicEnv.supabaseUrl).toBeNull();
    expect(publicEnv.supabasePublishableKey).toBeNull();
    expect(publicEnv.appUrl).toBeNull();
    expect(publicEnv.rackLocation).toBeNull();
    expect(publicEnv.picContactUrl).toBeNull();
    expect(publicEnv.picEmail).toBeNull();
  });

  it("returns null for blank or whitespace-only public env values", () => {
    process.env.NEXT_PUBLIC_RACK_LOCATION = "   ";
    process.env.NEXT_PUBLIC_PIC_CONTACT_URL = "\t\n";
    process.env.NEXT_PUBLIC_PIC_EMAIL = "";

    expect(publicEnv.rackLocation).toBeNull();
    expect(publicEnv.picContactUrl).toBeNull();
    expect(publicEnv.picEmail).toBeNull();
  });

  it("trims configured public env values", () => {
    process.env.NEXT_PUBLIC_SUPABASE_URL = "  https://project.supabase.co  ";
    process.env.NEXT_PUBLIC_RACK_LOCATION = "  Rak Lantai 1  ";

    expect(publicEnv.supabaseUrl).toBe("https://project.supabase.co");
    expect(publicEnv.rackLocation).toBe("Rak Lantai 1");
  });

  it("returns null for unset or blank server env values", () => {
    process.env.BREVO_API_KEY = "   ";
    process.env.PIC_EMAIL = "";

    const serverEnv = getServerEnv();
    expect(serverEnv.supabaseServiceRoleKey).toBeNull();
    expect(serverEnv.brevoApiKey).toBeNull();
    expect(serverEnv.emailFromAddress).toBeNull();
    expect(serverEnv.emailFromName).toBeNull();
    expect(serverEnv.picEmail).toBeNull();
    expect(serverEnv.cronSecret).toBeNull();
  });

  it("reports trimmed server env values when configured", () => {
    process.env.EMAIL_FROM_NAME = "  pinjam.in  ";
    process.env.CRON_SECRET = "  secret-token  ";

    const serverEnv = getServerEnv();
    expect(serverEnv.emailFromName).toBe("pinjam.in");
    expect(serverEnv.cronSecret).toBe("secret-token");
  });

  it("returns false from hasPicContactConfigured when neither URL nor email is set", () => {
    expect(hasPicContactConfigured()).toBe(false);
    expect(hasPicContactConfigured({ picContactUrl: "   ", picEmail: "" })).toBe(false);
  });

  it("returns true from hasPicContactConfigured when picContactUrl is set", () => {
    process.env.NEXT_PUBLIC_PIC_CONTACT_URL = "https://example.com/pic";
    expect(hasPicContactConfigured()).toBe(true);
  });

  it("returns true from hasPicContactConfigured when picEmail is set", () => {
    expect(hasPicContactConfigured({ picContactUrl: null, picEmail: "pic@example.com" })).toBe(
      true,
    );
  });
});
