import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import "./globals.css";
import "./auth-shell.css";
import { ToasterProvider } from "@/components/dashboard/toaster";
import { ActionToast } from "@/components/dashboard/action-toast";
import { Analytics } from "@vercel/analytics/next";
import { DEMO_MODE } from "@/lib/demo/config";

const inter = localFont({
  src: "../node_modules/@fontsource-variable/inter/files/inter-latin-wght-normal.woff2",
  variable: "--font-body",
  display: "swap",
  weight: "100 900",
  fallback: ["Arial", "sans-serif"],
});

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL || "https://realestatewaseem.vercel.app"),
  title: { default: "Waseem Realty | Your agency. Your properties. Your workspace.", template: "%s | Waseem Realty" },
  description: "A real estate workspace for agencies to manage property listings, customer enquiries, and their team in one place.",
  robots: DEMO_MODE ? { index: false, follow: false } : undefined,
  applicationName: "Waseem Realty",
  icons: { icon: "/brand-mark.svg" },
  openGraph: {
    title: "Waseem Realty | Your agency. Your properties. Your workspace.",
    description: "A real estate workspace for agencies to manage property listings, customer enquiries, and their team in one place.",
    siteName: "Waseem Realty",
    locale: "en_IN",
    type: "website",
    url: "/",
    images: [{ url: "/images/architecture.jpg", width: 1600, height: 1000, alt: "A light-filled Waseem Realty home" }],
  },
  twitter: { card: "summary_large_image", title: "Waseem Realty | Agency workspace", description: "Manage property listings, customer enquiries, and your team in one place.", images: ["/images/architecture.jpg"] },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#103b36" };

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en-IN" className={inter.variable}>
      <body className="app-body"><ToasterProvider><ActionToast />{children}</ToasterProvider><Analytics /></body>
    </html>
  );
}
