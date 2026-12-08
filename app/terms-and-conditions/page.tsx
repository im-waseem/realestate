import type { Metadata } from "next";
import Link from "next/link";
import { LegalPageLayout } from "@/components/trust/legal-page-layout";
import { LegalSection } from "@/components/trust/legal-section";
import { BUSINESS_EMAIL, SITE_NAME } from "@/lib/site-config";

export const metadata: Metadata = {
  title: "Terms & Conditions",
  description:
    "Terms governing use of the Namma Boomi real estate discovery marketplace and agency workspace platform in India.",
  alternates: { canonical: "/terms-and-conditions" },
  openGraph: {
    title: "Terms & Conditions | Namma Boomi",
    description:
      "Rules, responsibilities, property listing terms, and legal disclaimers for buyers, sellers, agents, and visitors on Namma Boomi.",
    url: "/terms-and-conditions",
    type: "website",
  },
};

const SECTIONS = [
  { id: "acceptance", number: 1, title: "Acceptance of Terms" },
  { id: "about-platform", number: 2, title: "About Namma Boomi" },
  { id: "platform-services", number: 3, title: "Platform Services" },
  { id: "eligibility", number: 4, title: "User Eligibility" },
  { id: "account-registration", number: 5, title: "Account Registration" },
  { id: "user-responsibilities", number: 6, title: "User Responsibilities" },
  { id: "listing-rules", number: 7, title: "Property Listing Rules" },
  { id: "ownership-authorization", number: 8, title: "Property Ownership and Authorization" },
  { id: "accuracy-of-info", number: 9, title: "Accuracy of Property Information" },
  { id: "images-and-media", number: 10, title: "Property Images and Media" },
  { id: "enquiries-comms", number: 11, title: "Property Enquiries and Communication" },
  { id: "buyer-responsibilities", number: 12, title: "Buyer Responsibilities" },
  { id: "seller-agent-responsibilities", number: 13, title: "Seller and Agent Responsibilities" },
  { id: "real-estate-transactions", number: 14, title: "Real Estate Transactions" },
  { id: "pricing-and-ads", number: 15, title: "Pricing and Advertisements" },
  { id: "prohibited-activities", number: 16, title: "Prohibited Activities" },
  { id: "fraudulent-listings", number: 17, title: "Fraudulent Listings" },
  { id: "intellectual-property", number: 18, title: "Intellectual Property" },
  { id: "third-party-services", number: 19, title: "Third-Party Services" },
  { id: "platform-availability", number: 20, title: "Platform Availability" },
  { id: "limitation-of-liability", number: 21, title: "Limitation of Liability" },
  { id: "indemnification", number: 22, title: "Indemnification" },
  { id: "suspension-termination", number: 23, title: "Account Suspension and Termination" },
  { id: "dispute-resolution", number: 24, title: "Dispute Resolution" },
  { id: "governing-law", number: 25, title: "Governing Law and Jurisdiction" },
  { id: "changes-to-terms", number: 26, title: "Changes to Terms" },
  { id: "contact-information", number: 27, title: "Contact Information" },
];

export default function TermsAndConditionsPage() {
  return (
    <LegalPageLayout
      eyebrow="PLATFORM GOVERNANCE · TERMS OF USE"
      title="Terms &"
      accentWord="Conditions."
      subtitle="Clear rules explaining how Namma Boomi operates as a real estate discovery marketplace and agency workspace, what buyers and agents are responsible for verifying, and the boundaries of platform liability."
      breadcrumbLabel="Terms & Conditions"
      sections={SECTIONS}
    >
      <LegalSection id="acceptance" number={1} title="Acceptance of Terms">
        <p>
          By browsing {SITE_NAME}, submitting a property enquiry, registering an agency account, or accessing any tool or guide on the platform, you agree to be bound by these Terms &amp; Conditions and acknowledge our{" "}
          <Link href="/privacy-policy">Privacy Policy</Link>. If you do not agree, please discontinue using the platform.
        </p>
      </LegalSection>

      <LegalSection id="about-platform" number={2} title="About Namma Boomi">
        <p>
          {SITE_NAME} is a real estate discovery and agency workspace marketplace. It enables approved real estate agencies to publish property listings, share agency catalogs via dedicated links or QR pages, manage customer enquiries and internal deal records, and connect buyers or tenants with agencies.
        </p>
        <p>
          Unless explicitly stated otherwise in a separate written contract signed by {SITE_NAME}, {SITE_NAME} is not a property owner, real estate developer, escrow holder, legal advisor, or counterparty to any property sale, purchase, lease, or financing transaction.
        </p>
      </LegalSection>

      <LegalSection id="platform-services" number={3} title="Platform Services">
        <ul>
          <li>Public property catalog search across residential, commercial, and land categories.</li>
          <li>Dedicated public agency catalogs, property detail views, approximate neighbourhood maps, and QR enquiry forms.</li>
          <li>Private workspace portals for approved agencies covering inventory, customer requirements, commission tracking, and optional loan intake or calculator tools.</li>
          <li>An informational <Link href="/guide">Karnataka Real Estate Guide</Link> explaining common terminology, records, and workflows.</li>
        </ul>
      </LegalSection>

      <LegalSection id="eligibility" number={4} title="User Eligibility">
        <p>
          You must be at least 18 years of age and legally competent to contract under the Indian Contract Act, 1872 to register an agency account, submit listings, or send formal property enquiries through {SITE_NAME}. If registering on behalf of a firm, LLP, or company, you confirm that you have authority to bind that entity.
        </p>
      </LegalSection>

      <LegalSection id="account-registration" number={5} title="Account Registration">
        <p>
          Agencies requesting a workspace must provide truthful business contact details, valid RERA agent/firm registration details, and a genuine PDF or JPG RERA certificate. All agency registrations remain pending until reviewed by a platform administrator. We reserve the right to approve, reject, or request additional clarification for any onboarding submission.
        </p>
      </LegalSection>

      <LegalSection id="user-responsibilities" number={6} title="User Responsibilities">
        <p>
          Account holders are responsible for keeping login credentials confidential (with a minimum 12-character password), controlling team member access within their agency workspace, and immediately notifying us if unauthorised access is suspected.
        </p>
      </LegalSection>

      <LegalSection id="listing-rules" number={7} title="Property Listing Rules">
        <p>
          All property listings must comply with our <Link href="/listing-policy">Property Listing Policy</Link>, including accurate descriptions, truthful pricing and area measurements, clear property status updates (published, sold, rented, withdrawn), and prohibition of duplicate or misleading ads.
        </p>
      </LegalSection>

      <LegalSection id="ownership-authorization" number={8} title="Property Ownership and Authorization">
        <p>
          Only property owners or duly authorised real estate agencies with consent from the legal owner may publish a property on {SITE_NAME}. Although our platform includes safeguards such as duplicate owner-phone checks across competing workspaces, we do not verify every underlying title deed or mandate. The listing agency bears full responsibility for proving owner authorization if challenged.
        </p>
      </LegalSection>

      <LegalSection id="accuracy-of-info" number={9} title="Accuracy of Property Information">
        <p>
          Property details, pricing, possession status, RERA registration numbers, exemption claims, Khata/title remarks, amenities, and measurements are entered by the listing agency or contributor. <strong>A listing appearing on {SITE_NAME} does not guarantee that the property is legally clear, available, accurately priced, or compliant with municipal or RERA rules.</strong>
        </p>
        <p>
          Approval of a listing or agency workspace for public visibility indicates administrative moderation review of submitted portal inputs — we do <strong>not</strong> represent or warrant that every property has undergone independent legal or physical verification.
        </p>
      </LegalSection>

      <LegalSection id="images-and-media" number={10} title="Property Images and Media">
        <p>
          Agencies uploading images represent that they own the photographs or have lawful permission to display them, that the media depicts the actual listed property (or clearly marks representative images where applicable), and that files do not infringe copyright, privacy, or contain malicious code.
        </p>
      </LegalSection>

      <LegalSection id="enquiries-comms" number={11} title="Property Enquiries and Communication">
        <p>
          When visitors submit an enquiry on a property or agency page, their contact information and message are routed to that agency. Visitors must submit genuine enquiries and must not send automated spam, abusive language, or harvesting requests. Agencies must use enquiry details solely to respond to the property interest expressed by the visitor.
        </p>
      </LegalSection>

      <LegalSection id="buyer-responsibilities" number={12} title="Buyer Responsibilities">
        <p>
          Buyers, tenants, and investors are solely responsible for conducting independent legal, technical, and financial due diligence before paying token money, booking amounts, deposits, or executing any deed. Specifically, you should:
        </p>
        <ul>
          <li>Verify original title deeds, sale/mother deeds, Encumbrance Certificate (EC), RTC/Pahani, Khata / e-Aasthi / e-Swathu, and tax-paid receipts.</li>
          <li>Independently verify applicable <strong>RERA</strong> registration details directly on the official state portal (such as K-RERA for Karnataka projects).</li>
          <li>Physically inspect the property and verify identity and authorization of the seller/owner and agent.</li>
          <li>Seek advice from a qualified property advocate before transferring funds or signing agreements.</li>
        </ul>
      </LegalSection>

      <LegalSection id="seller-agent-responsibilities" number={13} title="Seller and Agent Responsibilities">
        <p>
          Sellers and agencies must maintain accurate status updates so sold, rented, or withdrawn listings are promptly removed from public visibility, disclose true RERA status for applicable new-booking projects, and comply with the Real Estate (Regulation and Development) Act, 2016 and relevant state RERA rules where applicable.
        </p>
      </LegalSection>

      <LegalSection id="real-estate-transactions" number={14} title="Real Estate Transactions">
        <p>
          Any agreement to sell, sale deed, lease/rental contract, token receipt, commission arrangement, or home-loan application occurs solely between the relevant buyer, seller, landlord, tenant, agency, or financial institution. {SITE_NAME} does not hold purchase monies in escrow, draft binding conveyance deeds, or guarantee performance by any transaction party.
        </p>
      </LegalSection>

      <LegalSection id="pricing-and-ads" number={15} title="Pricing and Advertisements">
        <p>
          Currently, {SITE_NAME} does not process online consumer checkouts, paid subscriptions, or paid featured-ad billing on the platform. If paid plans or promotional features are introduced in the future, applicable pricing and billing terms will be published clearly before any charge applies. Financial calculators on the site provide indicative estimates only.
        </p>
      </LegalSection>

      <LegalSection id="prohibited-activities" number={16} title="Prohibited Activities">
        <ul>
          <li>Posting fake properties, bait pricing, or properties already sold/leased to collect buyer leads.</li>
          <li>Scraping, harvesting personal phone numbers/emails, or bypassing authentication/rate-limiting controls.</li>
          <li>Requesting non-refundable booking advances or viewing fees before physical property inspection.</li>
          <li>Uploading copyrighted third-party watermarked images without license or uploading unlawful/defamatory content.</li>
        </ul>
      </LegalSection>

      <LegalSection id="fraudulent-listings" number={17} title="Fraudulent Listings">
        <p>
          {SITE_NAME} maintains a moderation queue and public reporting workflow. If you encounter suspicious payment requests, impersonation, or deceptive listings, report them immediately through our{" "}
          <Link href="/safety#report">Safety Center</Link>. We may hide listings or suspend accounts pending investigation.
        </p>
      </LegalSection>

      <LegalSection id="intellectual-property" number={18} title="Intellectual Property">
        <p>
          The {SITE_NAME} name, logo mark, software interface, layout design, compiled guide articles, and codebase belong to {SITE_NAME} or its licensors. Agency logos and property photos remain the property of their respective agencies or rights holders, who grant {SITE_NAME} a limited license to host and display them for operating the marketplace.
        </p>
      </LegalSection>

      <LegalSection id="third-party-services" number={19} title="Third-Party Services">
        <p>
          Maps, postal PIN code lookups, neighbourhood amenities, and external links (such as Bhoomi, Kaveri, K-RERA, e-Aasthi, and e-Swathu government portals) rely on third-party systems outside our direct control. We cannot guarantee uninterrupted uptime or accuracy of external portals.
        </p>
      </LegalSection>

      <LegalSection id="platform-availability" number={20} title="Platform Availability">
        <p>
          We aim for reliable platform operation but may perform maintenance, updates, or security hardening that temporarily interrupts access. We do not guarantee uninterrupted, error-free availability at all times.
        </p>
      </LegalSection>

      <LegalSection id="limitation-of-liability" number={21} title="Limitation of Liability">
        <p>
          To the fullest extent permitted by applicable Indian law, {SITE_NAME} shall not be liable for indirect, incidental, consequential, or transaction losses arising from third-party listings, agency conduct, failed property negotiations, or reliance on informational guides or calculators. Nothing in these Terms excludes or limits any liability that cannot legally be excluded under Indian statutory law, including liability for fraud or wilful misconduct directly attributable to the platform operator.
        </p>
      </LegalSection>

      <LegalSection id="indemnification" number={22} title="Indemnification">
        <p>
          Agencies and listing contributors agree to indemnify and hold {SITE_NAME} harmless against third-party claims, regulatory penalties, or disputes arising out of inaccurate listing claims, lack of owner authorization, RERA non-compliance, or infringement of intellectual property in uploaded media.
        </p>
      </LegalSection>

      <LegalSection id="suspension-termination" number={23} title="Account Suspension and Termination">
        <p>
          Platform administrators may reject pending registrations, withdraw public property visibility, suspend an agency workspace, or deactivate user accounts for policy violations, suspected fraud, expired/invalid RERA credentials, or repeated duplicate/misleading listings.
        </p>
      </LegalSection>

      <LegalSection id="dispute-resolution" number={24} title="Dispute Resolution">
        <p>
          If you have a dispute concerning platform services, please write to{" "}
          <a href={`mailto:${BUSINESS_EMAIL}`}>{BUSINESS_EMAIL}</a> or via our{" "}
          <Link href="/contact">Contact Us</Link> page so we can review and attempt to resolve the concern in good faith. Disputes solely between buyers, sellers, landlords, tenants, and agencies remain between those respective parties.
        </p>
      </LegalSection>

      <LegalSection id="governing-law" number={25} title="Governing Law and Jurisdiction">
        <p>
          These Terms &amp; Conditions are governed by the laws of the Republic of India. Subject to statutory consumer forum protections where applicable, courts having competent jurisdiction in Bengaluru, Karnataka shall handle legal proceedings arising out of these Terms.
        </p>
      </LegalSection>

      <LegalSection id="changes-to-terms" number={26} title="Changes to Terms">
        <p>
          We may revise these Terms periodically. Updated versions are posted on this page with an updated effective date and version identifier. Continued use of the marketplace after updates constitutes acceptance of the revised Terms.
        </p>
      </LegalSection>

      <LegalSection id="contact-information" number={27} title="Contact Information">
        <p>
          Questions regarding these Terms &amp; Conditions may be directed to{" "}
          <a href={`mailto:${BUSINESS_EMAIL}`}>{BUSINESS_EMAIL}</a> or submitted through our{" "}
          <Link href="/contact">Contact Us</Link> page.
        </p>
      </LegalSection>
    </LegalPageLayout>
  );
}
