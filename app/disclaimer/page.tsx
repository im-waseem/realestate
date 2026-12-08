import type { Metadata } from "next";
import Link from "next/link";
import { LegalPageLayout } from "@/components/trust/legal-page-layout";
import { LegalSection } from "@/components/trust/legal-section";
import { SITE_NAME } from "@/lib/site-config";

export const metadata: Metadata = {
  title: "Real Estate Disclaimer",
  description:
    "Important real estate disclaimers regarding third-party property listings, RERA verification, pricing, photographs, financial tools, and independent due diligence.",
  alternates: { canonical: "/disclaimer" },
  openGraph: {
    title: "Real Estate Disclaimer | NammaBhoomi",
    description:
      "Understand listing contributor responsibility, independent document verification, and what NammaBhoomi does and does not verify.",
    url: "/disclaimer",
    type: "website",
  },
};

const SECTIONS = [
  { id: "third-party-listings", number: 1, title: "Third-Party Property Information" },
  { id: "pricing-availability", number: 2, title: "Prices and Availability" },
  { id: "photographs-media", number: 3, title: "Property Photographs and Renderings" },
  { id: "title-due-diligence", number: 4, title: "Independent Title and Document Verification" },
  { id: "rera-approvals", number: 5, title: "RERA Registration and Municipal Approvals" },
  { id: "no-listing-guarantee", number: 6, title: "Accuracy and Listing Approval Scope" },
  { id: "physical-inspection", number: 7, title: "Inspect Before Financial Commitments" },
  { id: "calculators-guides", number: 8, title: "Calculators, Estimates, and Property Guides" },
  { id: "legal-financial-advice", number: 9, title: "Independent Legal and Financial Advice" },
  { id: "platform-responsibilities", number: 10, title: "Our Responsibilities & Statutory Boundaries" },
];

export default function DisclaimerPage() {
  return (
    <LegalPageLayout
      eyebrow="DISCLOSURE & DUE DILIGENCE"
      title="Real Estate"
      accentWord="Disclaimer."
      subtitle="Clear disclosures on third-party property listings, independent verification expectations, financial calculators, and NammaBhoomi's role as a marketplace technology platform."
      breadcrumbLabel="Disclaimer"
      sections={SECTIONS}
    >
      <LegalSection id="third-party-listings" number={1} title="Third-Party Property Information">
        <p>
          Property descriptions, floor areas, plot dimensions, amenities, furnishing status, road width, possession timelines, and RERA remarks displayed on {SITE_NAME} are provided by registered real estate agencies, property owners, or listing contributors. Each listing contributor remains solely accountable for the factual accuracy of its submissions.
        </p>
      </LegalSection>

      <LegalSection id="pricing-availability" number={2} title="Prices and Availability">
        <p>
          Quoted sale prices, monthly rents, security deposits, maintenance charges, negotiability notes, and property availability status can change without advance notice or become outdated while offline negotiations progress. Always confirm current pricing, statutory charges, GST (where applicable), stamp duty, and registration costs directly with the seller or authorised agency.
        </p>
      </LegalSection>

      <LegalSection id="photographs-media" number={3} title="Property Photographs and Renderings">
        <p>
          Photographs uploaded to listings may show property conditions at the time of photography, staging furniture not included in a sale, or model flats/artistic representations supplied by a developer or agency. Uploaded photos may not reflect wear, renovations, neighbouring construction, or current occupancy.
        </p>
      </LegalSection>

      <LegalSection id="title-due-diligence" number={4} title="Independent Title and Document Verification">
        <p>
          You must independently verify ownership and chain of title before paying any booking token, advance, or deposit. Common documents to inspect with your legal advisor include original registered sale/mother deeds, Encumbrance Certificate (EC), latest property tax receipts, Khata / e-Aasthi / e-Swathu extracts, RTC/Pahani, conversion orders (DC conversion where agricultural land was converted), and sanctioned plans.
        </p>
      </LegalSection>

      <LegalSection id="rera-approvals" number={5} title="RERA Registration and Municipal Approvals">
        <p>
          While {SITE_NAME} collects RERA registration numbers during agency onboarding and requires RERA status disclosure for new-booking sale listings, buyers should independently verify project and agent registration numbers, validity periods, sanctioned plans, Commencement Certificates (CC), and Occupancy Certificates (OC) directly on official state RERA and municipal portals (such as K-RERA).
        </p>
      </LegalSection>

      <LegalSection id="no-listing-guarantee" number={6} title="Accuracy and Listing Approval Scope">
        <p>
          {SITE_NAME} moderates agency onboarding and listing visibility for completeness and policy compliance, and provides technical checks such as duplicate owner phone conflict detection inside platform workspaces. However, {SITE_NAME} does not conduct physical land surveys, legal title audits, or structural inspections, and does not guarantee the legal validity, marketability of title, or accuracy of every third-party listing.
        </p>
      </LegalSection>

      <LegalSection id="physical-inspection" number={7} title="Inspect Before Financial Commitments">
        <p>
          Never rely solely on online photographs, map pins (which show approximate property neighbourhoods rather than legal boundary lines), or verbal claims. Physically visit the site, inspect boundaries and access roads, and meet the owner or verified agency representative before committing funds. See our{" "}
          <Link href="/safety">Safety &amp; Fraud Prevention Center</Link> for practical red flags.
        </p>
      </LegalSection>

      <LegalSection id="calculators-guides" number={8} title="Calculators, Estimates, and Property Guides">
        <p>
          Financial tools available in the workspace (EMI calculator, affordability estimator, loan eligibility estimator, prepayment impact calculator, stamp duty estimator, area converter, and rental yield calculator) and articles in the{" "}
          <Link href="/guide">Karnataka Real Estate Guide</Link> are for general educational and planning purposes only. They use simplified assumptions and exclude bank processing fees, dynamic interest revisions, legal charges, and parcel-specific statutory assessments.
        </p>
      </LegalSection>

      <LegalSection id="legal-financial-advice" number={9} title="Independent Legal and Financial Advice">
        <p>
          Nothing on {SITE_NAME} constitutes legal advice, conveyancing counsel, investment recommendation, tax guidance, or guaranteed mortgage approval. Consult a qualified real estate advocate, licensed surveyor, and regulated banking/HFC representative for advice tailored to your transaction.
        </p>
      </LegalSection>

      <LegalSection id="platform-responsibilities" number={10} title="Our Responsibilities & Statutory Boundaries">
        <p>
          {SITE_NAME} takes responsibility for operating our marketplace access controls cleanly, maintaining agency workspace isolation, handling reported policy violations and DPDP privacy requests in good faith, and presenting clear disclosures regarding approximate maps and contributor-supplied data. Nothing in this Disclaimer limits or excludes any statutory liability or consumer protection right that cannot lawfully be waived or excluded under Indian law.
        </p>
      </LegalSection>
    </LegalPageLayout>
  );
}
