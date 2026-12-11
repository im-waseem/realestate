import Link from "next/link";
import { BrandMark } from "@/components/brand-mark";
import { DEMO_MODE } from "@/lib/demo/config";
import { BUSINESS_EMAIL, SITE_NAME, SOCIAL_LINKS } from "@/lib/site-config";

export function SiteFooter({
  year = new Date().getFullYear(),
  agencyName,
  realEstateGuideEnabled = false,
  businessEmail = BUSINESS_EMAIL,
}: {
  year?: number;
  agencyName?: string;
  realEstateGuideEnabled?: boolean;
  businessEmail?: string;
}) {
  return (
    <footer className="nb-footer">
      <div className="nb-footer-inner">
        <div className="nb-footer-grid">
          <div className="nb-footer-brand-col">
            <Link href="/" className="nb-footer-brand" aria-label={`${agencyName || SITE_NAME} home`}>
              <BrandMark size={36} />
              <span>
                <strong>{agencyName || "NAMMABHOOMI"}</strong>
                <small>{agencyName ? "AGENCY WORKSPACE" : "REAL ESTATE MARKETPLACE"}</small>
              </span>
            </Link>
            <p className="nb-footer-tagline">
              Thoughtful spaces, verified land &amp; homes, and transparent property discovery across Karnataka and India.
            </p>
            <div style={{ marginTop: 14, fontSize: 12.5, color: "var(--nb-footer-muted)" }}>
              <a href={`mailto:${businessEmail}`} style={{ color: "var(--nb-footer-text)", textDecoration: "underline" }}>
                {businessEmail}
              </a>
            </div>
            {SOCIAL_LINKS.length > 0 && (
              <div className="nb-footer-socials" aria-label="Official social media links">
                {SOCIAL_LINKS.map((item) => (
                  <a key={item.label} href={item.href} target="_blank" rel="noopener noreferrer">
                    {item.label}
                  </a>
                ))}
              </div>
            )}
          </div>

          <div className="nb-footer-col">
            <p className="nb-footer-col-title">Company</p>
            <nav aria-label="Company navigation">
              <Link href="/about">About Us</Link>
              <Link href="/features">Agency Software</Link>
              <Link href="/guide">Karnataka Guide</Link>
              <Link href="/contact">Contact Us</Link>
              <Link href="/faq">FAQ</Link>
              {!DEMO_MODE && agencyName && realEstateGuideEnabled && (
                <Link href="/dashboard#guide">Property Guide</Link>
              )}
            </nav>
          </div>

          <div className="nb-footer-col">
            <p className="nb-footer-col-title">Explore</p>
            <nav aria-label="Explore properties">
              {agencyName ? (
                <>
                  <Link href="/dashboard">Workspace overview</Link>
                  <Link href={DEMO_MODE ? "/dashboard#properties" : "/dashboard/properties"}>My properties</Link>
                  <Link href={DEMO_MODE ? "/dashboard#properties" : "/dashboard/properties/new"}>Add a property</Link>
                  <Link href="/properties">Browse agency catalog</Link>
                </>
              ) : (
                <>
                  <Link href="/properties/buy">Buy Properties</Link>
                  <Link href="/properties/rent">Rent Properties</Link>
                  <Link href="/properties/lease">Lease Properties</Link>
                  <Link href="/properties/bengaluru">Bengaluru Properties</Link>
                  <Link href="/register">Register Agency</Link>
                </>
              )}
            </nav>
          </div>

          <div className="nb-footer-col">
            <p className="nb-footer-col-title">Legal</p>
            <nav aria-label="Legal policies">
              <Link href="/privacy-policy">Privacy Policy</Link>
              <Link href="/terms-and-conditions">Terms &amp; Conditions</Link>
              <Link href="/disclaimer">Real Estate Disclaimer</Link>
              <Link href="/listing-policy">Property Listing Policy</Link>
              <Link href="/cookie-policy">Cookie Policy</Link>
            </nav>
          </div>

          <div className="nb-footer-col">
            <p className="nb-footer-col-title">Support</p>
            <nav aria-label="Support and trust">
              <Link href="/faq">Help Center &amp; FAQ</Link>
              <Link href="/safety">Safety Center</Link>
              <Link href="/safety#report">Report a Listing</Link>
              <Link href="/contact">Contact Support</Link>
              <Link href="/privacy-policy#privacy-request">Privacy &amp; Deletion Request</Link>
            </nav>
          </div>
        </div>

        <div className="nb-footer-bottom">
          <span>© {year} {agencyName || SITE_NAME}. All rights reserved.</span>
          <div className="nb-footer-legal">
            <Link href="/privacy-policy">Privacy</Link>
            <Link href="/terms-and-conditions">Terms</Link>
            <Link href="/safety">Safety</Link>
            <a href="#top">Back to top ↑</a>
          </div>
        </div>
      </div>
    </footer>
  );
}
