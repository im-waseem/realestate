import type { Metadata } from "next";
import { AuthShell } from "@/components/auth/auth-shell";
import { DEMO_MODE } from "@/lib/demo/config";

export const metadata: Metadata = { title: "Reset your password", robots: { index: false, follow: false } };

export default async function ResetPassword({ searchParams }: {
  searchParams: Promise<{ message?: string; code?: string; access_token?: string; refresh_token?: string; type?: string }>;
}) {
  const query = await searchParams;
  return <AuthShell
    initialView="reset"
    demoMode={DEMO_MODE}
    initialMessage={query.message || ""}
    resetCredentials={{ code: query.code, accessToken: query.access_token, refreshToken: query.refresh_token, type: query.type }}
  />;
}
