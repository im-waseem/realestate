import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { DEMO_MODE } from "@/lib/demo/config";

export const metadata: Metadata = {
  title: "Interactive demo",
  description: "Explore a private, browser-only real estate agency workspace demo.",
  robots: { index: false, follow: false },
};

export default function DemoPage() {
  redirect(DEMO_MODE ? "/dashboard" : "/");
}
