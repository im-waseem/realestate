import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import { Albert_Sans, Playfair_Display } from "next/font/google";
import "./globals.css";
import "./auth-shell.css";
import { ToasterProvider } from "@/components/dashboard/toaster";
import { ActionToast } from "@/components/dashboard/action-toast";
import { AnalyticsGate } from "@/components/analytics-gate";
import { DEMO_MODE } from "@/lib/demo/config";
import { SEO_CONFIG } from "@/lib/seo/config";
import { absoluteUrl } from "@/lib/seo/canonical";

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

const albertSans = Albert_Sans({
  subsets: ["latin"],
  variable: "--font-albert-sans",
  display: "swap",
  weight: ["300", "400", "500", "600", "700", "800"],
  fallback: ["system-ui", "-apple-system", "sans-serif"],
});

const THEME_INIT_SCRIPT = `(function(){try{var t=localStorage.getItem("nammabhoomi-theme");document.documentElement.setAttribute("data-theme",t==="dark"?"dark":"light");}catch(e){document.documentElement.setAttribute("data-theme","light");}})();`;

export const metadata: Metadata = {
  metadataBase: new URL(SEO_CONFIG.baseUrl),
  title: { default: SEO_CONFIG.defaultTitle, template: SEO_CONFIG.titleTemplate },
  description: SEO_CONFIG.defaultDescription,
  robots: DEMO_MODE ? { index: false, follow: false } : undefined,
  applicationName: SEO_CONFIG.siteName,
  icons: {
    icon: [
      { url: "/favicon.ico", sizes: "16x16 32x32 48x48" },
      { url: "/brand-logo.png", sizes: "512x512", type: "image/png" },
      { url: "/brand-mark.svg", type: "image/svg+xml" },
    ],
    apple: [{ url: "/apple-icon.png", sizes: "180x180", type: "image/png" }],
  },
  openGraph: {
    title: SEO_CONFIG.defaultTitle,
    description: SEO_CONFIG.defaultDescription,
    siteName: SEO_CONFIG.siteName,
    locale: SEO_CONFIG.defaultLocale,
    type: "website",
    images: [{ url: absoluteUrl(SEO_CONFIG.defaultOgImage), width: 1200, height: 630, alt: SEO_CONFIG.defaultOgImageAlt }],
  },
  twitter: {
    card: "summary_large_image",
    title: SEO_CONFIG.defaultTitle,
    description: SEO_CONFIG.defaultDescription,
    images: [absoluteUrl(SEO_CONFIG.defaultOgImage)],
  },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#F7F8F5" };

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en-IN" className={`${inter.variable} ${manrope.variable} ${playfair.variable} ${albertSans.variable}`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body className="app-body"><ToasterProvider><ActionToast />{children}</ToasterProvider><AnalyticsGate /></body>
    </html>
  );
}
