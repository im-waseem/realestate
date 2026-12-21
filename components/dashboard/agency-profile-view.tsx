"use client";

import Image from "next/image";
import Link from "next/link";
import { QRCodeSVG } from "qrcode.react";
import { useState, useSyncExternalStore, type ReactNode } from "react";
import { downloadSvgElementAsQrPng } from "@/lib/qr/export-qr-png";
import { AgencyProfileEditor } from "@/components/dashboard/agency-profile-editor";
import { UiIcon } from "@/components/ui-icon";
import { agencySlug } from "@/lib/agency-slug";
import type { Agency } from "@/lib/db";
import type { AgencyFeatures } from "@/lib/features";
import styles from "./agency-profile-view.module.css";

export interface AgencyProfileViewAgency {
  id: string;
  name: string;
  public_catalog_slug: string;
  status: string;
  is_active: boolean;
  features: AgencyFeatures;
  logo_url: string;
  contact_name: string;
  contact_email: string;
  phone: string;
  whatsapp: string;
  website: string;
  registration_number: string;
  address: string;
  city: string;
  state: string;
  postal_code: string;
  service_areas: string;
  working_hours: string;
  description: string;
  card_title: string;
  card_tagline: string;
  card_color: string;
  card_accent: string;
  card_font: string;
  lat: number | null;
  lng: number | null;
}

interface AgencyProfileViewProps {
  agency: AgencyProfileViewAgency;
  primaryContact?: { name: string; email: string };
  publishedPropertyCount: number;
  totalPropertyCount: number;
  canEdit: boolean;
  qrSecuritySlot?: ReactNode;
  whatsappSlot?: ReactNode;
}

function getCompletionSummary(agency: AgencyProfileViewAgency) {
  const checks = [
    { key: "logo", label: "Agency logo", complete: Boolean(agency.logo_url?.trim()) },
    { key: "description", label: "Business description", complete: Boolean(agency.description?.trim()) },
    { key: "website", label: "Website", complete: Boolean(agency.website?.trim()) },
    { key: "email", label: "Business email", complete: Boolean(agency.contact_email?.trim()) },
    { key: "phone", label: "Business phone", complete: Boolean(agency.phone?.trim()) },
    { key: "contact", label: "Primary contact", complete: Boolean(agency.contact_name?.trim()) },
    { key: "address", label: "Office address & city", complete: Boolean(agency.address?.trim() && agency.city?.trim()) },
    { key: "postal_code", label: "PIN code", complete: Boolean(agency.postal_code?.trim()) },
    { key: "service_areas", label: "Service areas", complete: Boolean(agency.service_areas?.trim()) },
    { key: "working_hours", label: "Working hours", complete: Boolean(agency.working_hours?.trim()) },
  ];

  const completedCount = checks.filter((c) => c.complete).length;
  const percentage = Math.round((completedCount / checks.length) * 100);
  const missing = checks.filter((c) => !c.complete);

  return {
    percentage,
    completedCount,
    totalCount: checks.length,
    missing,
  };
}

function formatLocationLabel(agency: AgencyProfileViewAgency) {
  const parts = [agency.city, agency.state].filter(Boolean);
  if (parts.length > 0) return parts.join(", ");
  return agency.address || "";
}

function FieldValue({ value, href, external = false }: { value?: string | null; href?: string; external?: boolean }) {
  const cleaned = value?.trim();
  if (!cleaned) {
    return <span className={styles.emptyValue}>Not added yet</span>;
  }
  if (href) {
    return (
      <a href={href} target={external ? "_blank" : undefined} rel={external ? "noreferrer" : undefined}>
        {cleaned}
      </a>
    );
  }
  return <span>{cleaned}</span>;
}

export function AgencyProfileView({
  agency,
  primaryContact,
  publishedPropertyCount,
  totalPropertyCount,
  canEdit,
  qrSecuritySlot,
  whatsappSlot,
}: AgencyProfileViewProps) {
  const [editOpen, setEditOpen] = useState(false);
  const [shareFeedback, setShareFeedback] = useState("");
  const configuredOrigin = process.env.NEXT_PUBLIC_SITE_URL?.trim().replace(/\/$/, "");
  const browserOrigin = useSyncExternalStore(() => () => {}, () => window.location.origin, () => configuredOrigin || "");
  const siteOrigin = browserOrigin || configuredOrigin;
  const slug = encodeURIComponent(agency.public_catalog_slug || agencySlug(agency.name));
  const publicPath = `/${slug}`;
  const publicUrl = siteOrigin ? `${siteOrigin}${publicPath}` : publicPath;

  const completion = getCompletionSummary(agency);
  const officeLocation = formatLocationLabel(agency);
  const isApproved = agency.status === "approved";
  const isPubliclyVisible = isApproved && agency.is_active;
  const hasMapCoordinates = agency.lat !== null && agency.lng !== null;
  const initials = agency.name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((word) => word[0]?.toUpperCase() ?? "")
    .join("") || "NB";

  const editorAgency: Agency = {
    ...agency,
    user_count: 0,
    property_count: totalPropertyCount,
    lead_count: 0,
    activity_count: 0,
  };

  function openProfileEditor() {
    setEditOpen(true);
    requestAnimationFrame(() => {
      document.getElementById("agency-profile-editor")?.scrollIntoView({ behavior: "smooth", block: "start" });
    });
  }

  async function copyPublicLink() {
    try {
      await navigator.clipboard.writeText(publicUrl);
      setShareFeedback("Public profile link copied to clipboard.");
      setTimeout(() => setShareFeedback(""), 3500);
    } catch {
      setShareFeedback(publicUrl);
    }
  }

  async function sharePublicProfile() {
    const shareData = {
      title: `${agency.name} — Property Portfolio`,
      text: `Explore properties and contact ${agency.name}.`,
      url: publicUrl,
    };
    try {
      if (navigator.share) {
        await navigator.share(shareData);
        return;
      }
      await copyPublicLink();
    } catch (error) {
      if (error instanceof Error && error.name === "AbortError") return;
      await copyPublicLink();
    }
  }

  async function downloadQr() {
    const svg = document.querySelector<SVGSVGElement>("#agency-lead-qr svg");
    if (!svg) return;
    const baseName =
      agency.name.trim().replace(/[^a-z0-9]+/gi, "-").replace(/^-|-$/g, "") || "agency";
    const result = await downloadSvgElementAsQrPng(svg, {
      size: 1024,
      padding: 64,
      backgroundColor: "#FFFFFF",
      filename: `${baseName}-qr.png`,
    });
    if (result.ok) {
      setShareFeedback("High-resolution QR PNG downloaded (verified scannable).");
      setTimeout(() => setShareFeedback(""), 3500);
    } else if (result.error) {
      setShareFeedback(result.error);
    }
  }

  return (
    <div className={styles.profileStack}>
      {/* A. PAGE HEADER */}
      <header className={styles.pageHeader}>
        <div className={styles.pageHeaderCopy}>
          <p className="kicker">YOUR BUSINESS PROFILE</p>
          <h2 className={styles.pageTitle}>Agency Profile</h2>
          <p className={styles.pageSubtitle}>
            Manage your agency information, public identity and customer-facing details.
          </p>
        </div>

        <div className={styles.pageActions}>
          {canEdit && (
            <button
              type="button"
              className={styles.primaryLimeBtn}
              aria-expanded={editOpen}
              aria-controls="agency-profile-editor"
              onClick={() => (editOpen ? setEditOpen(false) : openProfileEditor())}
            >
              <UiIcon name="settings" size={14} />
              <span>{editOpen ? "Close Editor" : "Edit Profile"}</span>
            </button>
          )}
          <Link href="/dashboard/marketing/website" className={styles.secondaryBtn}>
            <UiIcon name="grid" size={14} />
            <span>Website Studio</span>
          </Link>
          <a
            href={publicUrl}
            target="_blank"
            rel="noreferrer"
            className={styles.secondaryBtn}
          >
            <UiIcon name="externalLink" size={14} />
            <span>Preview Public Profile</span>
          </a>
        </div>
      </header>

      {/* B. AGENCY IDENTITY CARD + E. PROFILE COMPLETION */}
      <section className={styles.identitySection} aria-labelledby="agency-identity-heading">
        <div className={styles.identityTop}>
          <div className={styles.identityMain}>
            <div className={styles.logoBox}>
              {agency.logo_url ? (
                <Image
                  src={agency.logo_url}
                  alt={`${agency.name} logo`}
                  width={60}
                  height={60}
                  unoptimized
                  className={styles.logoImg}
                />
              ) : (
                <span className={styles.logoMonogram} aria-hidden="true">
                  {initials}
                </span>
              )}
            </div>

            <div className={styles.identityCopy}>
              <div className={styles.identityTitleRow}>
                <h3 id="agency-identity-heading" className={styles.agencyName}>
                  {agency.name}
                </h3>
                <span className={`${styles.statusPill} ${isApproved ? styles.statusPillApproved : ""}`}>
                  <span className={styles.statusDot} aria-hidden="true" />
                  {agency.status}
                </span>
                <span className={styles.statusPill}>
                  {agency.is_active ? "Workspace Active" : "Workspace Inactive"}
                </span>
              </div>

              <div className={styles.identityMetaRow}>
                <span className={styles.identityMetaItem}>
                  <UiIcon name="map" size={13} />
                  {officeLocation ? <span>{officeLocation}</span> : <span className={styles.emptyValue}>Office location not added</span>}
                </span>
                <span className={styles.identityMetaItem}>
                  <UiIcon name="externalLink" size={13} />
                  <FieldValue value={agency.website} href={agency.website || undefined} external />
                </span>
              </div>

              <p className={styles.identityDescription}>
                {agency.description?.trim() ? (
                  agency.description
                ) : (
                  <span className={styles.emptyValue}>
                    Business description not added yet. Add a concise overview so prospective buyers understand your focus areas.
                  </span>
                )}
              </p>
            </div>
          </div>

          {canEdit && (
            <button
              type="button"
              className={`${styles.secondaryBtn} ${styles.compactBtn}`}
              onClick={openProfileEditor}
            >
              <UiIcon name="settings" size={13} />
              <span>Edit Profile</span>
            </button>
          )}
        </div>

        {/* E. PROFILE COMPLETION INDICATOR */}
        <div className={styles.completionBox} aria-label="Agency profile completion status">
          <div className={styles.completionHeader}>
            <div className={styles.completionTitle}>
              <UiIcon name="check" size={14} />
              <span>Agency profile {completion.percentage}% complete</span>
            </div>
            <span className={styles.completionPercent}>
              {completion.completedCount} / {completion.totalCount} completed
            </span>
          </div>

          <div
            className={styles.completionTrack}
            role="progressbar"
            aria-valuenow={completion.percentage}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-label="Profile completion percentage"
          >
            <div className={styles.completionFill} style={{ width: `${completion.percentage}%` }} />
          </div>

          {completion.missing.length > 0 ? (
            <div className={styles.completionMissingRow}>
              <div className={styles.completionChips}>
                <span>Missing recommended:</span>
                {completion.missing.map((item) => (
                  <span key={item.key} className={styles.missingChip}>
                    {item.label}
                  </span>
                ))}
              </div>
              {canEdit && (
                <button
                  type="button"
                  className={styles.cardEditLink}
                  onClick={openProfileEditor}
                >
                  Complete missing info
                </button>
              )}
            </div>
          ) : (
            <div className={styles.completionChips}>
              <span>All recommended public business profile fields are complete.</span>
            </div>
          )}
        </div>
      </section>

      {/* C. PUBLIC AGENCY PROFILE & QR CODE */}
      <section className={styles.qrCard} aria-labelledby="public-agency-qr-heading">
        <div className={styles.qrLeft}>
          <p className="kicker" style={{ margin: 0 }}>CUSTOMER STOREFRONT &amp; SHARING</p>
          <h3 id="public-agency-qr-heading" className={styles.qrHeading}>
            Your Public Agency Profile
          </h3>
          <p className={styles.qrDescription}>
            Share your agency profile with customers and let them explore your published properties.
          </p>

          <div className={styles.urlBox}>
            <a href={publicUrl} target="_blank" rel="noreferrer" className={styles.urlText} title={publicUrl}>
              {publicUrl}
            </a>
            <button
              type="button"
              className={`${styles.secondaryBtn} ${styles.compactBtn}`}
              onClick={copyPublicLink}
            >
              Copy Link
            </button>
          </div>

          <div className={styles.qrActions}>
            <button type="button" className={styles.primaryLimeBtn} onClick={sharePublicProfile}>
              <UiIcon name="externalLink" size={14} />
              <span>Share Profile</span>
            </button>
            <Link href="/dashboard/marketing/qr-poster" className={styles.secondaryBtn}>
              <UiIcon name="photos" size={14} />
              <span>QR Poster Designer</span>
            </Link>
            <a href={publicUrl} target="_blank" rel="noreferrer" className={styles.secondaryBtn}>
              <UiIcon name="externalLink" size={14} />
              <span>Preview Website</span>
            </a>
          </div>

          {shareFeedback && (
            <p className={styles.toastSuccess} role="status">
              <UiIcon name="check" size={13} />
              <span>{shareFeedback}</span>
            </p>
          )}
        </div>

        <div className={styles.qrRight}>
          <div id="agency-lead-qr" className={styles.qrFrame} aria-label="QR code linking to your public agency profile">
            {siteOrigin ? (
              <QRCodeSVG
                value={publicUrl}
                size={148}
                level="M"
                includeMargin
                fgColor="#11160C"
                bgColor="#FFFFFF"
              />
            ) : (
              <span>Preparing QR…</span>
            )}
          </div>
          <p className={styles.qrCaption}>Scan to explore our properties</p>
          <button
            type="button"
            className={`${styles.secondaryBtn} ${styles.compactBtn}`}
            onClick={() => void downloadQr()}
            disabled={!siteOrigin}
          >
            Download QR PNG
          </button>
        </div>
      </section>

      {/* D. STRUCTURED AGENCY INFORMATION (4 CATEGORIES) */}
      <div className={styles.infoGrid}>
        {/* 1. Business Information */}
        <section className={styles.infoCard} aria-labelledby="info-business-heading">
          <div className={styles.infoCardHeader}>
            <div className={styles.infoCardTitleWrap}>
              <span className={styles.infoCardIcon} aria-hidden="true">
                <UiIcon name="agencies" size={16} />
              </span>
              <h3 id="info-business-heading" className={styles.infoCardTitle}>
                Business Information
              </h3>
            </div>
            {canEdit && (
              <button type="button" className={styles.cardEditLink} onClick={openProfileEditor}>
                Edit
              </button>
            )}
          </div>
          <dl className={styles.fieldList}>
            <div className={styles.fieldRow}>
              <dt className={styles.fieldLabel}>Agency name</dt>
              <dd className={styles.fieldValue}>
                <FieldValue value={agency.name} />
              </dd>
            </div>
            <div className={styles.fieldRow}>
              <dt className={styles.fieldLabel}>Description</dt>
              <dd className={styles.fieldValue}>
                <FieldValue value={agency.description} />
              </dd>
            </div>
            <div className={styles.fieldRow}>
              <dt className={styles.fieldLabel}>Website</dt>
              <dd className={styles.fieldValue}>
                <FieldValue value={agency.website} href={agency.website || undefined} external />
              </dd>
            </div>
            <div className={styles.fieldRow}>
              <dt className={styles.fieldLabel}>Business email</dt>
              <dd className={styles.fieldValue}>
                <FieldValue
                  value={agency.contact_email}
                  href={agency.contact_email ? `mailto:${agency.contact_email}` : undefined}
                />
              </dd>
            </div>
            <div className={styles.fieldRow}>
              <dt className={styles.fieldLabel}>Business phone</dt>
              <dd className={styles.fieldValue}>
                <FieldValue
                  value={agency.phone}
                  href={agency.phone ? `tel:${agency.phone}` : undefined}
                />
              </dd>
            </div>
            {agency.registration_number && (
              <div className={styles.fieldRow}>
                <dt className={styles.fieldLabel}>Registration</dt>
                <dd className={styles.fieldValue}>
                  <FieldValue value={agency.registration_number} />
                </dd>
              </div>
            )}
          </dl>
        </section>

        {/* 2. Office Information */}
        <section className={styles.infoCard} aria-labelledby="info-office-heading">
          <div className={styles.infoCardHeader}>
            <div className={styles.infoCardTitleWrap}>
              <span className={styles.infoCardIcon} aria-hidden="true">
                <UiIcon name="map" size={16} />
              </span>
              <h3 id="info-office-heading" className={styles.infoCardTitle}>
                Office Information
              </h3>
            </div>
            {canEdit && (
              <button type="button" className={styles.cardEditLink} onClick={openProfileEditor}>
                Edit
              </button>
            )}
          </div>
          <dl className={styles.fieldList}>
            <div className={styles.fieldRow}>
              <dt className={styles.fieldLabel}>Office address</dt>
              <dd className={styles.fieldValue}>
                <FieldValue value={agency.address} />
              </dd>
            </div>
            <div className={styles.fieldRow}>
              <dt className={styles.fieldLabel}>City</dt>
              <dd className={styles.fieldValue}>
                <FieldValue value={agency.city} />
              </dd>
            </div>
            <div className={styles.fieldRow}>
              <dt className={styles.fieldLabel}>State</dt>
              <dd className={styles.fieldValue}>
                <FieldValue value={agency.state} />
              </dd>
            </div>
            <div className={styles.fieldRow}>
              <dt className={styles.fieldLabel}>PIN code</dt>
              <dd className={styles.fieldValue}>
                <FieldValue value={agency.postal_code} />
              </dd>
            </div>
            <div className={styles.fieldRow}>
              <dt className={styles.fieldLabel}>Service areas</dt>
              <dd className={styles.fieldValue}>
                <FieldValue value={agency.service_areas} />
              </dd>
            </div>
            <div className={styles.fieldRow}>
              <dt className={styles.fieldLabel}>Map pin</dt>
              <dd className={styles.fieldValue}>
                {hasMapCoordinates ? (
                  <a
                    href={`https://www.openstreetmap.org/?mlat=${agency.lat}&mlon=${agency.lng}#map=15/${agency.lat}/${agency.lng}`}
                    target="_blank"
                    rel="noreferrer"
                  >
                    View office location on map
                  </a>
                ) : (
                  <span className={styles.emptyValue}>Not pinned yet</span>
                )}
              </dd>
            </div>
          </dl>
        </section>

        {/* 3. Contact Information */}
        <section className={styles.infoCard} aria-labelledby="info-contact-heading">
          <div className={styles.infoCardHeader}>
            <div className={styles.infoCardTitleWrap}>
              <span className={styles.infoCardIcon} aria-hidden="true">
                <UiIcon name="customers" size={16} />
              </span>
              <h3 id="info-contact-heading" className={styles.infoCardTitle}>
                Contact Information
              </h3>
            </div>
            {canEdit && (
              <button type="button" className={styles.cardEditLink} onClick={openProfileEditor}>
                Edit
              </button>
            )}
          </div>
          <dl className={styles.fieldList}>
            <div className={styles.fieldRow}>
              <dt className={styles.fieldLabel}>Primary contact</dt>
              <dd className={styles.fieldValue}>
                <FieldValue value={agency.contact_name} />
              </dd>
            </div>
            <div className={styles.fieldRow}>
              <dt className={styles.fieldLabel}>Agency admin</dt>
              <dd className={styles.fieldValue}>
                {primaryContact ? (
                  <span>
                    {primaryContact.name} · {primaryContact.email}
                  </span>
                ) : (
                  <span className={styles.emptyValue}>Not assigned</span>
                )}
              </dd>
            </div>
            <div className={styles.fieldRow}>
              <dt className={styles.fieldLabel}>WhatsApp number</dt>
              <dd className={styles.fieldValue}>
                <FieldValue
                  value={agency.whatsapp}
                  href={agency.whatsapp ? `https://wa.me/${agency.whatsapp.replace(/\D/g, "")}` : undefined}
                  external
                />
              </dd>
            </div>
            <div className={styles.fieldRow}>
              <dt className={styles.fieldLabel}>Working hours</dt>
              <dd className={styles.fieldValue}>
                <FieldValue value={agency.working_hours} />
              </dd>
            </div>
          </dl>
        </section>

        {/* 4. Public Presence */}
        <section className={styles.infoCard} aria-labelledby="info-presence-heading">
          <div className={styles.infoCardHeader}>
            <div className={styles.infoCardTitleWrap}>
              <span className={styles.infoCardIcon} aria-hidden="true">
                <UiIcon name="overview" size={16} />
              </span>
              <h3 id="info-presence-heading" className={styles.infoCardTitle}>
                Public Presence
              </h3>
            </div>
            <a href={publicUrl} target="_blank" rel="noreferrer" className={styles.cardEditLink}>
              Preview
            </a>
          </div>
          <dl className={styles.fieldList}>
            <div className={styles.fieldRow}>
              <dt className={styles.fieldLabel}>Public URL</dt>
              <dd className={styles.fieldValue}>
                <FieldValue value={publicUrl} href={publicUrl} external />
              </dd>
            </div>
            <div className={styles.fieldRow}>
              <dt className={styles.fieldLabel}>Published properties</dt>
              <dd className={styles.fieldValue}>
                <span>
                  {publishedPropertyCount} published listing{publishedPropertyCount === 1 ? "" : "s"}
                  {totalPropertyCount > publishedPropertyCount
                    ? ` (${totalPropertyCount} total in workspace)`
                    : ""}
                </span>
              </dd>
            </div>
            <div className={styles.fieldRow}>
              <dt className={styles.fieldLabel}>Profile visibility</dt>
              <dd className={styles.fieldValue}>
                <span>
                  {isPubliclyVisible
                    ? "Visible to customers without login"
                    : "Pending agency activation / approval"}
                </span>
              </dd>
            </div>
            <div className={styles.fieldRow}>
              <dt className={styles.fieldLabel}>Direct links</dt>
              <dd className={styles.fieldValue}>
                {agency.website ? (
                  <a href={agency.website} target="_blank" rel="noreferrer">
                    Official Website
                  </a>
                ) : (
                  <span className={styles.emptyValue}>Website link not added yet</span>
                )}
              </dd>
            </div>
          </dl>
        </section>
      </div>

      {/* QUICK PARTNER DIRECTORY LINK */}
      <div className={styles.serviceSubLinkRow}>
        <span>Need local surveyors, legal advisors, or home inspectors for client handovers?</span>
        <a href="#services" className={`${styles.secondaryBtn} ${styles.compactBtn}`}>
          View Service Providers →
        </a>
      </div>

      {/* INLINE EXISTING PROFILE EDITOR (AUTHORIZED FOR AGENCY ADMIN ONLY) */}
      {canEdit && editOpen && (
        <section
          id="agency-profile-editor"
          className={styles.editorDrawer}
          aria-labelledby="agency-profile-editor-heading"
        >
          <div className={styles.editorDrawerHeader}>
            <div>
              <p className="kicker" style={{ margin: 0 }}>EDIT AGENCY DETAILS</p>
              <h3 id="agency-profile-editor-heading" className={styles.editorDrawerTitle}>
                Update Business Profile, Branding &amp; Office Location
              </h3>
            </div>
            <button
              type="button"
              className={`${styles.secondaryBtn} ${styles.compactBtn}`}
              onClick={() => setEditOpen(false)}
            >
              Close Editor
            </button>
          </div>
          <AgencyProfileEditor agency={editorAgency} />
        </section>
      )}

      {/* PRESERVED EXISTING SETTINGS SECTIONS */}
      {qrSecuritySlot}
      {whatsappSlot}
    </div>
  );
}
