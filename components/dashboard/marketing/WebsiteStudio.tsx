"use client";

import { useState, type ChangeEvent } from "react";
import { useRouter } from "next/navigation";
import { AgencyWebsiteHome } from "@/components/agency-website/AgencyWebsiteHome";
import { WebsitePreviewMockup } from "@/components/agency-website/WebsitePreviewMockup";
import type {
  PublicAgencyPropertiesResult,
  PublicAgencyServiceCategory,
  PublicAgencyTeamMember,
} from "@/lib/agency-website/data";
import { buildDefaultWebsiteConfig, getWebsiteTemplate, WEBSITE_TEMPLATES } from "@/lib/agency-website/templates";
import type {
  AgencyWebsiteConfig,
  WebsiteTemplateId,
  WebsiteTypographyOption,
} from "@/lib/agency-website/types";
import type { PublicAgencyProfile } from "@/lib/public-agency";
import styles from "./WebsiteStudio.module.css";

interface WebsiteStudioProps {
  agency: PublicAgencyProfile;
  initialConfig: AgencyWebsiteConfig;
  listings: PublicAgencyPropertiesResult;
  team: PublicAgencyTeamMember[];
  services: PublicAgencyServiceCategory[];
  canEdit: boolean;
}

const SECTION_LABELS: Array<{ key: keyof AgencyWebsiteConfig["sections"]; label: string }> = [
  { key: "hero", label: "Hero Showcase" },
  { key: "search", label: "Property Search" },
  { key: "featured", label: "Featured Portfolio" },
  { key: "latest", label: "Latest Listings" },
  { key: "categories", label: "Categories" },
  { key: "about", label: "About Agency" },
  { key: "services", label: "Services Directory" },
  { key: "team", label: "Team Members" },
  { key: "contact", label: "Contact Band" },
];

export function WebsiteStudio({
  agency,
  initialConfig,
  listings,
  team,
  services,
  canEdit,
}: WebsiteStudioProps) {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<"marketplace" | "studio">("marketplace");
  const [marketPreviewMode, setMarketPreviewMode] = useState<"desktop" | "mobile">("desktop");
  const [studioViewport, setStudioViewport] = useState<"desktop" | "tablet" | "mobile">("desktop");
  const [config, setConfig] = useState<AgencyWebsiteConfig>(initialConfig);
  const [logoUrl, setLogoUrl] = useState<string>(agency.logo_url || "");
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState<"logo" | "hero" | null>(null);
  const [feedback, setFeedback] = useState<{ kind: "ok" | "err"; text: string } | null>(null);

  const slug = agency.public_catalog_slug;
  const publicUrlPath = `/${encodeURIComponent(slug)}`;
  const activeTemplate = getWebsiteTemplate(config.templateId);

  const previewAgency: PublicAgencyProfile = {
    ...agency,
    logo_url: logoUrl,
    websiteConfig: config,
  };

  function selectTemplate(templateId: WebsiteTemplateId) {
    const tpl = getWebsiteTemplate(templateId);
    const usesTemplateDefaultHeadline = WEBSITE_TEMPLATES.some(
      (item) => item.defaultHeadline.trim() === config.heroHeadline.trim(),
    );
    const updated: AgencyWebsiteConfig = {
      ...config,
      templateId: tpl.id,
      primaryColor: tpl.defaultPrimaryColor,
      accentColor: tpl.defaultAccentColor,
      typography: tpl.defaultTypography,
      heroImageUrl: tpl.defaultHeroImage,
      ctaText: tpl.defaultCtaText,
      heroHeadline: usesTemplateDefaultHeadline ? tpl.defaultHeadline : config.heroHeadline,
    };
    setConfig(updated);
    setActiveTab("studio");
    if (canEdit) {
      void persistConfig(
        updated,
        `Template switched to "${tpl.name}" and applied to your live website.`,
      );
    } else {
      setFeedback({
        kind: "ok",
        text: `Previewing "${tpl.name}". Only agency admins can publish template changes.`,
      });
    }
  }

  function restoreTemplateDefaults() {
    const defaults = buildDefaultWebsiteConfig({
      templateId: config.templateId,
      agencyName: agency.name,
      description: agency.description,
      city: agency.city,
      state: agency.state,
    });
    const updated = {
      ...defaults,
      published: config.published,
    };
    setConfig(updated);
    if (canEdit) {
      void persistConfig(
        updated,
        `Restored "${activeTemplate.name}" default colors, typography, and layout.`,
      );
    }
  }

  async function handleFileUpload(target: "logo" | "hero", event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;

    setUploading(target);
    setFeedback(null);
    try {
      const form = new FormData();
      form.set("file", file);
      const res = await fetch("/api/uploads", { method: "POST", body: form });
      const data = (await res.json()) as { url?: string; error?: string };
      if (!res.ok || !data.url) {
        throw new Error(data.error || "Upload failed.");
      }
      if (target === "logo") {
        setLogoUrl(data.url);
      } else {
        setConfig((prev) => ({ ...prev, heroImageUrl: data.url! }));
      }
      setFeedback({ kind: "ok", text: `${target === "logo" ? "Agency logo" : "Hero image"} uploaded. Save Changes to publish.` });
    } catch (err) {
      setFeedback({ kind: "err", text: err instanceof Error ? err.message : "Upload failed." });
    } finally {
      setUploading(null);
    }
  }

  async function persistConfig(nextConfig: AgencyWebsiteConfig, actionLabel: string) {
    if (!canEdit) return;
    setSaving(true);
    setFeedback(null);
    try {
      const res = await fetch("/api/marketing/website", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          config: nextConfig,
          logoUrl,
        }),
      });
      const data = (await res.json()) as { ok?: boolean; config?: AgencyWebsiteConfig; error?: string };
      if (!res.ok || !data.ok || !data.config) {
        throw new Error(data.error || "Unable to save website changes.");
      }
      setConfig(data.config);
      setFeedback({ kind: "ok", text: actionLabel });
      router.refresh();
    } catch (err) {
      setFeedback({ kind: "err", text: err instanceof Error ? err.message : "Save failed." });
    } finally {
      setSaving(false);
    }
  }

  function toggleFeaturedProperty(id: string) {
    setConfig((prev) => {
      const exists = prev.featuredPropertyIds.includes(id);
      const next = exists
        ? prev.featuredPropertyIds.filter((item) => item !== id)
        : [...prev.featuredPropertyIds, id].slice(0, 12);
      return { ...prev, featuredPropertyIds: next };
    });
  }

  const previewWidth =
    studioViewport === "mobile" ? "390px" : studioViewport === "tablet" ? "768px" : "100%";

  return (
    <div className={styles.studioPage}>
      <div className={styles.headerCard}>
        <div>
          <p className={styles.headerKicker}>Marketing · Agency Website Builder</p>
          <h1 className={styles.headerTitle}>{agency.name} Website</h1>
          <p className={styles.headerSub}>
            Select from 8 real estate templates, connect your live published inventory ({listings.total} properties), and customize your public storefront at{" "}
            <code>{publicUrlPath}</code>.
          </p>
        </div>

        <div className={styles.headerActions}>
          <span
            className={`${styles.statusBadge} ${
              config.published ? styles.statusPublished : styles.statusDraft
            }`}
          >
            {config.published ? "● Published" : "○ Unpublished Draft"}
          </span>
          <a
            href={publicUrlPath}
            target="_blank"
            rel="noopener noreferrer"
            className={styles.btnSecondary}
          >
            Open Live Website ↗
          </a>
          {canEdit && (
            <>
              <button
                type="button"
                className={config.published ? styles.btnSecondary : styles.btnPrimary}
                disabled={saving}
                onClick={() => {
                  const updated = { ...config, published: !config.published };
                  setConfig(updated);
                  void persistConfig(
                    updated,
                    updated.published
                      ? "Your agency website is now live and published!"
                      : "Website unpublished. Visitors will see an offline notice.",
                  );
                }}
              >
                {config.published ? "Unpublish Website" : "Publish Website"}
              </button>
              <button
                type="button"
                className={styles.btnPrimary}
                disabled={saving}
                onClick={() => void persistConfig(config, "Website customizations saved successfully!")}
              >
                {saving ? "Saving…" : "Save Changes"}
              </button>
            </>
          )}
        </div>
      </div>

      {!canEdit && (
        <div className={styles.alertErr}>
          You are signed in as an agent. You can preview templates and browse the live site, while only agency administrators can publish changes.
        </div>
      )}

      {feedback && (
        <div className={feedback.kind === "ok" ? styles.alertOk : styles.alertErr}>
          {feedback.text}
        </div>
      )}

      <div className={styles.tabBar}>
        <div className={styles.tabs} role="tablist" aria-label="Website Builder Sections">
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "marketplace"}
            className={`${styles.tabBtn} ${activeTab === "marketplace" ? styles.tabBtnActive : ""}`}
            onClick={() => setActiveTab("marketplace")}
          >
            1. Template Marketplace ({WEBSITE_TEMPLATES.length})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "studio"}
            className={`${styles.tabBtn} ${activeTab === "studio" ? styles.tabBtnActive : ""}`}
            onClick={() => setActiveTab("studio")}
          >
            2. Customization Studio ({activeTemplate.name})
          </button>
        </div>

        {activeTab === "marketplace" && (
          <div className={styles.tabs}>
            <button
              type="button"
              className={`${styles.tabBtn} ${marketPreviewMode === "desktop" ? styles.tabBtnActive : ""}`}
              onClick={() => setMarketPreviewMode("desktop")}
            >
              Desktop Preview
            </button>
            <button
              type="button"
              className={`${styles.tabBtn} ${marketPreviewMode === "mobile" ? styles.tabBtnActive : ""}`}
              onClick={() => setMarketPreviewMode("mobile")}
            >
              Mobile Preview
            </button>
          </div>
        )}
      </div>

      {activeTab === "marketplace" ? (
        <div className={styles.marketGrid}>
          {WEBSITE_TEMPLATES.map((tpl) => {
            const isSelected = config.templateId === tpl.id;
            return (
              <article
                key={tpl.id}
                className={`${styles.tplCard} ${isSelected ? styles.tplCardSelected : ""}`}
              >
                <WebsitePreviewMockup
                  template={tpl}
                  agencyName={agency.name}
                  mode={marketPreviewMode}
                />

                <div>
                  <div className={styles.tplTitleRow}>
                    <div>
                      <h2 style={{ margin: 0, fontSize: 18 }}>{tpl.name}</h2>
                      <div style={{ fontSize: 12.5, color: "var(--muted)" }}>{tpl.tagline}</div>
                    </div>
                    <div className={styles.tplSwatches} aria-label="Color palette">
                      {tpl.swatches.map((hex) => (
                        <span key={hex} className={styles.tplSwatch} style={{ background: hex }} />
                      ))}
                    </div>
                  </div>

                  <p style={{ fontSize: 13.5, lineHeight: 1.55, color: "var(--muted)", margin: "10px 0" }}>
                    {tpl.description}
                  </p>

                  <span className={styles.tplMetaPill}>Best for: {tpl.bestSuitedFor}</span>
                </div>

                <div className={styles.tplCardActions}>
                  <a
                    href={`${publicUrlPath}?previewTemplate=${encodeURIComponent(tpl.id)}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={styles.btnSecondary}
                  >
                    Live Demo ↗
                  </a>
                  <button
                    type="button"
                    className={isSelected ? styles.btnSecondary : styles.btnPrimary}
                    disabled={!canEdit && isSelected}
                    onClick={() => selectTemplate(tpl.id)}
                  >
                    {isSelected ? "Customize Active" : "Select Template"}
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      ) : (
        <div className={styles.studioLayout}>
          {/* LEFT CONTROL PANEL */}
          <aside className={styles.controlsCol} aria-label="Website Customization Controls">
            <div className={styles.controlGroup}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <h3 className={styles.controlGroupTitle}>Template &amp; Brand</h3>
                {canEdit && (
                  <button
                    type="button"
                    onClick={restoreTemplateDefaults}
                    style={{
                      background: "transparent",
                      border: "none",
                      color: "var(--accent-strong, #4d7c0f)",
                      fontSize: 12,
                      fontWeight: 600,
                      cursor: "pointer",
                    }}
                  >
                    Restore Defaults
                  </button>
                )}
              </div>

              <div className={styles.field}>
                <label htmlFor="ws-tpl">Active Template</label>
                <select
                  id="ws-tpl"
                  value={config.templateId}
                  disabled={!canEdit}
                  onChange={(e) => selectTemplate(e.target.value as WebsiteTemplateId)}
                >
                  {WEBSITE_TEMPLATES.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name} — {t.tagline}
                    </option>
                  ))}
                </select>
              </div>

              <div className={styles.field}>
                <label htmlFor="ws-logo">Agency Logo</label>
                <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
                  <input
                    id="ws-logo"
                    type="text"
                    value={logoUrl}
                    disabled={!canEdit}
                    onChange={(e) => setLogoUrl(e.target.value)}
                    placeholder="Upload or paste /images/... URL"
                  />
                  {canEdit && (
                    <label className={styles.btnSecondary} style={{ whiteSpace: "nowrap", cursor: "pointer" }}>
                      {uploading === "logo" ? "…" : "Upload"}
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp"
                        hidden
                        onChange={(e) => void handleFileUpload("logo", e)}
                      />
                    </label>
                  )}
                </div>
              </div>

              <div className={styles.colorRow}>
                <div className={styles.field}>
                  <label htmlFor="ws-primary">Brand Color</label>
                  <div className={styles.colorBox}>
                    <input
                      id="ws-primary"
                      type="color"
                      value={config.primaryColor}
                      disabled={!canEdit}
                      onChange={(e) => setConfig((p) => ({ ...p, primaryColor: e.target.value }))}
                    />
                    <code>{config.primaryColor}</code>
                  </div>
                </div>
                <div className={styles.field}>
                  <label htmlFor="ws-accent">Accent Color</label>
                  <div className={styles.colorBox}>
                    <input
                      id="ws-accent"
                      type="color"
                      value={config.accentColor}
                      disabled={!canEdit}
                      onChange={(e) => setConfig((p) => ({ ...p, accentColor: e.target.value }))}
                    />
                    <code>{config.accentColor}</code>
                  </div>
                </div>
              </div>

              <div className={styles.field}>
                <label htmlFor="ws-typo">Typography Style</label>
                <select
                  id="ws-typo"
                  value={config.typography}
                  disabled={!canEdit}
                  onChange={(e) =>
                    setConfig((p) => ({ ...p, typography: e.target.value as WebsiteTypographyOption }))
                  }
                >
                  <option value="editorial">Editorial Luxury Serif + Sans</option>
                  <option value="modern">Modern Geometric Sans</option>
                  <option value="classic">Classic Real Estate Brand</option>
                </select>
              </div>
            </div>

            <div className={styles.controlGroup}>
              <h3 className={styles.controlGroupTitle}>Homepage Hero</h3>
              <div className={styles.field}>
                <label htmlFor="ws-headline">Headline</label>
                <input
                  id="ws-headline"
                  value={config.heroHeadline}
                  maxLength={120}
                  disabled={!canEdit}
                  onChange={(e) => setConfig((p) => ({ ...p, heroHeadline: e.target.value }))}
                />
              </div>

              <div className={styles.field}>
                <label htmlFor="ws-desc">Introduction Description</label>
                <textarea
                  id="ws-desc"
                  rows={3}
                  maxLength={400}
                  value={config.heroDescription}
                  disabled={!canEdit}
                  onChange={(e) => setConfig((p) => ({ ...p, heroDescription: e.target.value }))}
                />
              </div>

              <div className={styles.field}>
                <label htmlFor="ws-cta">Primary CTA Button Text</label>
                <input
                  id="ws-cta"
                  value={config.ctaText}
                  maxLength={40}
                  disabled={!canEdit}
                  onChange={(e) => setConfig((p) => ({ ...p, ctaText: e.target.value }))}
                />
              </div>

              <div className={styles.field}>
                <label htmlFor="ws-hero-img">Hero Image</label>
                <div style={{ display: "flex", gap: 8 }}>
                  <select
                    id="ws-hero-img"
                    value={
                      config.heroImageUrl === "/images/architecture.jpg" ||
                      config.heroImageUrl === "/images/interior.jpg"
                        ? config.heroImageUrl
                        : "custom"
                    }
                    disabled={!canEdit}
                    onChange={(e) => {
                      if (e.target.value !== "custom") {
                        setConfig((p) => ({ ...p, heroImageUrl: e.target.value }));
                      }
                    }}
                  >
                    <option value="/images/architecture.jpg">Architectural Exterior</option>
                    <option value="/images/interior.jpg">Modern Living Interior</option>
                    {config.heroImageUrl !== "/images/architecture.jpg" &&
                      config.heroImageUrl !== "/images/interior.jpg" && (
                        <option value="custom">Custom Uploaded Image</option>
                      )}
                  </select>
                  {canEdit && (
                    <label className={styles.btnSecondary} style={{ whiteSpace: "nowrap", cursor: "pointer" }}>
                      {uploading === "hero" ? "…" : "Upload"}
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp"
                        hidden
                        onChange={(e) => void handleFileUpload("hero", e)}
                      />
                    </label>
                  )}
                </div>
              </div>
            </div>

            <div className={styles.controlGroup}>
              <h3 className={styles.controlGroupTitle}>
                Featured Properties ({config.featuredPropertyIds.length} selected)
              </h3>
              <p style={{ margin: 0, fontSize: 12, color: "var(--muted)" }}>
                Leave unchecked to automatically highlight your CRM featured &amp; newest published properties.
              </p>
              <div className={styles.featuredPickList}>
                {listings.allPublished.map((p) => {
                  const checked = config.featuredPropertyIds.includes(p.id);
                  return (
                    <label key={p.id} className={styles.featuredPickItem}>
                      <input
                        type="checkbox"
                        checked={checked}
                        disabled={!canEdit}
                        onChange={() => toggleFeaturedProperty(p.id)}
                      />
                      <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                        {p.title} · {p.locality}
                      </span>
                    </label>
                  );
                })}
                {listings.allPublished.length === 0 && (
                  <span style={{ fontSize: 12.5, color: "var(--muted)" }}>
                    Publish properties in Properties CRM to feature them here.
                  </span>
                )}
              </div>
            </div>

            <div className={styles.controlGroup}>
              <h3 className={styles.controlGroupTitle}>Visible Homepage Sections</h3>
              <div className={styles.toggleGrid}>
                {SECTION_LABELS.map((sec) => (
                  <label key={sec.key} className={styles.toggleItem}>
                    <input
                      type="checkbox"
                      checked={config.sections[sec.key]}
                      disabled={!canEdit}
                      onChange={(e) =>
                        setConfig((p) => ({
                          ...p,
                          sections: { ...p.sections, [sec.key]: e.target.checked },
                        }))
                      }
                    />
                    <span>{sec.label}</span>
                  </label>
                ))}
              </div>
            </div>

            <div className={styles.controlGroup}>
              <h3 className={styles.controlGroupTitle}>Contact, Social &amp; Footer</h3>
              <div className={styles.field}>
                <label htmlFor="ws-phone">Website Phone Override</label>
                <input
                  id="ws-phone"
                  value={config.customPhone || ""}
                  placeholder={agency.phone || "Uses agency profile phone"}
                  disabled={!canEdit}
                  onChange={(e) => setConfig((p) => ({ ...p, customPhone: e.target.value }))}
                />
              </div>
              <div className={styles.field}>
                <label htmlFor="ws-wa">Website WhatsApp Override</label>
                <input
                  id="ws-wa"
                  value={config.customWhatsApp || ""}
                  placeholder={agency.whatsapp || "Uses agency WhatsApp"}
                  disabled={!canEdit}
                  onChange={(e) => setConfig((p) => ({ ...p, customWhatsApp: e.target.value }))}
                />
              </div>
              <div className={styles.field}>
                <label htmlFor="ws-email">Website Public Email</label>
                <input
                  id="ws-email"
                  type="email"
                  value={config.customEmail || ""}
                  placeholder={agency.contact_email || "contact@agency.com"}
                  disabled={!canEdit}
                  onChange={(e) => setConfig((p) => ({ ...p, customEmail: e.target.value }))}
                />
              </div>
              <div className={styles.field}>
                <label htmlFor="ws-ig">Instagram URL</label>
                <input
                  id="ws-ig"
                  value={config.socialLinks.instagram || ""}
                  placeholder="https://instagram.com/..."
                  disabled={!canEdit}
                  onChange={(e) =>
                    setConfig((p) => ({
                      ...p,
                      socialLinks: { ...p.socialLinks, instagram: e.target.value },
                    }))
                  }
                />
              </div>
              <div className={styles.field}>
                <label htmlFor="ws-li">LinkedIn URL</label>
                <input
                  id="ws-li"
                  value={config.socialLinks.linkedin || ""}
                  placeholder="https://linkedin.com/company/..."
                  disabled={!canEdit}
                  onChange={(e) =>
                    setConfig((p) => ({
                      ...p,
                      socialLinks: { ...p.socialLinks, linkedin: e.target.value },
                    }))
                  }
                />
              </div>
              <div className={styles.field}>
                <label htmlFor="ws-footer">Footer Tagline</label>
                <input
                  id="ws-footer"
                  value={config.footerNote}
                  maxLength={160}
                  disabled={!canEdit}
                  onChange={(e) => setConfig((p) => ({ ...p, footerNote: e.target.value }))}
                />
              </div>
            </div>
          </aside>

          {/* RIGHT LIVE INTERACTIVE PREVIEW */}
          <section className={styles.previewPane} aria-label="Live Website Preview">
            <div className={styles.previewToolbar}>
              <div>
                <strong style={{ fontSize: 14 }}>{activeTemplate.name}</strong>
                <span style={{ marginLeft: 8, fontSize: 12.5, color: "var(--muted)" }}>
                  Live interactive preview
                </span>
              </div>

              <div className={styles.tabs}>
                {(["desktop", "tablet", "mobile"] as const).map((vp) => (
                  <button
                    key={vp}
                    type="button"
                    className={`${styles.tabBtn} ${studioViewport === vp ? styles.tabBtnActive : ""}`}
                    onClick={() => setStudioViewport(vp)}
                  >
                    {vp[0].toUpperCase() + vp.slice(1)}
                  </button>
                ))}
              </div>
            </div>

            <div className={styles.viewportFrameWrap}>
              <div className={styles.browserChrome} style={{ width: previewWidth }}>
                <div className={styles.browserTop}>
                  <div className={styles.browserDots}>
                    <span />
                    <span />
                    <span />
                  </div>
                  <span>nammabhoomi.in{publicUrlPath}</span>
                  <span>{studioViewport}</span>
                </div>
                <div className={styles.browserScroll}>
                  <AgencyWebsiteHome
                    agency={previewAgency}
                    config={config}
                    listings={listings}
                    team={team}
                    services={services}
                    isStaffViewer
                  />
                </div>
              </div>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
