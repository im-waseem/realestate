"use client";

import Link from "next/link";
import { QRCodeSVG } from "qrcode.react";
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { UiIcon } from "@/components/ui-icon";
import {
  AI_MODIFIER_INSTRUCTIONS,
  AI_POSTER_STYLES,
  autoSelectAiStyleForProperty,
  buildRealEstatePosterPrompt,
} from "@/lib/qr-poster/prompt-builder";
import {
  exportPosterCanvasToPdf,
  exportPosterCanvasToPng,
  renderPosterToCanvas,
} from "@/lib/qr-poster/renderer";
import {
  buildDestinationUrl,
  buildInitialPosterState,
  formatIndianPrice,
  getDefaultCopyForDestination,
  getPosterTemplate,
  POSTER_TEMPLATES,
} from "@/lib/qr-poster/templates";
import {
  POSTER_SIZE_PRESETS,
  type AiPosterModifier,
  type AiPosterStyleId,
  type PosterAgencyContext,
  type PosterDesignState,
  type PosterDestinationType,
  type PosterPropertyItem,
  type PosterSizeId,
  type PosterTemplateId,
  type QrErrorCorrectionLevel,
  type QrFrameStyle,
} from "@/lib/qr-poster/types";
import { getQrContrastRatio, type QrDecodeVerificationResult } from "@/lib/qr-poster/validate";
import styles from "./PosterDesigner.module.css";

type ControlTab = "templates" | "destination" | "content" | "style" | "ai-size";

interface PosterDesignerProps {
  agency: PosterAgencyContext;
  properties: PosterPropertyItem[];
  nanoBananaAvailable: boolean;
}

export function PosterDesigner({
  agency,
  properties,
  nanoBananaAvailable,
}: PosterDesignerProps) {
  const initialState = useMemo(
    () => buildInitialPosterState(agency, properties, "luxury-gold"),
    [agency, properties],
  );

  const [design, setDesign] = useState<PosterDesignState>(initialState);
  const [past, setPast] = useState<PosterDesignState[]>([]);
  const [future, setFuture] = useState<PosterDesignState[]>([]);
  const [activeTab, setActiveTab] = useState<ControlTab>("templates");
  const [zoomMode, setZoomMode] = useState<"fit" | "75" | "100">("fit");

  const [customAiDirection, setCustomAiDirection] = useState("");
  const [activeModifiers, setActiveModifiers] = useState<AiPosterModifier[]>([]);
  const [useReferencePhoto, setUseReferencePhoto] = useState(true);
  const [generatingAi, setGeneratingAi] = useState(false);
  const [uploadingTarget, setUploadingTarget] = useState<"logo" | "bg" | "center" | null>(null);
  const [exporting, setExporting] = useState<"png" | "pdf" | null>(null);
  const [statusMessage, setStatusMessage] = useState("");
  const [errorMessage, setErrorMessage] = useState("");
  const [previewModalSrc, setPreviewModalSrc] = useState<string | null>(null);
  const [qrVerification, setQrVerification] = useState<QrDecodeVerificationResult>({
    valid: true,
    decodedText: null,
    contrastRatio: 16,
    lowContrast: false,
  });

  const configuredOrigin = process.env.NEXT_PUBLIC_SITE_URL?.trim().replace(/\/$/, "");
  const browserOrigin = useSyncExternalStore(() => () => {}, () => window.location.origin, () => configuredOrigin || "");
  const siteOrigin = browserOrigin || configuredOrigin || "https://nammabhoomi.in";

  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const qrSvgWrapRef = useRef<HTMLDivElement | null>(null);

  const selectedProperty = useMemo(
    () => properties.find((p) => p.id === design.selectedPropertyId),
    [properties, design.selectedPropertyId],
  );

  const destinationUrl = useMemo(
    () => buildDestinationUrl(design, agency, siteOrigin),
    [design, agency, siteOrigin],
  );

  const currentPreset = POSTER_SIZE_PRESETS[design.sizeId];
  const exportWidth =
    design.sizeId === "custom"
      ? Math.min(4000, Math.max(600, Math.round(design.customWidth || 1200)))
      : currentPreset.width;
  const exportHeight =
    design.sizeId === "custom"
      ? Math.min(4000, Math.max(600, Math.round(design.customHeight || 1500)))
      : currentPreset.height;

  const previewScale = Math.min(1, 900 / Math.max(exportWidth, exportHeight));
  const previewWidth = Math.round(exportWidth * previewScale);
  const previewHeight = Math.round(exportHeight * previewScale);

  const qrContrastRatio = useMemo(
    () => getQrContrastRatio(design.qrColor, design.qrBgColor),
    [design.qrColor, design.qrBgColor],
  );

  const builtAiPrompt = useMemo(
    () =>
      buildRealEstatePosterPrompt({
        property: design.destinationType === "property-page" ? selectedProperty : undefined,
        agency,
        state: design,
        destinationUrl,
        styleId: design.aiStyleId,
        dimensions: {
          width: exportWidth,
          height: exportHeight,
          label: currentPreset.label,
        },
        modifiers: activeModifiers,
        customDirection: customAiDirection,
        hasReferencePhoto:
          useReferencePhoto &&
          design.destinationType === "property-page" &&
          Boolean(selectedProperty?.imageUrl),
      }),
    [
      design,
      selectedProperty,
      agency,
      destinationUrl,
      exportWidth,
      exportHeight,
      currentPreset.label,
      activeModifiers,
      customAiDirection,
      useReferencePhoto,
    ],
  );

  const commitDesign = useCallback((updater: (prev: PosterDesignState) => PosterDesignState) => {
    setDesign((prev) => {
      const next = updater(prev);
      setPast((history) => [...history.slice(-24), prev]);
      setFuture([]);
      return next;
    });
  }, []);

  function undo() {
    if (past.length === 0) return;
    const previous = past[past.length - 1];
    setPast((h) => h.slice(0, -1));
    setFuture((f) => [design, ...f]);
    setDesign(previous);
  }

  function redo() {
    if (future.length === 0) return;
    const next = future[0];
    setFuture((f) => f.slice(1));
    setPast((h) => [...h, design]);
    setDesign(next);
  }

  function resetDesign() {
    commitDesign(() => initialState);
    setErrorMessage("");
    setStatusMessage("Poster reset to default agency template.");
  }

  function applyTemplate(templateId: PosterTemplateId) {
    const tpl = getPosterTemplate(templateId);
    commitDesign((prev) => {
      const defaults = getDefaultCopyForDestination(
        prev.destinationType,
        tpl,
        properties.find((p) => p.id === prev.selectedPropertyId),
      );
      return {
        ...prev,
        templateId: tpl.id,
        qrFrameStyle: tpl.qrFrameStyle,
        backgroundColor: tpl.backgroundColor,
        secondaryColor: tpl.secondaryColor,
        accentColor: tpl.accentColor,
        textColor: tpl.textColor,
        qrColor: tpl.qrColor,
        qrBgColor: tpl.qrBgColor,
        heading: defaults.heading,
        subheadline: defaults.subheadline,
        ctaLabel: defaults.ctaLabel,
      };
    });
    setStatusMessage(`Applied ${tpl.name} template.`);
  }

  function changeDestination(destinationType: PosterDestinationType, nextPropertyId?: string) {
    commitDesign((prev) => {
      const propId = nextPropertyId ?? prev.selectedPropertyId;
      const prop = properties.find((p) => p.id === propId);
      const tpl = getPosterTemplate(prev.templateId);
      const defaults = getDefaultCopyForDestination(destinationType, tpl, prop);
      const suggestedAiStyle =
        destinationType === "property-page" ? autoSelectAiStyleForProperty(prop) : prev.aiStyleId;

      return {
        ...prev,
        destinationType,
        selectedPropertyId: propId,
        aiStyleId: suggestedAiStyle,
        heading: defaults.heading,
        subheadline: defaults.subheadline,
        ctaLabel: defaults.ctaLabel,
        propertyImageUrl: prop?.imageUrl || prev.propertyImageUrl,
      };
    });
  }

  // Re-render live preview canvas whenever design state or destination changes
  useEffect(() => {
    let cancelled = false;
    const canvas = previewCanvasRef.current;
    const svgEl = qrSvgWrapRef.current?.querySelector("svg") ?? null;
    if (!canvas) return;

    const timer = window.setTimeout(() => {
      void renderPosterToCanvas({
        canvas,
        state: design,
        destinationUrl,
        qrSvgElement: svgEl,
        selectedProperty,
        width: previewWidth,
        height: previewHeight,
      })
        .then((res) => {
          if (!cancelled) setQrVerification(res.verification);
        })
        .catch(() => {
          if (!cancelled) {
            setQrVerification({
              valid: false,
              decodedText: null,
              contrastRatio: qrContrastRatio,
              lowContrast: qrContrastRatio < 3.2,
              reason: "Unable to render QR preview.",
            });
          }
        });
    }, 50);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [design, destinationUrl, selectedProperty, previewWidth, previewHeight, qrContrastRatio]);

  async function handleImageUpload(file: File | undefined, target: "logo" | "bg" | "center") {
    if (!file) return;
    setUploadingTarget(target);
    setErrorMessage("");
    setStatusMessage("");

    try {
      const form = new FormData();
      form.set("file", file);
      const res = await fetch("/api/uploads", { method: "POST", body: form });
      const data = (await res.json()) as { url?: string; error?: string };
      if (!res.ok || !data.url) {
        throw new Error(data.error || "Image upload failed.");
      }

      const uploadedUrl = data.url;
      commitDesign((prev) => {
        if (target === "logo") {
          return {
            ...prev,
            logoUrl: uploadedUrl,
            visibility: { ...prev.visibility, showLogo: true },
          };
        }
        if (target === "center") {
          return {
            ...prev,
            centerLogoUrl: uploadedUrl,
            qrErrorLevel: "H",
            visibility: { ...prev.visibility, showCenterLogo: true },
          };
        }
        return { ...prev, backgroundImageUrl: uploadedUrl };
      });
      setStatusMessage("Image uploaded and applied to poster.");
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : "Image upload failed.");
    } finally {
      setUploadingTarget(null);
    }
  }

  function selectAiStyle(styleId: AiPosterStyleId) {
    const def = AI_POSTER_STYLES.find((s) => s.id === styleId);
    if (!def) return;
    const tpl = getPosterTemplate(def.pairedTemplateId);
    commitDesign((prev) => {
      const defaults = getDefaultCopyForDestination(
        prev.destinationType,
        tpl,
        properties.find((p) => p.id === prev.selectedPropertyId),
      );
      return {
        ...prev,
        aiStyleId: def.id,
        templateId: tpl.id,
        qrFrameStyle: tpl.qrFrameStyle,
        backgroundColor: tpl.backgroundColor,
        secondaryColor: tpl.secondaryColor,
        accentColor: tpl.accentColor,
        textColor: tpl.textColor,
        qrColor: tpl.qrColor,
        qrBgColor: tpl.qrBgColor,
        heading: defaults.heading,
        subheadline: defaults.subheadline,
        ctaLabel: defaults.ctaLabel,
      };
    });
    setStatusMessage(`Selected AI style: ${def.label}.`);
  }

  function toggleModifierAndGenerate(modifier: AiPosterModifier) {
    const nextMods = activeModifiers.includes(modifier)
      ? activeModifiers.filter((m) => m !== modifier)
      : [...activeModifiers, modifier];
    setActiveModifiers(nextMods);
    void handleGenerateAiBackground(nextMods);
  }

  async function handleGenerateAiBackground(modifiersOverride?: AiPosterModifier[]) {
    setGeneratingAi(true);
    setErrorMessage("");
    setStatusMessage("");
    try {
      const ratioMap: Record<PosterSizeId, "3:4" | "9:16" | "1:1" | "4:5"> = {
        "instagram-portrait": "4:5",
        "instagram-story": "9:16",
        "square-social": "1:1",
        "a4-portrait": "3:4",
        "a5-flyer": "3:4",
        custom: "4:5",
      };

      const modsToUse = modifiersOverride ?? activeModifiers;
      const includeRef =
        useReferencePhoto &&
        design.destinationType === "property-page" &&
        Boolean(selectedProperty?.imageUrl);

      const dynamicPrompt = buildRealEstatePosterPrompt({
        property: design.destinationType === "property-page" ? selectedProperty : undefined,
        agency,
        state: design,
        destinationUrl,
        styleId: design.aiStyleId,
        dimensions: {
          width: exportWidth,
          height: exportHeight,
          label: currentPreset.label,
        },
        modifiers: modsToUse,
        customDirection: customAiDirection,
        hasReferencePhoto: includeRef,
      });

      const res = await fetch("/api/marketing/qr-poster/ai-background", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          prompt: dynamicPrompt.prompt,
          aspectRatio: ratioMap[design.sizeId],
          referenceImageUrl: includeRef ? selectedProperty?.imageUrl || "" : "",
        }),
      });
      const data = (await res.json()) as {
        imageDataUrl?: string;
        model?: string;
        usedReferencePhoto?: boolean;
        error?: string;
      };
      if (!res.ok || !data.imageDataUrl) {
        throw new Error(data.error || "Unable to generate AI background.");
      }

      const generated = data.imageDataUrl;
      commitDesign((prev) => ({
        ...prev,
        backgroundImageUrl: generated,
      }));
      setStatusMessage(
        `Nano Banana (${dynamicPrompt.styleDefinition.shortLabel}) backdrop generated via OpenRouter${
          data.usedReferencePhoto ? " using listed property photo reference" : ""
        }.`,
      );
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : "AI background generation failed.");
    } finally {
      setGeneratingAi(false);
    }
  }

  async function handleExport(kind: "png" | "pdf") {
    setExporting(kind);
    setErrorMessage("");
    setStatusMessage("");

    try {
      const svgEl = qrSvgWrapRef.current?.querySelector("svg") ?? null;
      const offscreen = document.createElement("canvas");
      const rendered = await renderPosterToCanvas({
        canvas: offscreen,
        state: design,
        destinationUrl,
        qrSvgElement: svgEl,
        selectedProperty,
        width: exportWidth,
        height: exportHeight,
      });

      setQrVerification(rendered.verification);

      if (!rendered.verification.valid) {
        throw new Error(
          rendered.verification.reason ||
            "Export blocked: generated QR code did not pass scan verification.",
        );
      }

      const baseSlug =
        (design.agencyName || "agency")
          .trim()
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, "-")
          .replace(/^-|-$/g, "") || "nammabhoomi";

      if (kind === "png") {
        exportPosterCanvasToPng(offscreen, `${baseSlug}-qr-poster-${design.sizeId}.png`);
        setStatusMessage(`Exported verified ${exportWidth}×${exportHeight}px PNG poster.`);
      } else {
        await exportPosterCanvasToPdf(
          offscreen,
          currentPreset,
          exportWidth,
          exportHeight,
          `${baseSlug}-qr-poster-${design.sizeId}.pdf`,
        );
        setStatusMessage(`Exported verified print-ready PDF (${currentPreset.label}).`);
      }
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : "Poster export failed.");
    } finally {
      setExporting(null);
    }
  }

  function openFullPreview() {
    const canvas = previewCanvasRef.current;
    if (!canvas) return;
    setPreviewModalSrc(canvas.toDataURL("image/png", 1.0));
  }

  return (
    <div className={styles.designerWrap}>
      {/* Hidden high-ECC SVG source used cleanly by Canvas compositor */}
      <div
        ref={qrSvgWrapRef}
        aria-hidden="true"
        style={{ position: "absolute", width: 0, height: 0, overflow: "hidden", pointerEvents: "none" }}
      >
        <QRCodeSVG
          value={destinationUrl || "https://nammabhoomi.in"}
          size={512}
          level={design.qrErrorLevel}
          fgColor={design.qrColor}
          bgColor={design.qrBgColor}
        />
      </div>

      {/* Header + Primary Actions */}
      <header className={styles.topBar}>
        <div>
          <p className="kicker">AGENCY MARKETING STUDIO</p>
          <h1 className={styles.title}>QR Poster Designer</h1>
          <p className={styles.subtitle}>
            Create print-ready flyers, showroom standees, and social QR posters populated straight from your NammaBhoomi agency &amp; listings.
          </p>
        </div>

        <div className={styles.topActions}>
          <Link href="/dashboard#agency-details" className={styles.secondaryBtn}>
            ← Back to Profile
          </Link>
          <button type="button" className={styles.secondaryBtn} onClick={undo} disabled={past.length === 0}>
            Undo
          </button>
          <button type="button" className={styles.secondaryBtn} onClick={redo} disabled={future.length === 0}>
            Redo
          </button>
          <button type="button" className={styles.secondaryBtn} onClick={resetDesign}>
            Reset
          </button>
          <button
            type="button"
            className={styles.secondaryBtn}
            onClick={() => {
              setActiveTab("ai-size");
              void handleGenerateAiBackground();
            }}
            disabled={generatingAi}
          >
            <UiIcon name="sparkles" size={14} />
            <span>{generatingAi ? "Generating AI…" : "Generate with AI"}</span>
          </button>
          <button
            type="button"
            className={styles.limeBtn}
            onClick={() => void handleExport("png")}
            disabled={exporting !== null}
          >
            {exporting === "png" ? "Exporting PNG…" : "Download PNG"}
          </button>
          <button
            type="button"
            className={styles.secondaryBtn}
            onClick={() => void handleExport("pdf")}
            disabled={exporting !== null}
          >
            {exporting === "pdf" ? "Building PDF…" : "Print PDF"}
          </button>
        </div>
      </header>

      <div className={styles.studioGrid}>
        {/* LEFT CONTROL PANEL */}
        <aside className={styles.controlsPanel} aria-label="Poster customization controls">
          <div className={styles.tabBar} role="tablist">
            {[
              { id: "templates" as const, label: "Templates" },
              { id: "destination" as const, label: "QR Target" },
              { id: "content" as const, label: "Text & Info" },
              { id: "style" as const, label: "Colors & QR" },
              { id: "ai-size" as const, label: "AI & Size" },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={activeTab === tab.id}
                className={`${styles.tabBtn} ${activeTab === tab.id ? styles.tabBtnActive : ""}`}
                onClick={() => setActiveTab(tab.id)}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className={styles.controlScroll}>
            {activeTab === "templates" && (
              <>
                <p className={styles.helperText}>
                  Choose a layout tailored for luxury brochures, storefront boards, Instagram posts, or open houses.
                </p>
                <div className={styles.templateGrid}>
                  {POSTER_TEMPLATES.map((tpl) => (
                    <button
                      key={tpl.id}
                      type="button"
                      className={`${styles.templateCard} ${
                        design.templateId === tpl.id ? styles.templateCardActive : ""
                      }`}
                      onClick={() => applyTemplate(tpl.id)}
                    >
                      <div className={styles.swatchRow} aria-hidden="true">
                        {tpl.swatchColors.map((hex, i) => (
                          <span key={`${tpl.id}-${i}`} className={styles.swatchDot} style={{ background: hex }} />
                        ))}
                      </div>
                      <span className={styles.templateName}>{tpl.name}</span>
                      <span className={styles.templateSub}>{tpl.subtitle}</span>
                    </button>
                  ))}
                </div>
              </>
            )}

            {activeTab === "destination" && (
              <>
                <div className={styles.fieldGroup}>
                  <label htmlFor="qr-dest-type" className={styles.fieldLabel}>
                    QR Code Destination
                  </label>
                  <select
                    id="qr-dest-type"
                    className={styles.select}
                    value={design.destinationType}
                    onChange={(e) => changeDestination(e.target.value as PosterDestinationType)}
                  >
                    <option value="agency-catalogue">Public Agency Property Catalogue</option>
                    <option value="property-page">Individual Property Page</option>
                    <option value="agency-profile">Agency Profile</option>
                    <option value="contact-agency">Contact Agency / Enquiry</option>
                    <option value="whatsapp-enquiry">WhatsApp Enquiry Link</option>
                    <option value="custom-url">Custom URL</option>
                  </select>
                </div>

                {design.destinationType === "property-page" && (
                  <div className={styles.fieldGroup}>
                    <label htmlFor="qr-property-select" className={styles.fieldLabel}>
                      Select Agency Property
                    </label>
                    {properties.length > 0 ? (
                      <select
                        id="qr-property-select"
                        className={styles.select}
                        value={design.selectedPropertyId}
                        onChange={(e) => changeDestination("property-page", e.target.value)}
                      >
                        {properties.map((prop) => (
                          <option key={prop.id} value={prop.id}>
                            {prop.title} {prop.price ? `(${formatIndianPrice(prop.price)})` : ""}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <p className={styles.helperText}>
                        No active properties found in your workspace yet. Publish a property first.
                      </p>
                    )}

                    <label className={styles.toggleCheck}>
                      <input
                        type="checkbox"
                        checked={design.visibility.showPropertyCard}
                        onChange={(e) =>
                          commitDesign((prev) => ({
                            ...prev,
                            visibility: { ...prev.visibility, showPropertyCard: e.target.checked },
                          }))
                        }
                      />
                      Show property photo, specs &amp; price card on poster
                    </label>
                  </div>
                )}

                {design.destinationType === "custom-url" && (
                  <div className={styles.fieldGroup}>
                    <label htmlFor="qr-custom-url" className={styles.fieldLabel}>
                      Custom Destination URL
                    </label>
                    <input
                      id="qr-custom-url"
                      className={styles.input}
                      type="url"
                      placeholder="https://your-website.com/project"
                      value={design.customUrl}
                      onChange={(e) =>
                        commitDesign((prev) => ({ ...prev, customUrl: e.target.value }))
                      }
                    />
                  </div>
                )}

                <div className={styles.fieldGroup}>
                  <span className={styles.fieldLabel}>Live Encoded QR URL</span>
                  <div className={styles.urlReadout}>{destinationUrl}</div>
                </div>
              </>
            )}

            {activeTab === "content" && (
              <>
                <div className={styles.fieldGroup}>
                  <div className={styles.fieldLabelRow}>
                    <label htmlFor="p-agency-name" className={styles.fieldLabel}>Agency Name</label>
                    <label className={styles.toggleCheck}>
                      <input
                        type="checkbox"
                        checked={design.visibility.showAgencyName}
                        onChange={(e) =>
                          commitDesign((p) => ({
                            ...p,
                            visibility: { ...p.visibility, showAgencyName: e.target.checked },
                          }))
                        }
                      />
                      Show
                    </label>
                  </div>
                  <input
                    id="p-agency-name"
                    className={styles.input}
                    value={design.agencyName}
                    onChange={(e) => commitDesign((p) => ({ ...p, agencyName: e.target.value }))}
                  />
                </div>

                <div className={styles.fieldGroup}>
                  <div className={styles.fieldLabelRow}>
                    <label htmlFor="p-tagline" className={styles.fieldLabel}>Tagline / Location</label>
                    <label className={styles.toggleCheck}>
                      <input
                        type="checkbox"
                        checked={design.visibility.showTagline}
                        onChange={(e) =>
                          commitDesign((p) => ({
                            ...p,
                            visibility: { ...p.visibility, showTagline: e.target.checked },
                          }))
                        }
                      />
                      Show
                    </label>
                  </div>
                  <input
                    id="p-tagline"
                    className={styles.input}
                    value={design.tagline}
                    onChange={(e) => commitDesign((p) => ({ ...p, tagline: e.target.value }))}
                  />
                </div>

                <div className={styles.fieldGroup}>
                  <label htmlFor="p-heading" className={styles.fieldLabel}>Poster Heading</label>
                  <input
                    id="p-heading"
                    className={styles.input}
                    value={design.heading}
                    onChange={(e) => commitDesign((p) => ({ ...p, heading: e.target.value }))}
                  />
                </div>

                <div className={styles.fieldGroup}>
                  <label htmlFor="p-sub" className={styles.fieldLabel}>Supporting Subheadline</label>
                  <input
                    id="p-sub"
                    className={styles.input}
                    value={design.subheadline}
                    onChange={(e) => commitDesign((p) => ({ ...p, subheadline: e.target.value }))}
                  />
                </div>

                <div className={styles.fieldGroup}>
                  <label htmlFor="p-cta" className={styles.fieldLabel}>Scan Call-to-Action</label>
                  <input
                    id="p-cta"
                    className={styles.input}
                    value={design.ctaLabel}
                    onChange={(e) => commitDesign((p) => ({ ...p, ctaLabel: e.target.value }))}
                  />
                </div>

                <div className={styles.fieldGroup}>
                  <div className={styles.fieldLabelRow}>
                    <label htmlFor="p-desc" className={styles.fieldLabel}>Short Description</label>
                    <label className={styles.toggleCheck}>
                      <input
                        type="checkbox"
                        checked={design.visibility.showDescription}
                        onChange={(e) =>
                          commitDesign((p) => ({
                            ...p,
                            visibility: { ...p.visibility, showDescription: e.target.checked },
                          }))
                        }
                      />
                      Show
                    </label>
                  </div>
                  <textarea
                    id="p-desc"
                    rows={2}
                    className={styles.textarea}
                    value={design.description}
                    onChange={(e) => commitDesign((p) => ({ ...p, description: e.target.value }))}
                  />
                </div>

                <div className={styles.twoCol}>
                  <div className={styles.fieldGroup}>
                    <div className={styles.fieldLabelRow}>
                      <label htmlFor="p-phone" className={styles.fieldLabel}>Phone</label>
                      <label className={styles.toggleCheck}>
                        <input
                          type="checkbox"
                          checked={design.visibility.showPhone}
                          onChange={(e) =>
                            commitDesign((p) => ({
                              ...p,
                              visibility: { ...p.visibility, showPhone: e.target.checked },
                            }))
                          }
                        />
                        Show
                      </label>
                    </div>
                    <input
                      id="p-phone"
                      className={styles.input}
                      value={design.phone}
                      onChange={(e) => commitDesign((p) => ({ ...p, phone: e.target.value }))}
                    />
                  </div>

                  <div className={styles.fieldGroup}>
                    <div className={styles.fieldLabelRow}>
                      <label htmlFor="p-wa" className={styles.fieldLabel}>WhatsApp</label>
                      <label className={styles.toggleCheck}>
                        <input
                          type="checkbox"
                          checked={design.visibility.showWhatsApp}
                          onChange={(e) =>
                            commitDesign((p) => ({
                              ...p,
                              visibility: { ...p.visibility, showWhatsApp: e.target.checked },
                            }))
                          }
                        />
                        Show
                      </label>
                    </div>
                    <input
                      id="p-wa"
                      className={styles.input}
                      value={design.whatsapp}
                      onChange={(e) => commitDesign((p) => ({ ...p, whatsapp: e.target.value }))}
                    />
                  </div>
                </div>

                <div className={styles.twoCol}>
                  <div className={styles.fieldGroup}>
                    <div className={styles.fieldLabelRow}>
                      <label htmlFor="p-web" className={styles.fieldLabel}>Website</label>
                      <label className={styles.toggleCheck}>
                        <input
                          type="checkbox"
                          checked={design.visibility.showWebsite}
                          onChange={(e) =>
                            commitDesign((p) => ({
                              ...p,
                              visibility: { ...p.visibility, showWebsite: e.target.checked },
                            }))
                          }
                        />
                        Show
                      </label>
                    </div>
                    <input
                      id="p-web"
                      className={styles.input}
                      value={design.website}
                      onChange={(e) => commitDesign((p) => ({ ...p, website: e.target.value }))}
                    />
                  </div>

                  <div className={styles.fieldGroup}>
                    <div className={styles.fieldLabelRow}>
                      <label htmlFor="p-social" className={styles.fieldLabel}>Social Handle</label>
                      <label className={styles.toggleCheck}>
                        <input
                          type="checkbox"
                          checked={design.visibility.showSocialHandle}
                          onChange={(e) =>
                            commitDesign((p) => ({
                              ...p,
                              visibility: { ...p.visibility, showSocialHandle: e.target.checked },
                            }))
                          }
                        />
                        Show
                      </label>
                    </div>
                    <input
                      id="p-social"
                      className={styles.input}
                      placeholder="@youragency"
                      value={design.socialHandle}
                      onChange={(e) => commitDesign((p) => ({ ...p, socialHandle: e.target.value }))}
                    />
                  </div>
                </div>

                <div className={styles.fieldGroup}>
                  <div className={styles.fieldLabelRow}>
                    <label htmlFor="p-addr" className={styles.fieldLabel}>Office Address</label>
                    <label className={styles.toggleCheck}>
                      <input
                        type="checkbox"
                        checked={design.visibility.showAddress}
                        onChange={(e) =>
                          commitDesign((p) => ({
                            ...p,
                            visibility: { ...p.visibility, showAddress: e.target.checked },
                          }))
                        }
                      />
                      Show
                    </label>
                  </div>
                  <input
                    id="p-addr"
                    className={styles.input}
                    value={design.address}
                    onChange={(e) => commitDesign((p) => ({ ...p, address: e.target.value }))}
                  />
                </div>

                <div className={styles.fieldGroup}>
                  <div className={styles.fieldLabelRow}>
                    <label htmlFor="p-footer" className={styles.fieldLabel}>Footer Note</label>
                    <label className={styles.toggleCheck}>
                      <input
                        type="checkbox"
                        checked={design.visibility.showFooter}
                        onChange={(e) =>
                          commitDesign((p) => ({
                            ...p,
                            visibility: { ...p.visibility, showFooter: e.target.checked },
                          }))
                        }
                      />
                      Show
                    </label>
                  </div>
                  <input
                    id="p-footer"
                    className={styles.input}
                    value={design.footerText}
                    onChange={(e) => commitDesign((p) => ({ ...p, footerText: e.target.value }))}
                  />
                </div>
              </>
            )}

            {activeTab === "style" && (
              <>
                <div className={styles.fieldGroup}>
                  <div className={styles.fieldLabelRow}>
                    <span className={styles.fieldLabel}>Agency Logo</span>
                    <label className={styles.toggleCheck}>
                      <input
                        type="checkbox"
                        checked={design.visibility.showLogo}
                        onChange={(e) =>
                          commitDesign((p) => ({
                            ...p,
                            visibility: { ...p.visibility, showLogo: e.target.checked },
                          }))
                        }
                      />
                      Show
                    </label>
                  </div>
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    disabled={uploadingTarget !== null}
                    onChange={(e) => {
                      void handleImageUpload(e.target.files?.[0], "logo");
                      e.currentTarget.value = "";
                    }}
                  />
                </div>

                <div className={styles.twoCol}>
                  <div className={styles.fieldGroup}>
                    <span className={styles.fieldLabel}>Background</span>
                    <div className={styles.colorField}>
                      <input
                        type="color"
                        value={design.backgroundColor}
                        onChange={(e) =>
                          commitDesign((p) => ({ ...p, backgroundColor: e.target.value }))
                        }
                      />
                      <code>{design.backgroundColor.toUpperCase()}</code>
                    </div>
                  </div>
                  <div className={styles.fieldGroup}>
                    <span className={styles.fieldLabel}>Secondary</span>
                    <div className={styles.colorField}>
                      <input
                        type="color"
                        value={design.secondaryColor}
                        onChange={(e) =>
                          commitDesign((p) => ({ ...p, secondaryColor: e.target.value }))
                        }
                      />
                      <code>{design.secondaryColor.toUpperCase()}</code>
                    </div>
                  </div>
                  <div className={styles.fieldGroup}>
                    <span className={styles.fieldLabel}>Brand Accent</span>
                    <div className={styles.colorField}>
                      <input
                        type="color"
                        value={design.accentColor}
                        onChange={(e) => commitDesign((p) => ({ ...p, accentColor: e.target.value }))}
                      />
                      <code>{design.accentColor.toUpperCase()}</code>
                    </div>
                  </div>
                  <div className={styles.fieldGroup}>
                    <span className={styles.fieldLabel}>Typography</span>
                    <div className={styles.colorField}>
                      <input
                        type="color"
                        value={design.textColor}
                        onChange={(e) => commitDesign((p) => ({ ...p, textColor: e.target.value }))}
                      />
                      <code>{design.textColor.toUpperCase()}</code>
                    </div>
                  </div>
                </div>

                <div className={styles.fieldGroup}>
                  <span className={styles.fieldLabel}>Custom Background Image</span>
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    disabled={uploadingTarget !== null}
                    onChange={(e) => {
                      void handleImageUpload(e.target.files?.[0], "bg");
                      e.currentTarget.value = "";
                    }}
                  />
                  {design.backgroundImageUrl && (
                    <div className={styles.twoCol}>
                      <input
                        type="range"
                        min={0.15}
                        max={0.85}
                        step={0.05}
                        value={design.backgroundOpacity}
                        onChange={(e) =>
                          commitDesign((p) => ({ ...p, backgroundOpacity: Number(e.target.value) }))
                        }
                      />
                      <button
                        type="button"
                        className={styles.secondaryBtn}
                        onClick={() => commitDesign((p) => ({ ...p, backgroundImageUrl: "" }))}
                      >
                        Remove BG Image
                      </button>
                    </div>
                  )}
                </div>

                <hr style={{ border: 0, borderTop: "1px solid var(--db-border)", margin: "4px 0" }} />

                <div className={styles.twoCol}>
                  <div className={styles.fieldGroup}>
                    <span className={styles.fieldLabel}>QR Module Color</span>
                    <div className={styles.colorField}>
                      <input
                        type="color"
                        value={design.qrColor}
                        onChange={(e) => commitDesign((p) => ({ ...p, qrColor: e.target.value }))}
                      />
                      <code>{design.qrColor.toUpperCase()}</code>
                    </div>
                  </div>
                  <div className={styles.fieldGroup}>
                    <span className={styles.fieldLabel}>QR Card Bg</span>
                    <div className={styles.colorField}>
                      <input
                        type="color"
                        value={design.qrBgColor}
                        onChange={(e) => commitDesign((p) => ({ ...p, qrBgColor: e.target.value }))}
                      />
                      <code>{design.qrBgColor.toUpperCase()}</code>
                    </div>
                  </div>
                </div>

                <div className={styles.twoCol}>
                  <div className={styles.fieldGroup}>
                    <label htmlFor="qr-scale" className={styles.fieldLabel}>
                      QR Size ({Math.round(design.qrScale * 100)}%)
                    </label>
                    <input
                      id="qr-scale"
                      type="range"
                      min={0.34}
                      max={0.52}
                      step={0.02}
                      value={design.qrScale}
                      onChange={(e) => commitDesign((p) => ({ ...p, qrScale: Number(e.target.value) }))}
                    />
                  </div>
                  <div className={styles.fieldGroup}>
                    <label htmlFor="qr-ecc" className={styles.fieldLabel}>Error Correction</label>
                    <select
                      id="qr-ecc"
                      className={styles.select}
                      value={design.qrErrorLevel}
                      onChange={(e) =>
                        commitDesign((p) => ({
                          ...p,
                          qrErrorLevel: e.target.value as QrErrorCorrectionLevel,
                        }))
                      }
                    >
                      <option value="M">Medium (M · 15%)</option>
                      <option value="Q">Quartile (Q · 25%)</option>
                      <option value="H">High (H · 30% Logo Safe)</option>
                    </select>
                  </div>
                </div>

                <div className={styles.twoCol}>
                  <div className={styles.fieldGroup}>
                    <label htmlFor="qr-frame-style" className={styles.fieldLabel}>QR Frame Style</label>
                    <select
                      id="qr-frame-style"
                      className={styles.select}
                      value={design.qrFrameStyle}
                      onChange={(e) =>
                        commitDesign((p) => ({
                          ...p,
                          qrFrameStyle: e.target.value as QrFrameStyle,
                        }))
                      }
                    >
                      <option value="rounded-glass">Rounded Glass</option>
                      <option value="corner-brackets">Corner Brackets</option>
                      <option value="clean-square">Clean Square</option>
                    </select>
                  </div>

                  <div className={styles.fieldGroup}>
                    <span className={styles.fieldLabel}>Corner Frame</span>
                    <label className={styles.toggleCheck} style={{ minHeight: 38 }}>
                      <input
                        type="checkbox"
                        checked={design.visibility.showCornerBrackets}
                        onChange={(e) =>
                          commitDesign((p) => ({
                            ...p,
                            visibility: { ...p.visibility, showCornerBrackets: e.target.checked },
                          }))
                        }
                      />
                      Viewfinder brackets
                    </label>
                  </div>
                </div>

                <div className={styles.fieldGroup}>
                  <div className={styles.fieldLabelRow}>
                    <span className={styles.fieldLabel}>Centre Logo Inside QR</span>
                    <label className={styles.toggleCheck}>
                      <input
                        type="checkbox"
                        checked={design.visibility.showCenterLogo}
                        onChange={(e) =>
                          commitDesign((p) => ({
                            ...p,
                            qrErrorLevel: e.target.checked ? "H" : p.qrErrorLevel,
                            visibility: { ...p.visibility, showCenterLogo: e.target.checked },
                          }))
                        }
                      />
                      Enable
                    </label>
                  </div>
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    disabled={uploadingTarget !== null}
                    onChange={(e) => {
                      void handleImageUpload(e.target.files?.[0], "center");
                      e.currentTarget.value = "";
                    }}
                  />
                  {agency.logoUrl && (
                    <button
                      type="button"
                      className={styles.secondaryBtn}
                      onClick={() =>
                        commitDesign((p) => ({
                          ...p,
                          centerLogoUrl: agency.logoUrl,
                          qrErrorLevel: "H",
                          visibility: { ...p.visibility, showCenterLogo: true },
                        }))
                      }
                    >
                      Use Agency Logo as Centre Emblem
                    </button>
                  )}
                </div>
              </>
            )}

            {activeTab === "ai-size" && (
              <>
                <div className={styles.fieldGroup}>
                  <label htmlFor="poster-size-select" className={styles.fieldLabel}>
                    Export Poster Size
                  </label>
                  <select
                    id="poster-size-select"
                    className={styles.select}
                    value={design.sizeId}
                    onChange={(e) =>
                      commitDesign((p) => ({ ...p, sizeId: e.target.value as PosterSizeId }))
                    }
                  >
                    {Object.values(POSTER_SIZE_PRESETS).map((preset) => (
                      <option key={preset.id} value={preset.id}>
                        {preset.label} — {preset.subtitle}
                      </option>
                    ))}
                  </select>
                </div>

                {design.sizeId === "custom" && (
                  <div className={styles.twoCol}>
                    <div className={styles.fieldGroup}>
                      <label htmlFor="custom-w" className={styles.fieldLabel}>Width (px)</label>
                      <input
                        id="custom-w"
                        type="number"
                        min={600}
                        max={4000}
                        className={styles.input}
                        value={design.customWidth}
                        onChange={(e) =>
                          commitDesign((p) => ({ ...p, customWidth: Number(e.target.value) || 1200 }))
                        }
                      />
                    </div>
                    <div className={styles.fieldGroup}>
                      <label htmlFor="custom-h" className={styles.fieldLabel}>Height (px)</label>
                      <input
                        id="custom-h"
                        type="number"
                        min={600}
                        max={4000}
                        className={styles.input}
                        value={design.customHeight}
                        onChange={(e) =>
                          commitDesign((p) => ({ ...p, customHeight: Number(e.target.value) || 1500 }))
                        }
                      />
                    </div>
                  </div>
                )}

                <div className={styles.aiBox}>
                  <div className={styles.fieldLabelRow}>
                    <span className={styles.sectionTitle}>
                      <UiIcon name="sparkles" size={14} /> Nano Banana AI Studio
                    </span>
                    <span className="muted" style={{ fontSize: 11 }}>
                      {nanoBananaAvailable ? "Ready · OpenRouter" : "OpenRouter key needed"}
                    </span>
                  </div>

                  <p className={styles.helperText}>
                    Automatically builds a property-specific architectural prompt from your real listing &amp; agency records. AI generates background artwork only—QR code, property details &amp; logo are composited cleanly on top.
                  </p>

                  {/* Auto-collected Property & Agency Context Pills */}
                  <div className={styles.presetChips} aria-label="Collected prompt data">
                    {builtAiPrompt.summaryChips.map((chip, idx) => (
                      <span
                        key={`${chip}-${idx}`}
                        className={styles.presetChip}
                        style={{ cursor: "default", borderColor: "var(--db-border)" }}
                      >
                        {chip}
                      </span>
                    ))}
                  </div>

                  {/* 8 Real Estate AI Design Styles */}
                  <div className={styles.fieldGroup}>
                    <label htmlFor="ai-style-select" className={styles.fieldLabel}>
                      AI Poster Design Style
                    </label>
                    <select
                      id="ai-style-select"
                      className={styles.select}
                      value={design.aiStyleId}
                      onChange={(e) => selectAiStyle(e.target.value as AiPosterStyleId)}
                    >
                      {AI_POSTER_STYLES.map((st) => (
                        <option key={st.id} value={st.id}>
                          {st.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  {design.destinationType === "property-page" && selectedProperty?.imageUrl && (
                    <label className={styles.toggleCheck}>
                      <input
                        type="checkbox"
                        checked={useReferencePhoto}
                        onChange={(e) => setUseReferencePhoto(e.target.checked)}
                      />
                      Prioritize listed property photo as AI visual reference
                    </label>
                  )}

                  {/* Quick One-Click Refinements */}
                  <div className={styles.fieldGroup}>
                    <span className={styles.fieldLabel}>Instant Creative Refinements</span>
                    <div className={styles.presetChips}>
                      {(Object.keys(AI_MODIFIER_INSTRUCTIONS) as AiPosterModifier[]).map((modKey) => {
                        const isActive = activeModifiers.includes(modKey);
                        return (
                          <button
                            key={modKey}
                            type="button"
                            disabled={generatingAi}
                            className={styles.presetChip}
                            style={
                              isActive
                                ? {
                                    background: "var(--db-accent-soft)",
                                    borderColor: "var(--db-accent)",
                                    color: "var(--db-text)",
                                  }
                                : undefined
                            }
                            onClick={() => toggleModifierAndGenerate(modKey)}
                          >
                            {AI_MODIFIER_INSTRUCTIONS[modKey].label}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className={styles.fieldGroup}>
                    <label htmlFor="ai-custom-notes" className={styles.fieldLabel}>
                      Additional Creative Notes (optional)
                    </label>
                    <textarea
                      id="ai-custom-notes"
                      rows={2}
                      className={styles.textarea}
                      placeholder="e.g. Emphasize evening balcony lights, brushed brass trim, warm hospitality tone..."
                      value={customAiDirection}
                      onChange={(e) => setCustomAiDirection(e.target.value)}
                    />
                  </div>

                  <div className={styles.twoCol}>
                    <button
                      type="button"
                      className={styles.limeBtn}
                      disabled={generatingAi}
                      onClick={() => void handleGenerateAiBackground()}
                    >
                      {generatingAi
                        ? "Generating…"
                        : design.backgroundImageUrl
                          ? "Regenerate AI BG"
                          : "Generate AI Backdrop"}
                    </button>
                    {design.backgroundImageUrl && (
                      <button
                        type="button"
                        className={styles.secondaryBtn}
                        disabled={generatingAi}
                        onClick={() => commitDesign((p) => ({ ...p, backgroundImageUrl: "" }))}
                      >
                        Clear AI Layer
                      </button>
                    )}
                  </div>

                  <details>
                    <summary className={styles.fieldLabel} style={{ cursor: "pointer" }}>
                      Inspect Dynamic Real Estate Prompt ({builtAiPrompt.prompt.length} chars)
                    </summary>
                    <pre
                      style={{
                        marginTop: 8,
                        padding: 10,
                        borderRadius: 10,
                        background: "var(--db-card)",
                        border: "1px solid var(--db-border)",
                        fontSize: 11,
                        lineHeight: 1.5,
                        whiteSpace: "pre-wrap",
                        maxHeight: 220,
                        overflowY: "auto",
                        color: "var(--db-text-secondary)",
                      }}
                    >
                      {builtAiPrompt.prompt}
                    </pre>
                  </details>

                  {!nanoBananaAvailable && (
                    <p className={styles.helperText}>
                      Save and enable an OpenRouter API key in Super Admin → AI Providers to run live background generation.
                    </p>
                  )}
                </div>
              </>
            )}
          </div>
        </aside>

        {/* RIGHT LIVE CANVAS STAGE */}
        <section className={styles.previewPanel} aria-label="Live poster preview">
          <div className={styles.previewMetaBar}>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center" }}>
              <span
                className={`${styles.scanPill} ${
                  !qrVerification.valid
                    ? styles.scanPillDanger
                    : qrVerification.lowContrast
                      ? styles.scanPillWarn
                      : ""
                }`}
              >
                {qrVerification.valid
                  ? `QR Verified Scannable (${qrContrastRatio.toFixed(1)}:1)`
                  : "QR Scan Warning — Adjust Contrast / Size"}
              </span>
              <span className="muted" style={{ fontSize: 12 }}>
                {exportWidth} × {exportHeight} px ({currentPreset.label})
              </span>
            </div>

            <div style={{ display: "flex", flexWrap: "wrap", gap: 6, alignItems: "center" }}>
              <div className={styles.presetChips} role="group" aria-label="Preview zoom level">
                {[
                  { id: "fit" as const, label: "Fit" },
                  { id: "75" as const, label: "75%" },
                  { id: "100" as const, label: "100%" },
                ].map((z) => (
                  <button
                    key={z.id}
                    type="button"
                    className={styles.presetChip}
                    style={
                      zoomMode === z.id
                        ? {
                            background: "var(--db-accent)",
                            color: "var(--db-accent-ink)",
                            borderColor: "var(--db-accent)",
                          }
                        : undefined
                    }
                    onClick={() => setZoomMode(z.id)}
                  >
                    {z.label}
                  </button>
                ))}
              </div>
              <button type="button" className={styles.secondaryBtn} onClick={openFullPreview}>
                <UiIcon name="eye" size={14} />
                <span>Full Preview</span>
              </button>
            </div>
          </div>

          <div
            className={styles.canvasStage}
            style={zoomMode !== "fit" ? { overflow: "auto", alignItems: "flex-start" } : undefined}
          >
            <canvas
              ref={previewCanvasRef}
              className={styles.previewCanvas}
              style={
                zoomMode === "fit"
                  ? undefined
                  : {
                      maxHeight: "none",
                      width: zoomMode === "100" ? `${previewWidth}px` : `${Math.round(previewWidth * 0.75)}px`,
                    }
              }
              aria-label={`Live poster preview for ${design.agencyName}`}
            />
          </div>

          {!qrVerification.valid && qrVerification.reason && (
            <p className={styles.errorMessage} role="alert">
              {qrVerification.reason}
            </p>
          )}
          {errorMessage && (
            <p className={styles.errorMessage} role="alert">
              {errorMessage}
            </p>
          )}
          {statusMessage && (
            <p className={styles.statusMessage} role="status">
              {statusMessage}
            </p>
          )}
        </section>
      </div>

      {previewModalSrc && (
        <div
          className={styles.modalBackdrop}
          role="dialog"
          aria-modal="true"
          aria-label="Poster preview"
          onClick={() => setPreviewModalSrc(null)}
        >
          <div className={styles.modalBody} onClick={(e) => e.stopPropagation()}>
            <div style={{ width: "100%", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <strong>Poster Preview — {exportWidth} × {exportHeight} px</strong>
              <button type="button" className={styles.secondaryBtn} onClick={() => setPreviewModalSrc(null)}>
                Close ×
              </button>
            </div>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={previewModalSrc} alt="Full poster preview" className={styles.modalImg} />
          </div>
        </div>
      )}
    </div>
  );
}
