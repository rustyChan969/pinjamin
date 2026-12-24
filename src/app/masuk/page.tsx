import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { LoginCard } from "@/components/auth/LoginCard";
import { AppShell } from "@/components/layout/AppShell";
import { getCurrentStudent } from "@/lib/auth/session";
import { publicEnv } from "@/lib/config/env";
import { sanitizeNextPath } from "@/lib/domain/validation";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Masuk",
  description:
    "Masuk ke pinjam.in menggunakan akun Google UMS atau kode OTP email @student.ums.ac.id.",
};

interface LoginPageProps {
  searchParams: Promise<{
    next?: string | string[];
    error?: string | string[];
  }>;
}

function readSingleParam(value: string | string[] | undefined): string | null {
  if (typeof value === "string") {
    return value;
  }
  if (Array.isArray(value) && typeof value[0] === "string") {
    return value[0];
  }
  return null;
}

export default async function LoginPage({ searchParams }: LoginPageProps) {
  const params = await searchParams;
  const safeNext = sanitizeNextPath(readSingleParam(params.next));
  const initialError = readSingleParam(params.error);
  const hasSupabaseConfig = Boolean(
    publicEnv.supabaseUrl && publicEnv.supabasePublishableKey,
  );

  let isAuthenticated = false;
  if (hasSupabaseConfig) {
    try {
      const student = await getCurrentStudent();
      isAuthenticated = student !== null;
    } catch (error) {
      console.error(
        "[masuk] Failed to check student session:",
        error instanceof Error ? error.name : "unknown",
      );
    }
  }

  if (isAuthenticated) {
    redirect(safeNext);
  }

  return (
    <AppShell>
      <div className="flex flex-col items-center py-4 sm:py-8">
        <LoginCard nextPath={safeNext} initialError={initialError} />
        <Link
          href="/"
          className="mt-4 inline-flex min-h-[44px] items-center justify-center rounded-xl px-4 text-sm font-medium text-ink-secondary transition-colors hover:bg-surface-subtle hover:text-ink-primary"
        >
          Kembali ke katalog
        </Link>
      </div>
    </AppShell>
  );
}
