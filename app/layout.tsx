import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import { Playfair_Display } from "next/font/google";
import "./globals.css";
import "./auth-shell.css";
import { ToasterProvider } from "@/components/dashboard/toaster";
import { ActionToast } from "@/components/dashboard/action-toast";
import { AnalyticsGate } from "@/components/analytics-gate";
import { DEMO_MODE } from "@/lib/demo/config";

const inter = localFont({
  src: "../node_modules/@fontsource-variable/inter/files/inter-latin-wght-normal.woff2",
  variable: "--font-body",
  display: "swap",
  weight: "100 900",
  fallback: ["system-ui", "-apple-system", "sans-serif"],
});

const manrope = localFont({
  src: "../public/fonts/manrope-latin.woff2",
  variable: "--font-manrope",
  display: "swap",
  weight: "400 700",
  fallback: ["system-ui", "-apple-system", "sans-serif"],
});

const playfair = Playfair_Display({
  subsets: ["latin"],
  variable: "--font-display",
  display: "swap",
  weight: ["400", "500", "600", "700"],
  style: ["normal", "italic"],
});

const THEME_INIT_SCRIPT = `(function(){try{var t=localStorage.getItem("nammabhoomi-theme");document.documentElement.setAttribute("data-theme",t==="dark"?"dark":"light");}catch(e){document.documentElement.setAttribute("data-theme","light");}})();`;

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL || "https://realestatewaseem.vercel.app"),
  title: { default: "NammaBhoomi | Find Your Place. Own Your Future.", template: "%s | NammaBhoomi" },
  description: "NammaBhoomi is a modern real estate marketplace and agency workspace for discovering properties, managing enquiries, and owning your future.",
  robots: DEMO_MODE ? { index: false, follow: false } : undefined,
  applicationName: "NammaBhoomi",
  icons: {
    icon: [
      { url: "/favicon.ico", sizes: "16x16 32x32 48x48" },
      { url: "/brand-logo.png", sizes: "512x512", type: "image/png" },
      { url: "/brand-mark.svg", type: "image/svg+xml" },
    ],
    apple: [{ url: "/apple-icon.png", sizes: "180x180", type: "image/png" }],
  },
  openGraph: {
    title: "NammaBhoomi | Find Your Place. Own Your Future.",
    description: "Discover exceptional properties, connect with verified agencies, and manage your real estate portfolio on NammaBhoomi.",
    siteName: "NammaBhoomi",
    locale: "en_IN",
    type: "website",
    url: "/",
    images: [{ url: "/images/architecture.jpg", width: 1600, height: 1000, alt: "NammaBhoomi architectural residence" }],
  },
  twitter: { card: "summary_large_image", title: "NammaBhoomi | Real Estate Marketplace", description: "Discover exceptional properties and manage listings, enquiries, and teams on NammaBhoomi.", images: ["/images/architecture.jpg"] },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#F5F3EE" };

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en-IN" className={`${inter.variable} ${manrope.variable} ${playfair.variable}`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body className="app-body"><ToasterProvider><ActionToast />{children}</ToasterProvider><AnalyticsGate /></body>
    </html>
  );
}
