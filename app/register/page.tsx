import type { Metadata } from "next";
import { AuthShell } from "@/components/auth/auth-shell";
import { DEMO_MODE } from "@/lib/demo/config";
import { buildPageMetadata } from "@/lib/seo/metadata";

export const metadata: Metadata = buildPageMetadata({
  title: "Real Estate Agency Registration & Workspace",
  description:
    "Register your real estate agency on NammaBhoomi to manage property inventory, customer enquiries, CRM pipelines, deals, and your branded QR property catalogue.",
  path: "/register",
  index: true,
  follow: true,
});

export default function Register() {
  return <AuthShell initialView="request" demoMode={DEMO_MODE} />;
}
