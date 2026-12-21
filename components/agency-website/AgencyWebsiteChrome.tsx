import Image from "next/image";
import Link from "next/link";
import type { CSSProperties, ReactNode } from "react";
import type { PublicAgencyProfile } from "@/lib/public-agency";
import type { AgencyWebsiteConfig, WebsiteTemplateId } from "@/lib/agency-website/types";
import { getWebsiteTemplate } from "@/lib/agency-website/templates";
import {
  contrastTextForHex,
  formatWhatsAppHref,
  getTypographyStack,
  sanitizeExternalUrl,
} from "./helpers";
import styles from "./AgencyWebsite.module.css";

export type AgencyWebsiteNavKey = "home" | "properties" | "about" | "contact";

interface AgencyWebsiteChromeProps {
  agency: PublicAgencyProfile;
  config: AgencyWebsiteConfig;
  activePage: AgencyWebsiteNavKey;
  previewTemplateId?: WebsiteTemplateId | null;
  isStaffViewer?: boolean;
  children: ReactNode;
}

const TEMPLATE_CLASS: Record<WebsiteTemplateId, string> = {
  "estate-luxe": styles["tpl-estate-luxe"],
  "modern-living": styles["tpl-modern-living"],
  "urban-realty": styles["tpl-urban-realty"],
  "minimal-homes": styles["tpl-minimal-homes"],
  "signature-estates": styles["tpl-signature-estates"],
  "green-habitat": styles["tpl-green-habitat"],
  "property-finder": styles["tpl-property-finder"],
  "professional-agency": styles["tpl-professional-agency"],
};

function initials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length >= 2) return `${words[0][0]}${words[1][0]}`.toUpperCase();
  return name.slice(0, 2).toUpperCase() || "AG";
}

export function AgencyWebsiteChrome({
  agency,
  config,
  activePage,
  previewTemplateId,
  isStaffViewer = false,
  children,
}: AgencyWebsiteChromeProps) {
  const slug = agency.public_catalog_slug;
  const basePath = `/${encodeURIComponent(slug)}`;
  const activeTemplateId = previewTemplateId || config.templateId;
  const templateMeta = getWebsiteTemplate(activeTemplateId);
  const typo = getTypographyStack(config.typography);

  const phone = config.customPhone || agency.phone;
  const whatsapp = config.customWhatsApp || agency.whatsapp || phone;
  const email = config.customEmail || agency.contact_email;
  const whatsappHref = formatWhatsAppHref(
    whatsapp,
    `Hi ${agency.name}, I saw your website on NammaBhoomi and would like assistance.`,
  );
  const websiteHref = sanitizeExternalUrl(agency.website);

  const navItems: Array<{ key: AgencyWebsiteNavKey; label: string; href: string }> = [
    { key: "home", label: "Home", href: `${basePath}${previewTemplateId ? `?previewTemplate=${previewTemplateId}` : ""}` },
    { key: "properties", label: "Properties", href: `${basePath}/properties${previewTemplateId ? `?previewTemplate=${previewTemplateId}` : ""}` },
    { key: "about", label: "About", href: `${basePath}/about${previewTemplateId ? `?previewTemplate=${previewTemplateId}` : ""}` },
    { key: "contact", label: "Contact", href: `${basePath}/contact${previewTemplateId ? `?previewTemplate=${previewTemplateId}` : ""}` },
  ];

  const cssVars = {
    "--aw-primary": config.primaryColor,
    "--aw-accent": config.accentColor,
    "--aw-btn-text": contrastTextForHex(config.accentColor),
    "--aw-heading-font": typo.heading,
    "--aw-body-font": typo.body,
  } as CSSProperties;

  const isCenteredHeader = activeTemplateId === "estate-luxe" || activeTemplateId === "minimal-homes";
  const showUtilityStrip =
    activeTemplateId === "professional-agency" ||
    activeTemplateId === "estate-luxe" ||
    activeTemplateId === "property-finder";

  const logoElement = agency.logo_url ? (
    <Image
      src={agency.logo_url}
      alt={`${agency.name} logo`}
      width={38}
      height={38}
      className={styles.brandLogo}
      unoptimized
    />
  ) : (
    <span className={styles.brandMonogram} aria-hidden="true">
      {initials(agency.name)}
    </span>
  );

  // If website is explicitly unpublished and viewer is NOT staff, render clean offline message
  if (config.published === false && !isStaffViewer && !previewTemplateId) {
    return (
      <div className={`${styles.root} ${TEMPLATE_CLASS[activeTemplateId]}`} style={cssVars}>
        <div className={styles.offlineBox}>
          <div className={styles.offlineCard}>
            <div style={{ display: "inline-flex", alignItems: "center", gap: 10, marginBottom: 16 }}>
              {logoElement}
              <strong style={{ fontSize: 18 }}>{agency.name}</strong>
            </div>
            <h1 style={{ fontSize: 24, margin: "0 0 10px" }}>Website Currently Updating</h1>
            <p style={{ color: "var(--aw-muted)", lineHeight: 1.6, margin: "0 0 22px" }}>
              This agency&apos;s public website is temporarily offline while updates are being prepared.
            </p>
            <div style={{ display: "flex", gap: 10, justifyContent: "center", flexWrap: "wrap" }}>
              {whatsappHref && (
                <a href={whatsappHref} target="_blank" rel="noopener noreferrer" className={styles.primaryBtn}>
                  WhatsApp {agency.name}
                </a>
              )}
              <Link href="/properties" className={styles.secondaryBtn}>
                Browse NammaBhoomi Properties
              </Link>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className={`${styles.root} ${TEMPLATE_CLASS[activeTemplateId]}`} style={cssVars}>
      {(previewTemplateId || (config.published === false && isStaffViewer)) && (
        <div className={styles.previewBanner} role="region" aria-label="Website preview status">
          <span>
            {previewTemplateId ? (
              <>
                Live Template Preview: <strong>{templateMeta.name}</strong> ({templateMeta.tagline})
              </>
            ) : (
              <>
                <strong>Unpublished Draft:</strong> Only signed-in agency staff can view this page until published.
              </>
            )}
          </span>
          <div style={{ display: "flex", gap: 16, alignItems: "center" }}>
            <Link href="/dashboard/marketing/website" className={styles.previewBannerLink}>
              Customize in Studio →
            </Link>
          </div>
        </div>
      )}

      {showUtilityStrip && (
        <div className={styles.topUtilityStrip}>
          <div className={`${styles.container} ${styles.topUtilityInner}`}>
            <div className={styles.topUtilityItems}>
              {agency.city && <span>{agency.city}{agency.state ? `, ${agency.state}` : ""}</span>}
              {phone && <span>Call: {phone}</span>}
              {agency.working_hours && <span>{agency.working_hours}</span>}
            </div>
            <div className={styles.topUtilityItems}>
              {agency.rera_verified && (
                <span style={{ color: "var(--aw-accent)", fontWeight: 700 }}>
                  RERA Verified{agency.rera_agent_number ? ` · ${agency.rera_agent_number}` : ""}
                </span>
              )}
              {whatsappHref && (
                <a href={whatsappHref} target="_blank" rel="noopener noreferrer" style={{ color: "inherit", textDecoration: "none", fontWeight: 600 }}>
                  WhatsApp Desk ↗
                </a>
              )}
            </div>
          </div>
        </div>
      )}

      <header className={`${styles.navbar} ${isCenteredHeader ? styles.navbarCentered : ""}`}>
        <div className={`${styles.container} ${isCenteredHeader ? styles.navInnerCentered : styles.navInner}`}>
          {isCenteredHeader ? (
            <>
              <nav className={styles.navLinks} aria-label="Primary navigation">
                {navItems.slice(0, 2).map((item) => (
                  <Link
                    key={item.key}
                    href={item.href}
                    className={`${styles.navLink} ${activePage === item.key ? styles.navLinkActive : ""}`}
                  >
                    {item.label}
                  </Link>
                ))}
              </nav>

              <Link href={navItems[0].href} className={styles.brandLink}>
                {logoElement}
                <div className={styles.brandText}>
                  <span className={styles.brandName}>{agency.name}</span>
                  {agency.city && <span className={styles.brandTag}>{agency.city}</span>}
                </div>
              </Link>

              <div className={styles.navActions}>
                <nav className={styles.navLinks} aria-label="Secondary navigation" style={{ marginRight: 12 }}>
                  {navItems.slice(2).map((item) => (
                    <Link
                      key={item.key}
                      href={item.href}
                      className={`${styles.navLink} ${activePage === item.key ? styles.navLinkActive : ""}`}
                    >
                      {item.label}
                    </Link>
                  ))}
                </nav>
                {whatsappHref && (
                  <a
                    href={whatsappHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={`${styles.navCta} ${styles.navActionsDesktopOnly}`}
                  >
                    WhatsApp
                  </a>
                )}
              </div>
            </>
          ) : (
            <>
              <Link href={navItems[0].href} className={styles.brandLink}>
                {logoElement}
                <div className={styles.brandText}>
                  <span className={styles.brandName}>{agency.name}</span>
                  {agency.city && <span className={styles.brandTag}>{agency.city}</span>}
                </div>
              </Link>

              <nav className={styles.navLinks} aria-label="Primary navigation">
                {navItems.map((item) => (
                  <Link
                    key={item.key}
                    href={item.href}
                    className={`${styles.navLink} ${activePage === item.key ? styles.navLinkActive : ""}`}
                  >
                    {item.label}
                  </Link>
                ))}
              </nav>

              <div className={styles.navActions}>
                <Link
                  href={`${basePath}/contact${previewTemplateId ? `?previewTemplate=${previewTemplateId}` : ""}`}
                  className={`${styles.navCta} ${styles.navActionsDesktopOnly}`}
                >
                  {config.ctaText || "Book Viewing"}
                </Link>
              </div>
            </>
          )}

          <details className={styles.mobileNavDetails}>
            <summary className={styles.mobileMenuSummary}>Menu ☰</summary>
            <div className={styles.mobileMenuPanel}>
              {navItems.map((item) => (
                <Link key={item.key} href={item.href}>
                  {item.label}
                </Link>
              ))}
              {whatsappHref && (
                <a href={whatsappHref} target="_blank" rel="noopener noreferrer" style={{ color: "var(--aw-accent)", fontWeight: 700 }}>
                  Chat on WhatsApp ↗
                </a>
              )}
            </div>
          </details>
        </div>
      </header>

      <main>{children}</main>

      <footer className={styles.footer}>
        <div className={styles.container}>
          <div className={styles.footerGrid}>
            <div>
              <Link href={navItems[0].href} className={styles.brandLink} style={{ marginBottom: 14 }}>
                {logoElement}
                <div className={styles.brandText}>
                  <span className={styles.brandName}>{agency.name}</span>
                  {agency.city && <span className={styles.brandTag}>{agency.city}{agency.state ? `, ${agency.state}` : ""}</span>}
                </div>
              </Link>
              {agency.description && (
                <p style={{ color: "var(--aw-muted)", fontSize: 13.5, lineHeight: 1.65, maxWidth: "36ch", margin: "10px 0 0" }}>
                  {agency.description.slice(0, 180)}
                  {agency.description.length > 180 ? "…" : ""}
                </p>
              )}
            </div>

            <div>
              <h3 className={styles.footerColTitle}>Explore</h3>
              <div className={styles.footerLinks}>
                {navItems.map((item) => (
                  <Link key={item.key} href={item.href}>
                    {item.label}
                  </Link>
                ))}
              </div>
            </div>

            <div>
              <h3 className={styles.footerColTitle}>Property Search</h3>
              <div className={styles.footerLinks}>
                <Link href={`${basePath}/properties?intent=sale`}>Properties to Buy</Link>
                <Link href={`${basePath}/properties?intent=rent`}>Properties to Rent</Link>
                <Link href={`${basePath}/properties?intent=lease`}>Commercial &amp; Lease</Link>
                <Link href={`${basePath}/about#team`}>Meet Our Team</Link>
              </div>
            </div>

            <div>
              <h3 className={styles.footerColTitle}>Agency Office</h3>
              <div className={styles.footerLinks}>
                {agency.address && (
                  <span style={{ fontSize: 13.5, color: "var(--aw-muted)", lineHeight: 1.55 }}>
                    {agency.address}
                    {agency.postal_code ? ` - ${agency.postal_code}` : ""}
                  </span>
                )}
                {phone && <a href={`tel:${phone.replace(/[^\d+]/g, "")}`}>{phone}</a>}
                {email && <a href={`mailto:${email}`}>{email}</a>}
                {websiteHref && (
                  <a href={websiteHref} target="_blank" rel="noopener noreferrer">
                    {agency.website} ↗
                  </a>
                )}
                <div style={{ display: "flex", gap: 10, flexWrap: "wrap", marginTop: 4 }}>
                  {sanitizeExternalUrl(config.socialLinks.instagram) && (
                    <a href={sanitizeExternalUrl(config.socialLinks.instagram)!} target="_blank" rel="noopener noreferrer">
                      Instagram
                    </a>
                  )}
                  {sanitizeExternalUrl(config.socialLinks.facebook) && (
                    <a href={sanitizeExternalUrl(config.socialLinks.facebook)!} target="_blank" rel="noopener noreferrer">
                      Facebook
                    </a>
                  )}
                  {sanitizeExternalUrl(config.socialLinks.linkedin) && (
                    <a href={sanitizeExternalUrl(config.socialLinks.linkedin)!} target="_blank" rel="noopener noreferrer">
                      LinkedIn
                    </a>
                  )}
                  {sanitizeExternalUrl(config.socialLinks.youtube) && (
                    <a href={sanitizeExternalUrl(config.socialLinks.youtube)!} target="_blank" rel="noopener noreferrer">
                      YouTube
                    </a>
                  )}
                </div>
              </div>
            </div>
          </div>

          <div className={styles.footerBottom}>
            <span>
              © {new Date().getFullYear()} {agency.name}. {config.footerNote}
            </span>
            <span>
              <Link href="/" style={{ color: "inherit", textDecoration: "none" }}>
                Powered by NammaBhoomi
              </Link>
            </span>
          </div>
        </div>
      </footer>
    </div>
  );
}
