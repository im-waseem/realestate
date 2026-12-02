import type { Metadata } from "next";
import { AuthShell } from "@/components/auth/auth-shell";
import { DEMO_MODE } from "@/lib/demo/config";

export const metadata: Metadata = { title: "Request agency access", robots: { index: false, follow: false } };

export default function Register() {
  return <AuthShell initialView="request" demoMode={DEMO_MODE} />;
}
