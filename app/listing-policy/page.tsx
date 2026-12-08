import type { Metadata } from "next";
import Link from "next/link";
import { LegalPageLayout } from "@/components/trust/legal-page-layout";
import { LegalSection } from "@/components/trust/legal-section";
import { ReportListingForm } from "@/components/trust/report-listing-form";
import { SITE_NAME } from "@/lib/site-config";

export const metadata: Metadata = {
  title: "Property Listing Policy",
  description:
    "Standards, RERA declarations, photography rules, pricing honesty, duplicate listing rules, and moderation enforcement for property listings on NammaBhoomi.",
  alternates: { canonical: "/listing-policy" },
  openGraph: {
    title: "Property Listing Policy | NammaBhoomi",
    description:
      "Rules for publishing residential, commercial, and land properties on NammaBhoomi and reporting listing violations.",
    url: "/listing-policy",
    type: "website",
  },
};

const SECTIONS = [
  { id: "who-can-list", number: 1, title: "Who Can List Properties" },
  { id: "ownership-authorization", number: 2, title: "Property Ownership and Authorization" },
  { id: "required-information", number: 3, title: "Required Listing Information" },
  { id: "photographs", number: 4, title: "Property Photographs" },
  { id: "accurate-pricing", number: 5, title: "Accurate Pricing" },
  { id: "location-accuracy", number: 6, title: "Location Accuracy" },
  { id: "prohibited-listings", number: 7, title: "Prohibited Listings" },
  { id: "duplicate-listings", number: 8, title: "Duplicate Listings" },
  { id: "misleading-information", number: 9, title: "Misleading Information" },
  { id: "rera-compliance", number: 10, title: "RERA Compliance Where Applicable" },
  { id: "listing-review", number: 11, title: "Listing Review" },
  { id: "listing-removal", number: 12, title: "Listing Removal" },
  { id: "reporting-violations", number: 13, title: "Reporting Violations" },
];

export default async function ListingPolicyPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const query = await searchParams;

  return (
    <LegalPageLayout
      eyebrow="MARKETPLACE STANDARDS"
      title="Property Listing"
      accentWord="Policy."
      subtitle="Standards every real estate agency and contributor must follow so buyers and tenants encounter accurate pricing, genuine photographs, clear location data, and compliant project disclosures."
      breadcrumbLabel="Listing Policy"
      sections={SECTIONS}
    >
      <LegalSection id="who-can-list" number={1} title="Who Can List Properties">
        <p>
          Public property listings on {SITE_NAME} are published through approved agency workspaces. Agencies apply via{" "}
          <Link href="/register">Agency Registration</Link> with valid contact details and a PDF or JPG RERA certificate, and must receive platform administrator approval before publishing listings to the public catalog.
        </p>
      </LegalSection>

      <LegalSection id="ownership-authorization" number={2} title="Property Ownership and Authorization">
        <p>
          An agency may only publish a property with genuine authorization from the property owner, developer, or lawful power-of-attorney holder. Agencies must record truthful owner contact information within their private workspace and ensure they are permitted to market the asset.
        </p>
      </LegalSection>

      <LegalSection id="required-information" number={3} title="Required Listing Information">
        <p>
          Every property submission should include accurate core parameters supported by the platform schema:
        </p>
        <ul>
          <li><strong>Classification:</strong> Intent (sale or rent), category (residential, commercial, or land), and property type (Apartment, Villa, Independent House, Plot, Office, etc.).</li>
          <li><strong>Financial &amp; Area Metrics:</strong> Asking price or monthly rent, total area in square feet (plus carpet or super built-up area where available), security deposit and maintenance charges for rentals.</li>
          <li><strong>Location &amp; Specs:</strong> Locality, city, 6-digit Indian PIN code, address details inside workspace, bedrooms/bathrooms/floors/parking where applicable, and transparent listing status.</li>
        </ul>
      </LegalSection>

      <LegalSection id="photographs" number={4} title="Property Photographs">
        <p>
          Uploaded photos (JPEG, PNG, or WebP up to 5 MB each) must clearly depict the listed property, interior rooms, building exterior, or parcel. Do not upload stock images unrelated to the property, heavily cropped third-party competitor watermarks, blurry screenshots, or misleading promotional banners disguised as real rooms.
        </p>
      </LegalSection>

      <LegalSection id="accurate-pricing" number={5} title="Accurate Pricing">
        <p>
          Prices must reflect the realistic total asking consideration or monthly lease rent rather than &ldquo;1 Rupee&rdquo; placeholders, undisclosed per-sq-ft fragments presented as full property prices, or bait pricing intended solely to harvest buyer telephone numbers. Clearly toggle negotiability honestly.
        </p>
      </LegalSection>

      <LegalSection id="location-accuracy" number={6} title="Location Accuracy">
        <p>
          Agencies must enter the true locality, city, PIN code, and accurate map pin coordinates so the approximate public neighbourhood map and nearby amenity distance estimates are truthful. Misrepresenting a suburban layout as a prime central locality is prohibited.
        </p>
      </LegalSection>

      <LegalSection id="prohibited-listings" number={7} title="Prohibited Listings">
        <ul>
          <li>Properties under court restraint, attachment, or known unresolved litigation misrepresented as litigation-free.</li>
          <li>Fictitious, already sold, or already rented properties kept live strictly as lead bait.</li>
          <li>Protected government land, encroached parcels, or properties marketed without owner consent.</li>
          <li>Unlawful housing discrimination, deceptive financial promises, or off-platform spam solicitations.</li>
        </ul>
      </LegalSection>

      <LegalSection id="duplicate-listings" number={8} title="Duplicate Listings">
        <p>
          Do not post repeated identical listings to crowd search results. Additionally, {SITE_NAME} includes duplicate owner-phone checks across agency workspaces to warn or block unauthorized cross-agency duplication of an owner’s listing without coordination.
        </p>
      </LegalSection>

      <LegalSection id="misleading-information" number={9} title="Misleading Information">
        <p>
          Claims regarding Khata status (e.g., A-Khata vs B-Khata), title document status, encumbrances, building plan approvals, land conversion status, road width, or possession dates must accurately reflect documents currently available from the owner/developer rather than unverified assumptions.
        </p>
      </LegalSection>

      <LegalSection id="rera-compliance" number={10} title="RERA Compliance Where Applicable">
        <p>
          Under the Real Estate (Regulation and Development) Act, 2016, qualifying ongoing projects and property agents must hold valid state RERA registrations. Our platform enforces RERA status declarations for new-booking sale listings — agencies must accurately record either a valid RERA project registration number or an applicable claimed RERA exemption reason rather than bypassing statutory disclosures.
        </p>
      </LegalSection>

      <LegalSection id="listing-review" number={11} title="Listing Review">
        <p>
          New agencies require admin approval before public exposure, and platform administrators may control `publicly_visible` moderation status on individual listings. Remember that administrative review checks portal completeness and policy alignment — it is not a legal title guarantee.
        </p>
      </LegalSection>

      <LegalSection id="listing-removal" number={12} title="Listing Removal">
        <p>
          Listings may be hidden from public catalog, marked withdrawn/rejected, or permanently deleted by the owning agency or platform administration when transactions close, owner authorization is revoked, policy violations are confirmed, or RERA credentials lapse.
        </p>
      </LegalSection>

      <LegalSection id="reporting-violations" number={13} title="Reporting Violations">
        <p>
          Anyone can report a suspicious, sold, duplicate, or inaccurate listing using the form below or via our{" "}
          <Link href="/safety#report">Safety Center</Link>. Include the listing ID or URL and clear specifics so our team can investigate promptly.
        </p>
      </LegalSection>

      <ReportListingForm
        initialListing={query.listing || ""}
        initialAgency={query.agency || ""}
      />
    </LegalPageLayout>
  );
}
