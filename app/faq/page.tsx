import type { Metadata } from "next";
import Link from "next/link";
import { PlatformHeader } from "@/components/platform";
import { SiteFooter } from "@/components/site-footer";
import { FAQAccordion, type FaqItem } from "@/components/trust/faq-accordion";
import { PageBreadcrumb } from "@/components/trust/page-breadcrumb";
import { buildPageMetadata } from "@/lib/seo/metadata";
import {
  buildBreadcrumbSchema,
  buildFaqSchema,
  buildWebPageSchema,
  serializeJsonLd,
  wrapJsonLdGraph,
} from "@/lib/seo/structured-data";
import styles from "@/components/trust/trust.module.css";

const FAQ_TITLE = "Frequently Asked Questions (FAQ)";
const FAQ_DESCRIPTION =
  "Clear answers about NammaBhoomi, buying and renting properties in Karnataka, agency CRM workspaces, QR property catalogues, safety checks, and DPDP privacy rights.";

export const metadata: Metadata = buildPageMetadata({
  title: FAQ_TITLE,
  description: FAQ_DESCRIPTION,
  path: "/faq",
});

const FAQ_ITEMS: FaqItem[] = [
  // Buying Properties
  {
    id: "buy-find",
    category: "Buying Properties",
    question: "How can I find a property?",
    answer:
      "Use the search dock on the homepage or open the Properties catalog to filter listings by Buy or Rent intent, property category (Residential, Commercial, Land), keyword/locality, budget range, and minimum bedrooms. Every listing card opens full details, photos, specifications, and an approximate neighbourhood map.",
  },
  {
    id: "buy-contact",
    category: "Buying Properties",
    question: "How can I contact a property owner or listing agency?",
    answer:
      "Open any property detail page and submit the enquiry form with your name, mobile number, email, and requirements. Your enquiry goes directly into that listing agency's workspace so their team can follow up with you. Agency phone and WhatsApp links are also displayed on public agency catalog pages when configured by the agency.",
  },
  {
    id: "buy-visit",
    category: "Buying Properties",
    question: "How do I arrange a property visit?",
    answer:
      "Submit your preferred dates and viewing notes using the enquiry form on the listing page or contact the listed agency using the phone/WhatsApp link on their catalog page. NammaBhoomi does not schedule site visits on an agency's behalf — the agency coordinates visits directly.",
  },
  {
    id: "buy-docs",
    category: "Buying Properties",
    question: "What documents should I verify before purchasing?",
    answer:
      "Before paying any token or advance, verify original registered sale and mother deeds, an updated Encumbrance Certificate (EC), latest tax-paid receipts, Khata / e-Aasthi / e-Swathu extract, RTC/Pahani and DC conversion order for converted land, sanctioned building plans and OC/CC where applicable, and K-RERA registration for eligible projects. Always consult an independent property advocate. See our Karnataka Property Guide for an interactive checklist.",
  },

  // Selling Properties
  {
    id: "sell-list",
    category: "Selling Properties",
    question: "How do I list my property?",
    answer:
      "Public listings on NammaBhoomi are published through approved real estate agency workspaces. Real estate agencies can apply on the Register page with business contact details and a RERA certificate (PDF or JPG). Once approved by a platform administrator, the agency can create, manage, and publish listings from its dashboard.",
  },
  {
    id: "sell-required",
    category: "Selling Properties",
    question: "What property information is required?",
    answer:
      "Key details include listing title, intent (sale or rent), property category and type, asking price or monthly rent, total area in sq ft, locality, city, 6-digit PIN code, neighbourhood map coordinates, clear descriptions, accurate listing status, and truthful RERA disclosures for new-booking sale properties.",
  },
  {
    id: "sell-edit",
    category: "Selling Properties",
    question: "Can I edit my listing?",
    answer:
      "Yes. Signed-in agency administrators and agents can edit their own agency's listings at any time from the dashboard (Properties section) to update price, availability, photos, specifications, or map pin placement.",
  },
  {
    id: "sell-remove",
    category: "Selling Properties",
    question: "How can I remove a listing?",
    answer:
      "Inside the agency dashboard, you can mark a property as Sold, Rented, or Withdrawn so it leaves public search, or permanently delete a listing from your workspace inventory. Permanently deleting removes associated unreferenced photos from platform storage.",
  },

  // Accounts
  {
    id: "acct-create",
    category: "Accounts",
    question: "How do I create an account?",
    answer:
      "Public visitors do not need an account to browse listings or send property enquiries. Real estate agencies requesting a workspace can apply via Register (/register) with their RERA registration number and certificate; agency staff members can join when invited by an approved agency administrator.",
  },
  {
    id: "acct-update",
    category: "Accounts",
    question: "How can I update my profile?",
    answer:
      "Signed-in agency administrators can update agency contact details, phone, WhatsApp, website, business address, service areas, working hours, logo, and public catalog theme settings inside the Agency Details section of the dashboard.",
  },
  {
    id: "acct-delete",
    category: "Accounts",
    question: "How can I delete my account?",
    answer:
      "Agency admins can remove agent accounts directly from the Team section in their dashboard. To delete an agency account or request erasure of personal enquiry records under the DPDP Act 2023, submit a verified request using the Account Deletion form on our Privacy Policy page (#privacy-request). Account deletion occurs only after verification and is never auto-confirmed without completion.",
  },

  // Safety
  {
    id: "safety-fraud",
    category: "Safety",
    question: "How can I identify fraudulent listings?",
    answer:
      "Watch for unusually low prices compared to the locality, refusal to allow an in-person property visit, pressure to pay an immediate token/booking fee via QR or bank transfer before viewing, unwillingness to share verifiable RERA or deed details, or impersonation of owners who are allegedly abroad.",
  },
  {
    id: "safety-ownership",
    category: "Safety",
    question: "How do I verify property ownership?",
    answer:
      "Never rely solely on screenshots or forwarded PDFs. Cross-check seller identity against registered deeds, obtain certified copies or EC records from Kaveri Online (for Karnataka), verify Khata records via official municipal portals (e-Aasthi / e-Swathu), and engage an independent property advocate.",
  },
  {
    id: "safety-advance",
    category: "Safety",
    question: "Should I pay an advance before visiting a property?",
    answer:
      "No. Never pay visiting fees, gate-pass deposits, token advances, or booking amounts before physically inspecting the property, meeting the verified representative, and reviewing preliminary ownership documents.",
  },
  {
    id: "safety-report",
    category: "Safety",
    question: "How can I report suspicious listings?",
    answer:
      "Visit our Safety Center (/safety#report) or Property Listing Policy (/listing-policy#report) to submit the listing ID, URL, and details. You will receive a reference number while our moderation team reviews the report.",
  },

  // Platform
  {
    id: "platform-what-is",
    category: "Platform",
    question: "What is NammaBhoomi?",
    answer:
      "NammaBhoomi (ನಮ್ಮ ಭೂಮಿ) is a Karnataka-first real estate technology platform with two connected experiences: a Real Estate Agency Operating System (inventory, CRM, team workflows, deals, calculators, and branded storefronts) and public property discovery for residential, commercial, and land listings.",
  },
  {
    id: "platform-help-agencies",
    category: "Platform",
    question: "How does NammaBhoomi help real estate agencies?",
    answer:
      "Approved agencies get a tenant-isolated digital workspace ('Your Agency. Your Properties. Your Digital Workspace.') to manage sale, rent, and lease inventory, track customer enquiries in a CRM pipeline, coordinate agents and service providers, track deals and commissions, and publish a branded public property catalogue.",
  },
  {
    id: "platform-agency-catalogue",
    category: "Platform",
    question: "How can an agency create its own property catalogue?",
    answer:
      "Agencies register via /register with business details and RERA documentation. Once approved, the agency customizes its storefront branding in the dashboard and publishes customer-visible listings to its shareable /<slug> public catalogue URL.",
  },
  {
    id: "platform-customer-enquire",
    category: "Platform",
    question: "How can customers enquire about a property?",
    answer:
      "Customers can browse public listings on /properties or an agency's /<slug> storefront without signing in, open any property detail page, and submit the enquiry form or use the agency's published phone or WhatsApp link.",
  },
  {
    id: "platform-qr-sharing",
    category: "Platform",
    question: "How does QR property sharing work?",
    answer:
      "Every approved agency receives a QR code in its dashboard linked to its live public property catalogue URL. Scanning the QR code opens the agency's current customer-visible listings and direct enquiry form without needing printed brochures.",
  },
  {
    id: "platform-owner",
    category: "Platform",
    question: "Is NammaBhoomi a property owner?",
    answer:
      "No. NammaBhoomi is a real estate marketplace and agency workspace platform. Properties listed on the site are marketed by independent agencies and property owners, not owned or sold by NammaBhoomi.",
  },
  {
    id: "platform-guarantee",
    category: "Platform",
    question: "Does NammaBhoomi guarantee property ownership or RERA approval?",
    answer:
      "No. While agencies upload RERA details during onboarding and listings undergo basic portal moderation checks, listing visibility on NammaBhoomi does not guarantee legal title, municipal compliance, or property availability. Independent verification is always essential.",
  },
  {
    id: "platform-support",
    category: "Platform",
    question: "How can I contact support?",
    answer:
      "Use our Contact Us page (/contact) to submit a categorized support enquiry and receive a tracked reference number, or email the configured support address shown in the website footer.",
  },
];

export default function FaqPage() {
  const jsonLd = wrapJsonLdGraph([
    buildBreadcrumbSchema([
      { name: "Home", path: "/" },
      { name: "FAQ", path: "/faq" },
    ]),
    buildWebPageSchema({
      path: "/faq",
      name: `${FAQ_TITLE} | NammaBhoomi`,
      description: FAQ_DESCRIPTION,
    }),
    buildFaqSchema(FAQ_ITEMS),
  ]);

  return (
    <div className={styles.pageShell} id="top">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeJsonLd(jsonLd) }} />
      <PlatformHeader />
      <main className={styles.main} id="main-content" tabIndex={-1}>
        <PageBreadcrumb items={[{ label: "Home", href: "/" }, { label: "FAQ" }]} />

        <header className={styles.heroCard}>
          <p className={styles.heroEyebrow}>HELP &amp; CLARITY</p>
          <h1 className={styles.heroTitle}>
            Frequently Asked <em>Questions.</em>
          </h1>
          <p className={styles.heroLead}>
            Clear, accurate answers grounded in how NammaBhoomi works across property discovery, agency workspaces, account privacy, and safety due diligence.
          </p>
        </header>

        <FAQAccordion items={FAQ_ITEMS} />

        <section className={`${styles.editorialBand} ${styles.sectionSpace}`} aria-label="Further help links">
          <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: 18 }}>
            <div>
              <p className="kicker" style={{ margin: "0 0 6px" }}>NEED MORE DETAIL?</p>
              <h2 style={{ fontFamily: "var(--serif)", fontSize: 24, fontWeight: 500, margin: "0 0 6px" }}>
                Still have a specific question?
              </h2>
              <p style={{ margin: 0, fontSize: 14, color: "var(--nb-text-secondary)" }}>
                Reach our team directly or explore our Karnataka Legal &amp; Document Property Guide.
              </p>
            </div>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 10 }}>
              <Link href="/contact" className={styles.submitBtn}>
                Contact Support <span aria-hidden="true">→</span>
              </Link>
              <Link href="/guide" className={styles.secondaryLink}>
                Karnataka Property Guide
              </Link>
              <Link href="/safety#report" className={styles.secondaryLink}>
                Report a Listing
              </Link>
            </div>
          </div>
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}
