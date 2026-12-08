import type { Metadata } from "next";
import Link from "next/link";
import { CookiePreferencesPanel } from "@/components/trust/cookie-preferences-panel";
import { LegalPageLayout } from "@/components/trust/legal-page-layout";
import { LegalSection } from "@/components/trust/legal-section";
import { SITE_NAME } from "@/lib/site-config";

export const metadata: Metadata = {
  title: "Cookie Policy",
  description:
    "Exact list of authentication cookies, browser local storage keys, and optional analytics preferences actually implemented on Namma Boomi.",
  alternates: { canonical: "/cookie-policy" },
  openGraph: {
    title: "Cookie Policy | Namma Boomi",
    description:
      "Transparent breakdown of essential session cookies, localStorage preferences, and optional Vercel Web Analytics on Namma Boomi.",
    url: "/cookie-policy",
    type: "website",
  },
};

const SECTIONS = [
  { id: "overview", number: 1, title: "How Cookies & Browser Storage Work Here" },
  { id: "essential-cookies", number: 2, title: "Essential & Authentication Cookies" },
  { id: "preference-storage", number: 3, title: "Preference Cookies & Local Storage" },
  { id: "analytics-cookies", number: 4, title: "Analytics & Performance Measurement" },
  { id: "third-party-services", number: 5, title: "Third-Party Maps, PIN & Asset Requests" },
  { id: "managing-preferences", number: 6, title: "Cookie Management & Consent Controls" },
  { id: "updates", number: 7, title: "Policy Updates" },
];

export default function CookiePolicyPage() {
  return (
    <LegalPageLayout
      eyebrow="TRANSPARENCY · BROWSER STORAGE"
      title="Cookie"
      accentWord="Policy."
      subtitle="An exact inventory of the HTTP cookies and browser local storage keys actually used in Namma Boomi, with zero hidden advertising trackers."
      breadcrumbLabel="Cookie Policy"
      sections={SECTIONS}
    >
      <LegalSection id="overview" number={1} title="How Cookies & Browser Storage Work Here">
        <p>
          {SITE_NAME} keeps cookies and browser storage minimal. Public property browsing works without signing in or accepting advertising cookies. We do <strong>not</strong> run third-party ad networks, social retargeting pixels, or behavioural advertising profiles.
        </p>
      </LegalSection>

      <LegalSection id="essential-cookies" number={2} title="Essential & Authentication Cookies">
        <p>
          These strictly necessary HTTP cookies power secure login and access control for agency users and administrators:
        </p>
        <ul>
          <li><strong>Supabase Authentication Cookies (<code>sb-*-auth-token*</code>):</strong> Set when an agency user or administrator signs in via Supabase Auth, enabling server-verified access to the protected dashboard. Marked <code>HttpOnly</code> / <code>SameSite=Lax</code> and <code>Secure</code> in production.</li>
          <li><strong>Session-Only Flag Cookie (<code>waseem_session_only</code>):</strong> Set when &ldquo;Remember me&rdquo; is unchecked during sign-in so authentication cookies expire when the browser session closes instead of persisting across restarts. Cleared on sign-out or when &ldquo;Remember me&rdquo; is checked.</li>
          <li><strong>Demo Workspace Cookie (<code>waseem_demo_session</code>):</strong> Used solely when running in browser-only Demo Mode (<code>NEXT_PUBLIC_DEMO_MODE=true</code>) to preserve local demo dashboard sessions for 24 hours.</li>
        </ul>
      </LegalSection>

      <LegalSection id="preference-storage" number={3} title="Preference Cookies & Local Storage">
        <p>
          To provide convenience features directly inside your browser without creating a tracking profile on our servers, {SITE_NAME} uses standard browser <code>localStorage</code>:
        </p>
        <ul>
          <li><code>namma-boomi-theme</code>: Stores your chosen <code>light</code> or <code>dark</code> appearance mode before first paint so pages render in your preferred theme without flashing.</li>
          <li><code>namma-boomi-saved-ids</code>: Stores the property IDs you bookmark/shortlist using the heart button on the homepage or catalog.</li>
          <li><code>namma-boomi-analytics-consent</code>: Records whether you selected <code>essential</code> or <code>accepted</code> for optional aggregate Web Analytics.</li>
          <li><strong>Demo Mode Storage Keys:</strong> When Demo Mode is active, sample workspace records are stored locally in <code>namma_boomi_demo_v2_workspace</code> (plus local demo session/reset state) so nothing leaves your device.</li>
        </ul>
      </LegalSection>

      <LegalSection id="analytics-cookies" number={4} title="Analytics & Performance Measurement">
        <p>
          {SITE_NAME} includes support for <strong>Vercel Web Analytics</strong> (<code>@vercel/analytics</code>) to help administrators see aggregate route traffic when hosted on Vercel.
        </p>
        <ul>
          <li>Vercel Web Analytics is designed as cookie-free aggregate pageview measurement and does not track individuals across external websites.</li>
          <li>Because traffic analytics is optional rather than strictly necessary for core site operation, Vercel Web Analytics is loaded only when your <code>namma-boomi-analytics-consent</code> preference is set to <code>accepted</code>.</li>
        </ul>
      </LegalSection>

      <LegalSection id="third-party-services" number={5} title="Third-Party Maps, PIN & Asset Requests">
        <p>
          When you open property detail maps or search locations, your browser or our server communicates with third-party geographic utilities:
        </p>
        <ul>
          <li><strong>OpenStreetMap / EOxCloudless / Mapbox (if token configured):</strong> Map tile servers receive standard HTTP requests for map images around the selected property coordinates.</li>
          <li><strong>Overpass API / Nominatim / India Post PIN API:</strong> Server endpoints query nearby public points of interest and postal metadata without passing your name, email, or account identity.</li>
        </ul>
      </LegalSection>

      <LegalSection id="managing-preferences" number={6} title="Cookie Management & Consent Controls">
        <p>
          You can adjust optional analytics consent or clear locally saved property bookmarks below at any time. You can also clear cookies and site data through your web browser settings (Chrome, Safari, Firefox, Edge), though clearing essential authentication cookies will sign you out of protected agency workspaces.
        </p>
      </LegalSection>

      <CookiePreferencesPanel />

      <LegalSection id="updates" number={7} title="Policy Updates">
        <p>
          If new cookies or measurement tools are introduced in future versions of {SITE_NAME}, we will update this inventory alongside our{" "}
          <Link href="/privacy-policy">Privacy Policy</Link> before activating non-essential storage.
        </p>
      </LegalSection>
    </LegalPageLayout>
  );
}
