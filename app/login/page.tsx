import type { Metadata } from "next";
import { AuthShell } from "@/components/auth/auth-shell";
import { DEMO_MODE } from "@/lib/demo/config";

export const metadata: Metadata = { title: "Sign in", robots: { index: false, follow: false } };

export default async function Login({ searchParams }: {
  searchParams: Promise<{ message?: string; next?: string }>;
}) {
  const query = await searchParams;
  return <AuthShell initialView="signin" demoMode={DEMO_MODE} nextPath={query.next || "/dashboard"} initialMessage={query.message || ""} />;
}
