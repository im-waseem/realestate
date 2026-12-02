import type { Metadata } from "next";
import { AuthShell } from "@/components/auth/auth-shell";
import { DEMO_MODE } from "@/lib/demo/config";

export const metadata: Metadata = { title: "Recover your password", robots: { index: false, follow: false } };

export default async function ForgotPassword({ searchParams }: { searchParams: Promise<{ message?: string }> }) {
  const query = await searchParams;
  return <AuthShell initialView="forgot" demoMode={DEMO_MODE} initialMessage={query.message || ""} />;
}
