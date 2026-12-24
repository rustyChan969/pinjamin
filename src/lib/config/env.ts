function readOptionalEnv(value: string | undefined): string | null {
  const trimmed = value?.trim();
  return trimmed ? trimmed : null;
}

export interface PublicEnv {
  readonly supabaseUrl: string | null;
  readonly supabasePublishableKey: string | null;
  readonly appUrl: string | null;
  readonly rackLocation: string | null;
  readonly picContactUrl: string | null;
  readonly picEmail: string | null;
}

export interface ServerEnv {
  supabaseServiceRoleKey: string | null;
  brevoApiKey: string | null;
  emailFromAddress: string | null;
  emailFromName: string | null;
  picEmail: string | null;
  cronSecret: string | null;
}

// Each NEXT_PUBLIC_* variable is read via literal member access so Next.js
// can statically inline values into client bundles at build time.
export const publicEnv: PublicEnv = {
  get supabaseUrl() {
    return readOptionalEnv(process.env.NEXT_PUBLIC_SUPABASE_URL);
  },
  get supabasePublishableKey() {
    return readOptionalEnv(process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY);
  },
  get appUrl() {
    return readOptionalEnv(process.env.NEXT_PUBLIC_APP_URL);
  },
  get rackLocation() {
    return readOptionalEnv(process.env.NEXT_PUBLIC_RACK_LOCATION);
  },
  get picContactUrl() {
    return readOptionalEnv(process.env.NEXT_PUBLIC_PIC_CONTACT_URL);
  },
  get picEmail() {
    return readOptionalEnv(process.env.NEXT_PUBLIC_PIC_EMAIL);
  },
};

export function getServerEnv(): ServerEnv {
  return {
    supabaseServiceRoleKey: readOptionalEnv(process.env.SUPABASE_SERVICE_ROLE_KEY),
    brevoApiKey: readOptionalEnv(process.env.BREVO_API_KEY),
    emailFromAddress: readOptionalEnv(process.env.EMAIL_FROM_ADDRESS),
    emailFromName: readOptionalEnv(process.env.EMAIL_FROM_NAME),
    picEmail: readOptionalEnv(process.env.PIC_EMAIL),
    cronSecret: readOptionalEnv(process.env.CRON_SECRET),
  };
}

export function hasPicContactConfigured(
  env: Pick<PublicEnv, "picContactUrl" | "picEmail"> = publicEnv,
): boolean {
  return (
    readOptionalEnv(env.picContactUrl ?? undefined) !== null ||
    readOptionalEnv(env.picEmail ?? undefined) !== null
  );
}
