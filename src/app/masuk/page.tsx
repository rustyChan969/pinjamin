import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AuthFlow } from "@/components/auth/AuthFlow";
import { getCurrentStudentRead } from "@/lib/auth/session";
import { publicEnv } from "@/lib/config/env";
import {
  needsStudentNimCompletion,
  sanitizeNextPath,
} from "@/lib/domain/validation";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Masuk",
  description:
    "Masuk ke pinjam.in dengan kode OTP email @student.ums.ac.id atau akun Google pribadi kamu.",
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

  let initialStep: "email" | "nim" = "email";
  let initialEmail: string | null = null;
  let shouldRedirect = false;

  if (hasSupabaseConfig) {
    try {
      const student = await getCurrentStudentRead();
      if (student) {
        if (needsStudentNimCompletion(student.email, student.profile.nim)) {
          initialStep = "nim";
          initialEmail = student.email;
        } else {
          shouldRedirect = true;
        }
      }
    } catch (error) {
      console.error(
        "[masuk] Failed to check student session:",
        error instanceof Error ? error.name : "unknown",
      );
    }
  }

  if (shouldRedirect) {
    redirect(safeNext);
  }

  return (
    <AuthFlow
      nextPath={safeNext}
      initialError={initialError}
      initialStep={initialStep}
      initialEmail={initialEmail}
    />
  );
}
