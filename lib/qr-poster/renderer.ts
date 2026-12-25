import { formatIndianPrice, getPosterTemplate } from "./templates";
import type { PosterDesignState, PosterPropertyItem, PosterSizePreset } from "./types";
import { verifyPosterQrOnCanvas, type QrDecodeVerificationResult } from "./validate";

export interface RenderedPosterResult {
  qrRegion: { x: number; y: number; size: number };
  verification: QrDecodeVerificationResult;
}

const imageCache = new Map<string, Promise<HTMLImageElement | null>>();

function getPosterFontFamilies() {
  if (typeof window === "undefined") {
    return {
      sans: '"Albert Sans", "Inter", system-ui, sans-serif',
      serif: '"Playfair Display", Georgia, serif',
    };
  }
  const style = getComputedStyle(document.body);
  const albert = style.getPropertyValue("--font-albert-sans").trim();
  const playfair = style.getPropertyValue("--font-display").trim();
  return {
    sans: albert ? `${albert}, "Albert Sans", system-ui, sans-serif` : '"Albert Sans", "Inter", system-ui, sans-serif',
    serif: playfair ? `${playfair}, "Playfair Display", Georgia, serif` : '"Playfair Display", Georgia, serif',
  };
}

function loadCanvasSafeImage(url: string): Promise<HTMLImageElement | null> {
  if (!url) return Promise.resolve(null);
  const cached = imageCache.get(url);
  if (cached) return cached;

  const promise = new Promise<HTMLImageElement | null>((resolve) => {
    const img = new Image();
    const isSameOrigin = url.startsWith("/") || url.startsWith("data:");
    if (!isSameOrigin) {
      img.crossOrigin = "anonymous";
    }
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = url;
  });

  imageCache.set(url, promise);
  return promise;
}

function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  const radius = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function fitSingleLineText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  weight: string,
  targetSize: number,
  family: string,
  minScale = 0.78,
): { size: number; text: string } {
  const clean = text.trim();
  if (!clean) return { size: targetSize, text: "" };

  let size = targetSize;
  const minSize = Math.max(11, Math.round(targetSize * minScale));
  while (size > minSize) {
    ctx.font = `${weight} ${size}px ${family}`;
    if (ctx.measureText(clean).width <= maxWidth) {
      return { size, text: clean };
    }
    size -= 1;
  }

  ctx.font = `${weight} ${minSize}px ${family}`;
  let truncated = clean;
  while (truncated.length > 4 && ctx.measureText(`${truncated}…`).width > maxWidth) {
    truncated = truncated.slice(0, -1);
  }
  return {
    size: minSize,
    text: truncated === clean ? clean : `${truncated.trimEnd()}…`,
  };
}

function wrapTextLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines = 3,
): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  const lines: string[] = [];
  let current = words[0];

  for (let i = 1; i < words.length; i += 1) {
    const candidate = `${current} ${words[i]}`;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      lines.push(current);
      current = words[i];
      if (lines.length >= maxLines - 1) {
        const remaining = words.slice(i).join(" ");
        let tail = remaining;
        while (tail.length > 4 && ctx.measureText(`${tail}…`).width > maxWidth) {
          tail = tail.slice(0, -1);
        }
        lines.push(tail === remaining ? remaining : `${tail.trimEnd()}…`);
        return lines;
      }
    }
  }
  lines.push(current);
  return lines.slice(0, maxLines);
}

function drawCoverImage(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  dx: number,
  dy: number,
  dw: number,
  dh: number,
) {
  const iw = img.naturalWidth || img.width;
  const ih = img.naturalHeight || img.height;
  if (!iw || !ih || dw <= 0 || dh <= 0) return;
  const scale = Math.max(dw / iw, dh / ih);
  const sw = dw / scale;
  const sh = dh / scale;
  const sx = (iw - sw) / 2;
  const sy = (ih - sh) / 2;
  ctx.drawImage(img, sx, sy, sw, sh, dx, dy, dw, dh);
}

function drawCornerBrackets(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  len: number,
  radius: number,
  color: string,
  lineWidth: number,
) {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = lineWidth;
  ctx.lineCap = "round";

  ctx.beginPath();
  ctx.moveTo(x, y + len);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.lineTo(x + len, y);
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(x + w - len, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + len);
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(x + w, y + h - len);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + w - len, y + h);
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(x + len, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + h - len);
  ctx.stroke();

  ctx.restore();
}

function hexWithAlpha(hex: string, alpha: number): string {
  const clean = hex.trim().replace(/^#/, "");
  if (!/^[0-9a-fA-F]{6}$/.test(clean)) return `rgba(255,255,255,${alpha})`;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return `rgba(${r},${g},${b},${alpha})`;
}

async function svgElementToImage(
  svg: SVGSVGElement,
  size: number,
): Promise<HTMLImageElement | null> {
  const copy = svg.cloneNode(true) as SVGSVGElement;
  copy.setAttribute("xmlns", "http://www.w3.org/2000/svg");
  copy.setAttribute("width", String(size));
  copy.setAttribute("height", String(size));
  const markup = new XMLSerializer().serializeToString(copy);
  const src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(markup)}`;
  return loadCanvasSafeImage(src);
}

/** Layer 3 Helper: Clean Agency Logo Badge */
function drawAgencyLogoBadge(
  ctx: CanvasRenderingContext2D,
  logoImg: HTMLImageElement | null,
  agencyName: string,
  x: number,
  y: number,
  size: number,
  accentColor: string,
  fontSans: string,
) {
  ctx.save();
  drawRoundedRectPath(ctx, x, y, size, size, size * 0.24);
  ctx.fillStyle = "#FFFFFF";
  ctx.fill();
  ctx.strokeStyle = hexWithAlpha(accentColor, 0.35);
  ctx.lineWidth = Math.max(1.5, size * 0.028);
  ctx.stroke();

  if (logoImg) {
    const pad = Math.round(size * 0.14);
    ctx.save();
    drawRoundedRectPath(ctx, x + pad, y + pad, size - pad * 2, size - pad * 2, size * 0.18);
    ctx.clip();
    drawCoverImage(ctx, logoImg, x + pad, y + pad, size - pad * 2, size - pad * 2);
    ctx.restore();
  } else {
    const initials =
      agencyName
        .split(/\s+/)
        .filter(Boolean)
        .slice(0, 2)
        .map((w) => w[0]?.toUpperCase() ?? "")
        .join("") || "NB";
    ctx.fillStyle = "#11160C";
    ctx.font = `800 ${Math.round(size * 0.38)}px ${fontSans}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(initials, x + size / 2, y + size / 2);
  }
  ctx.restore();
}

/** Layer 7 Helper: Crisp, Non-Distorted Single Functional QR Frame */
function drawSingleQrModule(options: {
  ctx: CanvasRenderingContext2D;
  qrImg: HTMLImageElement | null;
  centerLogoImg: HTMLImageElement | null;
  boxX: number;
  boxY: number;
  boxSize: number;
  state: PosterDesignState;
  minDim: number;
  isLightBg: boolean;
  topCaption?: string;
  fontSans: string;
}): { x: number; y: number; size: number } {
  const {
    ctx,
    qrImg,
    centerLogoImg,
    boxX,
    boxY,
    boxSize,
    state,
    minDim,
    isLightBg,
    topCaption,
    fontSans,
  } = options;

  const isCleanSquare = state.qrFrameStyle === "clean-square";
  const isBracketsOnly = state.qrFrameStyle === "corner-brackets";
  const framePad = isCleanSquare ? Math.round(boxSize * 0.03) : Math.round(boxSize * 0.075);
  const qrSide = boxSize - framePad * 2;
  const qrX = boxX + framePad;
  const qrY = boxY + framePad;
  const quietPad = Math.max(18, Math.round(qrSide * 0.095));
  const frameRadius = isCleanSquare ? Math.round(boxSize * 0.04) : Math.round(boxSize * 0.1);

  // Subtle single card pedestal behind QR quiet zone
  ctx.save();
  ctx.shadowColor = isLightBg ? "rgba(18, 28, 20, 0.12)" : "rgba(0, 0, 0, 0.32)";
  ctx.shadowBlur = Math.round(minDim * 0.028);
  ctx.shadowOffsetY = Math.round(minDim * 0.008);
  drawRoundedRectPath(ctx, boxX, boxY, boxSize, boxSize, frameRadius);
  ctx.fillStyle = state.qrBgColor;
  ctx.fill();
  ctx.restore();

  ctx.save();
  drawRoundedRectPath(ctx, boxX, boxY, boxSize, boxSize, frameRadius);
  ctx.strokeStyle = hexWithAlpha(state.accentColor, isBracketsOnly ? 0.25 : 0.45);
  ctx.lineWidth = Math.max(1.5, minDim * 0.0022);
  ctx.stroke();
  ctx.restore();

  if (state.visibility.showCornerBrackets || isBracketsOnly) {
    const out = Math.round(minDim * 0.014);
    drawCornerBrackets(
      ctx,
      boxX - out,
      boxY - out,
      boxSize + out * 2,
      boxSize + out * 2,
      Math.round(boxSize * 0.18),
      frameRadius,
      state.accentColor,
      Math.max(2.5, minDim * 0.0042),
    );
  }

  if (topCaption) {
    ctx.save();
    ctx.fillStyle = state.textColor;
    ctx.font = `700 ${Math.round(minDim * 0.018)}px ${fontSans}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "bottom";
    ctx.fillText(topCaption.toUpperCase(), boxX + boxSize / 2, boxY - Math.round(minDim * 0.02));
    ctx.restore();
  }

  const innerDraw = qrSide - quietPad * 2;
  if (qrImg && innerDraw > 0) {
    ctx.drawImage(qrImg, qrX + quietPad, qrY + quietPad, innerDraw, innerDraw);
  }

  if (state.visibility.showCenterLogo && centerLogoImg) {
    const badge = Math.round(innerDraw * 0.2);
    const bx = qrX + qrSide / 2 - badge / 2;
    const by = qrY + qrSide / 2 - badge / 2;
    const halo = Math.round(badge * 0.18);

    ctx.save();
    drawRoundedRectPath(ctx, bx - halo, by - halo, badge + halo * 2, badge + halo * 2, badge * 0.34);
    ctx.fillStyle = state.qrBgColor;
    ctx.fill();
    drawRoundedRectPath(ctx, bx, by, badge, badge, badge * 0.26);
    ctx.clip();
    drawCoverImage(ctx, centerLogoImg, bx, by, badge, badge);
    ctx.restore();
  }

  return { x: qrX, y: qrY, size: qrSide };
}

/** Layer 8 & Layer 9: Clearly Readable Contact Details + Clean Website/Footer */
function drawContactAndFooterLayers(options: {
  ctx: CanvasRenderingContext2D;
  state: PosterDesignState;
  destinationUrl: string;
  width: number;
  height: number;
  marginX: number;
  topY: number;
  minDim: number;
  isLightBg: boolean;
  fontSans: string;
}) {
  const { ctx, state, destinationUrl, width, height, marginX, topY, minDim, isLightBg, fontSans } = options;
  const maxW = width - marginX * 2;
  const zoneH = height - topY - Math.round(minDim * 0.032);
  if (zoneH < minDim * 0.08) return;

  // Clean subtle frosted footer card without heavy border clutter
  ctx.save();
  drawRoundedRectPath(ctx, marginX, topY, maxW, zoneH, Math.round(minDim * 0.02));
  ctx.fillStyle = isLightBg
    ? "rgba(255, 255, 255, 0.88)"
    : hexWithAlpha("#0A100D", 0.72);
  ctx.fill();
  ctx.strokeStyle = hexWithAlpha(state.accentColor, 0.26);
  ctx.lineWidth = Math.max(1, minDim * 0.0015);
  ctx.stroke();

  const innerW = maxW - Math.round(minDim * 0.06);
  const centerX = width / 2;

  // Layer 8: Clearly readable Phone & WhatsApp
  const contacts: string[] = [];
  if (state.visibility.showPhone && state.phone.trim()) contacts.push(`Call: ${state.phone.trim()}`);
  if (state.visibility.showWhatsApp && state.whatsapp.trim()) {
    const cleanPhone = state.phone.trim();
    const cleanWa = state.whatsapp.trim();
    contacts.push(cleanWa !== cleanPhone || !state.visibility.showPhone ? `WhatsApp: ${cleanWa}` : `WhatsApp: ${cleanWa}`);
  }

  // Layer 9: Clean Website, Address / Agency Meta
  const footerMeta: string[] = [];
  if (state.visibility.showWebsite && state.website.trim()) {
    footerMeta.push(state.website.replace(/^https?:\/\//i, "").replace(/\/$/, ""));
  } else if (state.visibility.showDestinationUrl && destinationUrl) {
    footerMeta.push(destinationUrl.replace(/^https?:\/\//i, "").slice(0, 48));
  }
  if (state.visibility.showSocialHandle && state.socialHandle.trim()) {
    footerMeta.push(state.socialHandle.trim());
  }
  if (state.visibility.showAddress && state.address.trim()) {
    footerMeta.push(state.address.trim());
  }

  ctx.textAlign = "center";
  ctx.textBaseline = "middle";

  const hasContacts = contacts.length > 0;
  const hasMeta = footerMeta.length > 0;

  if (hasContacts) {
    const contactY = hasMeta ? topY + zoneH * 0.3 : topY + zoneH * 0.45;
    const fittedContact = fitSingleLineText(
      ctx,
      contacts.join("   •   "),
      innerW,
      "700",
      Math.round(minDim * 0.025),
      fontSans,
    );
    ctx.font = `700 ${fittedContact.size}px ${fontSans}`;
    ctx.fillStyle = state.textColor;
    ctx.fillText(fittedContact.text, centerX, contactY);
  }

  if (hasMeta) {
    const metaY = hasContacts ? topY + zoneH * 0.62 : topY + zoneH * 0.46;
    const fittedMeta = fitSingleLineText(
      ctx,
      footerMeta.join("  ·  "),
      innerW,
      "500",
      Math.round(minDim * 0.0195),
      fontSans,
    );
    ctx.font = `500 ${fittedMeta.size}px ${fontSans}`;
    ctx.fillStyle = hexWithAlpha(state.textColor, 0.84);
    ctx.fillText(fittedMeta.text, centerX, metaY);
  }

  if (state.visibility.showFooter && state.footerText.trim()) {
    const fittedNote = fitSingleLineText(
      ctx,
      state.footerText,
      innerW,
      "600",
      Math.round(minDim * 0.016),
      fontSans,
    );
    ctx.font = `600 ${fittedNote.size}px ${fontSans}`;
    ctx.fillStyle = state.accentColor;
    ctx.fillText(fittedNote.text, centerX, topY + zoneH * 0.86);
  }

  ctx.restore();
}

export async function renderPosterToCanvas(options: {
  canvas: HTMLCanvasElement;
  state: PosterDesignState;
  destinationUrl: string;
  qrSvgElement: SVGSVGElement | null;
  selectedProperty?: PosterPropertyItem;
  width: number;
  height: number;
}): Promise<RenderedPosterResult> {
  const { canvas, state, destinationUrl, qrSvgElement, selectedProperty, width, height } = options;
  if (typeof document !== "undefined" && "fonts" in document) {
    try {
      await document.fonts.ready;
    } catch {
      // Ignore if font loading status unavailable
    }
  }

  const fonts = getPosterFontFamilies();
  canvas.width = width;
  canvas.height = height;

  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Unable to access canvas context.");

  const tpl = getPosterTemplate(state.templateId);
  const minDim = Math.min(width, height);
  const marginX = Math.round(minDim * 0.068);
  const marginY = Math.round(height * 0.048);
  const contentW = width - marginX * 2;
  const isLightThemeBg =
    tpl.id === "modern-minimal" ||
    tpl.id === "elegant-cream" ||
    tpl.id === "minimal-qr" ||
    tpl.id === "open-house";

  const activePhotoUrl =
    state.destinationType === "property-page" && (state.propertyImageUrl || selectedProperty?.imageUrl)
      ? state.propertyImageUrl || selectedProperty?.imageUrl || "/images/architecture.jpg"
      : "/images/architecture.jpg";

  const [bgImg, logoImg, centerLogoImg, propertyImg, qrImg] = await Promise.all([
    state.backgroundImageUrl ? loadCanvasSafeImage(state.backgroundImageUrl) : Promise.resolve(null),
    state.visibility.showLogo && state.logoUrl ? loadCanvasSafeImage(state.logoUrl) : Promise.resolve(null),
    state.visibility.showCenterLogo && state.centerLogoUrl
      ? loadCanvasSafeImage(state.centerLogoUrl)
      : Promise.resolve(null),
    loadCanvasSafeImage(activePhotoUrl),
    qrSvgElement ? svgElementToImage(qrSvgElement, Math.round(minDim * 0.65)) : Promise.resolve(null),
  ]);

  // =========================================================================
  // LAYER 1: BACKGROUND ARTWORK (Crisp AI / Photo / Base Palette — Never Obscured)
  // =========================================================================
  const baseGrad = ctx.createLinearGradient(0, 0, width * 0.85, height);
  baseGrad.addColorStop(0, state.backgroundColor);
  baseGrad.addColorStop(1, state.secondaryColor);
  ctx.fillStyle = baseGrad;
  ctx.fillRect(0, 0, width, height);

  if (bgImg) {
    ctx.save();
    ctx.globalAlpha = Math.max(0.55, state.backgroundOpacity);
    drawCoverImage(ctx, bgImg, 0, 0, width, height);
    ctx.restore();
  }

  // LAYER 2: Targeted Readability Scrims (Keeps center photography vivid & clear)
  if (bgImg && (tpl.composition === "luxury-photo" || tpl.composition === "creative-center")) {
    const scrim = ctx.createLinearGradient(0, 0, 0, height);
    scrim.addColorStop(0, hexWithAlpha(state.backgroundColor, 0.72));
    scrim.addColorStop(0.28, hexWithAlpha(state.backgroundColor, 0.28));
    scrim.addColorStop(0.62, hexWithAlpha(state.backgroundColor, 0.22));
    scrim.addColorStop(1, hexWithAlpha(state.backgroundColor, 0.82));
    ctx.fillStyle = scrim;
    ctx.fillRect(0, 0, width, height);
  }

  const footerTopY = Math.round(height - marginY - Math.round(height * 0.145));
  const isPropertyMode =
    state.destinationType === "property-page" && Boolean(selectedProperty) && state.visibility.showPropertyCard;

  const propSpecs: string[] = [];
  if (selectedProperty) {
    if (selectedProperty.beds) propSpecs.push(`${selectedProperty.beds} BHK`);
    if (selectedProperty.baths) propSpecs.push(`${selectedProperty.baths} Bath`);
    if (selectedProperty.area) propSpecs.push(`${selectedProperty.area.toLocaleString("en-IN")} sq ft`);
    if (selectedProperty.carParking) propSpecs.push(`${selectedProperty.carParking} Parking`);
  }
  const propPrice = selectedProperty ? formatIndianPrice(selectedProperty.price) : "";
  const propLocation = selectedProperty
    ? [selectedProperty.locality, selectedProperty.city].filter(Boolean).join(", ")
    : "";

  let qrRegion = { x: 0, y: 0, size: 0 };

  // =========================================================================
  // TEMPLATE A — LUXURY PROPERTY (Crisp Photo / AI Backdrop + Editorial Serif + QR)
  // =========================================================================
  if (tpl.composition === "luxury-photo") {
    if (propertyImg && !bgImg) {
      drawCoverImage(ctx, propertyImg, 0, 0, width, height);
      const veil = ctx.createLinearGradient(0, 0, 0, height);
      veil.addColorStop(0, hexWithAlpha(state.backgroundColor, 0.78));
      veil.addColorStop(0.32, hexWithAlpha(state.backgroundColor, 0.34));
      veil.addColorStop(0.64, hexWithAlpha(state.backgroundColor, 0.48));
      veil.addColorStop(1, hexWithAlpha(state.backgroundColor, 0.9));
      ctx.fillStyle = veil;
      ctx.fillRect(0, 0, width, height);
    }

    // Layer 3: Clean Single Hairline Border + Agency Header
    const framePad = Math.round(minDim * 0.035);
    ctx.strokeStyle = hexWithAlpha(state.accentColor, 0.36);
    ctx.lineWidth = Math.max(1.5, minDim * 0.002);
    ctx.strokeRect(framePad, framePad, width - framePad * 2, height - framePad * 2);

    let y = marginY + Math.round(minDim * 0.015);
    const logoSize = Math.round(minDim * 0.066);
    if (state.visibility.showLogo || state.visibility.showAgencyName) {
      const textX = state.visibility.showLogo ? marginX + logoSize + minDim * 0.022 : marginX;
      if (state.visibility.showLogo) {
        drawAgencyLogoBadge(ctx, logoImg, state.agencyName, marginX, y, logoSize, state.accentColor, fonts.sans);
      }
      if (state.visibility.showAgencyName) {
        ctx.textAlign = "left";
        ctx.textBaseline = "middle";
        const fAgency = fitSingleLineText(ctx, state.agencyName.toUpperCase(), contentW - logoSize - minDim * 0.04, "700", Math.round(minDim * 0.023), fonts.sans);
        ctx.font = `700 ${fAgency.size}px ${fonts.sans}`;
        ctx.fillStyle = state.accentColor;
        ctx.fillText(fAgency.text, textX, y + logoSize * 0.38);

        if (state.visibility.showTagline && state.tagline) {
          const fTag = fitSingleLineText(ctx, state.tagline, contentW - logoSize - minDim * 0.04, "500", Math.round(minDim * 0.017), fonts.sans);
          ctx.font = `500 ${fTag.size}px ${fonts.sans}`;
          ctx.fillStyle = hexWithAlpha(state.textColor, 0.86);
          ctx.fillText(fTag.text, textX, y + logoSize * 0.72);
        }
      }
      y += logoSize + Math.round(height * 0.04);
    }

    // Layer 4 & 5: Strong Serif Title + Location Subtitle
    ctx.textAlign = "left";
    ctx.textBaseline = "top";
    const hSize = Math.round(minDim * 0.068);
    ctx.font = `700 ${hSize}px ${fonts.serif}`;
    ctx.fillStyle = state.textColor;
    const hLines = wrapTextLines(ctx, state.heading || tpl.defaultHeading, contentW * 0.94, 2);
    for (const line of hLines) {
      ctx.fillText(line, marginX, y);
      y += hSize * 1.1;
    }

    const locText = isPropertyMode && propLocation ? propLocation : state.subheadline;
    if (locText.trim()) {
      y += Math.round(minDim * 0.012);
      const subFit = fitSingleLineText(ctx, locText, contentW * 0.92, "italic 500", Math.round(minDim * 0.033), fonts.serif);
      ctx.font = `italic 500 ${subFit.size}px ${fonts.serif}`;
      ctx.fillStyle = state.accentColor;
      ctx.fillText(subFit.text, marginX, y);
      y += subFit.size * 1.4;
    }

    // Layer 6: Price & Compact Specifications Bar
    if (isPropertyMode && (propPrice || propSpecs.length > 0)) {
      y += Math.round(minDim * 0.012);
      const infoRow = [propPrice, ...propSpecs.slice(0, 3)].filter(Boolean).join("   ·   ");
      const fitted = fitSingleLineText(ctx, infoRow, contentW * 0.9, "700", Math.round(minDim * 0.024), fonts.sans);
      const pW = Math.min(contentW * 0.94, ctx.measureText(fitted.text).width + minDim * 0.056);
      const pH = Math.round(minDim * 0.054);
      drawRoundedRectPath(ctx, marginX, y, pW, pH, pH / 2);
      ctx.fillStyle = hexWithAlpha(state.backgroundColor, 0.78);
      ctx.fill();
      ctx.strokeStyle = state.accentColor;
      ctx.lineWidth = Math.max(1.5, minDim * 0.002);
      ctx.stroke();

      ctx.fillStyle = state.textColor;
      ctx.font = `700 ${fitted.size}px ${fonts.sans}`;
      ctx.textBaseline = "middle";
      ctx.fillText(fitted.text, marginX + minDim * 0.028, y + pH / 2);
    }

    // Layer 7: Lower Balanced Split (Left Primary CTA + Right Large Scannable QR)
    const bandTop = Math.max(y + minDim * 0.05, Math.round(height * 0.5));
    const bandH = footerTopY - bandTop - Math.round(minDim * 0.026);
    const desiredQr = Math.round(minDim * state.qrScale);
    const qrBoxSize = Math.min(desiredQr, Math.round(bandH * 0.94), Math.round(contentW * 0.48));
    const qrBoxX = width - marginX - qrBoxSize;
    const qrBoxY = bandTop + Math.round((bandH - qrBoxSize) / 2);
    const leftColW = qrBoxX - marginX - Math.round(minDim * 0.04);

    let ly = qrBoxY + Math.round(qrBoxSize * 0.22);
    const ctaFit = fitSingleLineText(ctx, state.ctaLabel || "Scan for Details", leftColW * 0.84, "700", Math.round(minDim * 0.024), fonts.sans);
    const ctaW = Math.min(leftColW, ctx.measureText(ctaFit.text).width + minDim * 0.056);
    const ctaH = Math.round(minDim * 0.056);
    drawRoundedRectPath(ctx, marginX, ly, ctaW, ctaH, ctaH / 2);
    ctx.fillStyle = state.accentColor;
    ctx.fill();
    ctx.fillStyle = "#0B1F16";
    ctx.font = `700 ${ctaFit.size}px ${fonts.sans}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(ctaFit.text, marginX + ctaW / 2, ly + ctaH / 2);
    ly += ctaH + Math.round(minDim * 0.026);

    if (state.visibility.showDescription && state.description.trim()) {
      ctx.textAlign = "left";
      ctx.textBaseline = "top";
      ctx.font = `400 ${Math.round(minDim * 0.019)}px ${fonts.sans}`;
      ctx.fillStyle = hexWithAlpha(state.textColor, 0.88);
      for (const dl of wrapTextLines(ctx, state.description, leftColW, 2)) {
        if (ly + minDim * 0.028 < footerTopY - minDim * 0.02) {
          ctx.fillText(dl, marginX, ly);
          ly += Math.round(minDim * 0.026);
        }
      }
    }

    qrRegion = drawSingleQrModule({
      ctx,
      qrImg,
      centerLogoImg,
      boxX: qrBoxX,
      boxY: qrBoxY,
      boxSize: qrBoxSize,
      state,
      minDim,
      isLightBg: false,
      fontSans: fonts.sans,
    });
  }

  // =========================================================================
  // TEMPLATE B — MODERN REAL ESTATE (Light Gallery Canvas + Clear Hero Photo
  // + Architectural Spec Strip + Agency Identity Left & QR Frame Right)
  // =========================================================================
  else if (tpl.composition === "modern-split") {
    let y = marginY;
    const photoH = Math.round(height * 0.34);
    drawRoundedRectPath(ctx, marginX, y, contentW, photoH, Math.round(minDim * 0.024));
    ctx.save();
    ctx.clip();
    if (propertyImg) {
      drawCoverImage(ctx, propertyImg, marginX, y, contentW, photoH);
    } else if (bgImg) {
      drawCoverImage(ctx, bgImg, marginX, y, contentW, photoH);
    } else {
      ctx.fillStyle = state.secondaryColor;
      ctx.fillRect(marginX, y, contentW, photoH);
    }
    const photoScrim = ctx.createLinearGradient(0, y + photoH * 0.55, 0, y + photoH);
    photoScrim.addColorStop(0, "rgba(0,0,0,0)");
    photoScrim.addColorStop(1, "rgba(10,18,14,0.62)");
    ctx.fillStyle = photoScrim;
    ctx.fillRect(marginX, y, contentW, photoH);
    ctx.restore();

    if (isPropertyMode && (propPrice || selectedProperty?.type)) {
      const badge = [selectedProperty?.type?.toUpperCase(), propPrice].filter(Boolean).join(" · ");
      const fB = fitSingleLineText(ctx, badge, contentW * 0.72, "700", Math.round(minDim * 0.02), fonts.sans);
      const bW = Math.min(contentW * 0.85, ctx.measureText(fB.text).width + minDim * 0.048);
      const bH = Math.round(minDim * 0.046);
      drawRoundedRectPath(ctx, marginX + minDim * 0.022, y + photoH - bH - minDim * 0.022, bW, bH, bH / 2);
      ctx.fillStyle = "#FFFFFF";
      ctx.fill();
      ctx.fillStyle = state.accentColor;
      ctx.font = `700 ${fB.size}px ${fonts.sans}`;
      ctx.textAlign = "left";
      ctx.textBaseline = "middle";
      ctx.fillText(fB.text, marginX + minDim * 0.044, y + photoH - bH / 2 - minDim * 0.022);
    }

    y += photoH + Math.round(height * 0.024);

    // Layer 4 & 5: Headline + Location
    ctx.textAlign = "left";
    ctx.textBaseline = "top";
    const hSize = Math.round(minDim * 0.054);
    ctx.font = `800 ${hSize}px ${fonts.sans}`;
    ctx.fillStyle = state.textColor;
    for (const line of wrapTextLines(ctx, state.heading || tpl.defaultHeading, contentW, 2)) {
      ctx.fillText(line, marginX, y);
      y += hSize * 1.1;
    }

    const locText = isPropertyMode && propLocation ? propLocation : state.subheadline;
    if (locText.trim()) {
      y += Math.round(minDim * 0.006);
      const subF = fitSingleLineText(ctx, locText, contentW, "600", Math.round(minDim * 0.024), fonts.sans);
      ctx.font = `600 ${subF.size}px ${fonts.sans}`;
      ctx.fillStyle = state.accentColor;
      ctx.fillText(subF.text, marginX, y);
      y += subF.size * 1.38;
    }

    // Layer 6: Clean Compact Spec Strip
    const specsRow = isPropertyMode && propSpecs.length > 0
      ? propSpecs.slice(0, 4)
      : ["Verified Properties", "Direct Advisory", "Transparent Deals"];
    const specH = Math.round(minDim * 0.06);
    const gap = Math.round(minDim * 0.015);
    const colW = (contentW - gap * (specsRow.length - 1)) / specsRow.length;
    y += Math.round(minDim * 0.012);

    specsRow.forEach((label, idx) => {
      const sx = marginX + idx * (colW + gap);
      drawRoundedRectPath(ctx, sx, y, colW, specH, Math.round(minDim * 0.014));
      ctx.fillStyle = "rgba(255,255,255,0.9)";
      ctx.fill();
      ctx.strokeStyle = hexWithAlpha(state.accentColor, 0.24);
      ctx.stroke();

      const fCell = fitSingleLineText(ctx, label, colW - minDim * 0.02, "700", Math.round(minDim * 0.019), fonts.sans);
      ctx.font = `700 ${fCell.size}px ${fonts.sans}`;
      ctx.fillStyle = state.textColor;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(fCell.text, sx + colW / 2, y + specH / 2);
    });
    y += specH + Math.round(minDim * 0.024);

    // Lower Split: Agency Brand Card Left + Framed QR Right
    const availH = footerTopY - y - Math.round(minDim * 0.022);
    const desiredQr = Math.round(minDim * state.qrScale);
    const qrBoxSize = Math.min(desiredQr, Math.round(availH * 0.94), Math.round(contentW * 0.44));
    const qrBoxX = width - marginX - qrBoxSize;
    const qrBoxY = y + Math.round((availH - qrBoxSize) / 2);

    const leftW = qrBoxX - marginX - Math.round(minDim * 0.032);
    drawRoundedRectPath(ctx, marginX, qrBoxY, leftW, qrBoxSize, Math.round(minDim * 0.022));
    ctx.fillStyle = "rgba(255,255,255,0.92)";
    ctx.fill();
    ctx.strokeStyle = hexWithAlpha(state.accentColor, 0.24);
    ctx.stroke();

    const innerPad = Math.round(minDim * 0.026);
    let ly = qrBoxY + innerPad;
    const lSize = Math.round(minDim * 0.056);
    if (state.visibility.showLogo) {
      drawAgencyLogoBadge(ctx, logoImg, state.agencyName, marginX + innerPad, ly, lSize, state.accentColor, fonts.sans);
      ly += lSize + Math.round(minDim * 0.016);
    }
    if (state.visibility.showAgencyName) {
      const fName = fitSingleLineText(ctx, state.agencyName, leftW - innerPad * 2, "700", Math.round(minDim * 0.025), fonts.sans);
      ctx.textAlign = "left";
      ctx.textBaseline = "top";
      ctx.font = `700 ${fName.size}px ${fonts.sans}`;
      ctx.fillStyle = state.textColor;
      ctx.fillText(fName.text, marginX + innerPad, ly);
      ly += fName.size * 1.25;
    }
    if (state.visibility.showTagline && state.tagline) {
      const fTag = fitSingleLineText(ctx, state.tagline, leftW - innerPad * 2, "500", Math.round(minDim * 0.0175), fonts.sans);
      ctx.font = `500 ${fTag.size}px ${fonts.sans}`;
      ctx.fillStyle = hexWithAlpha(state.textColor, 0.72);
      ctx.fillText(fTag.text, marginX + innerPad, ly);
    }

    const ctaH = Math.round(minDim * 0.048);
    const ctaY = qrBoxY + qrBoxSize - innerPad - ctaH;
    const fCta = fitSingleLineText(ctx, state.ctaLabel || "Scan to Explore", leftW - innerPad * 2.4, "700", Math.round(minDim * 0.019), fonts.sans);
    drawRoundedRectPath(ctx, marginX + innerPad, ctaY, leftW - innerPad * 2, ctaH, ctaH / 2);
    ctx.fillStyle = state.accentColor;
    ctx.fill();
    ctx.fillStyle = "#FFFFFF";
    ctx.font = `700 ${fCta.size}px ${fonts.sans}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(fCta.text, marginX + leftW / 2, ctaY + ctaH / 2);

    qrRegion = drawSingleQrModule({
      ctx,
      qrImg,
      centerLogoImg,
      boxX: qrBoxX,
      boxY: qrBoxY,
      boxSize: qrBoxSize,
      state,
      minDim,
      isLightBg: true,
      fontSans: fonts.sans,
    });
  }

  // =========================================================================
  // TEMPLATE C — CREATIVE QR POSTER (Top Agency Brand + Crisp Headline +
  // Prominent Central Framed QR Code + Balanced Spec Pill & Primary CTA)
  // =========================================================================
  else if (tpl.composition === "creative-center") {
    let y = marginY;
    const lSize = Math.round(minDim * 0.062);

    // Clean Top Agency Identity Bar (no noisy multi-dot chips)
    if (state.visibility.showLogo || state.visibility.showAgencyName) {
      drawRoundedRectPath(ctx, marginX, y, contentW, lSize + minDim * 0.02, (lSize + minDim * 0.02) / 2);
      ctx.fillStyle = isLightThemeBg ? "rgba(255,255,255,0.9)" : hexWithAlpha("#0D110C", 0.72);
      ctx.fill();
      ctx.strokeStyle = hexWithAlpha(state.accentColor, 0.35);
      ctx.stroke();

      const padInner = Math.round(minDim * 0.01);
      if (state.visibility.showLogo) {
        drawAgencyLogoBadge(ctx, logoImg, state.agencyName, marginX + padInner, y + padInner, lSize, state.accentColor, fonts.sans);
      }
      const nx = marginX + (state.visibility.showLogo ? lSize + padInner * 2.4 : padInner * 3);
      if (state.visibility.showAgencyName) {
        const fA = fitSingleLineText(ctx, state.agencyName, contentW - lSize - minDim * 0.06, "700", Math.round(minDim * 0.025), fonts.sans);
        ctx.textAlign = "left";
        ctx.textBaseline = "middle";
        ctx.font = `700 ${fA.size}px ${fonts.sans}`;
        ctx.fillStyle = state.textColor;
        ctx.fillText(fA.text, nx, y + (lSize + minDim * 0.02) * (state.visibility.showTagline && state.tagline ? 0.38 : 0.5));
      }
      if (state.visibility.showTagline && state.tagline) {
        const fT = fitSingleLineText(ctx, state.tagline, contentW - lSize - minDim * 0.06, "500", Math.round(minDim * 0.017), fonts.sans);
        ctx.font = `500 ${fT.size}px ${fonts.sans}`;
        ctx.fillStyle = hexWithAlpha(state.textColor, 0.78);
        ctx.fillText(fT.text, nx, y + (lSize + minDim * 0.02) * 0.72);
      }
      y += lSize + minDim * 0.02 + Math.round(height * 0.032);
    }

    // Center Headline + Location Subtitle
    ctx.textAlign = "center";
    ctx.textBaseline = "top";
    const hSize = Math.round(minDim * 0.058);
    ctx.font = `800 ${hSize}px ${fonts.sans}`;
    ctx.fillStyle = state.textColor;
    for (const line of wrapTextLines(ctx, state.heading || tpl.defaultHeading, contentW * 0.92, 2)) {
      ctx.fillText(line, width / 2, y);
      y += hSize * 1.08;
    }

    const locText = isPropertyMode && propLocation ? propLocation : state.subheadline;
    if (locText.trim()) {
      y += Math.round(minDim * 0.008);
      const subFit = fitSingleLineText(ctx, locText, contentW * 0.9, "italic 500", Math.round(minDim * 0.029), fonts.serif);
      ctx.font = `italic 500 ${subFit.size}px ${fonts.serif}`;
      ctx.fillStyle = state.accentColor;
      ctx.fillText(subFit.text, width / 2, y);
      y += subFit.size * 1.3;
    }

    if (isPropertyMode && selectedProperty) {
      y += Math.round(minDim * 0.01);
      const propSummary = [propPrice, ...propSpecs.slice(0, 3)].filter(Boolean).join("  ·  ");
      const fP = fitSingleLineText(ctx, propSummary, contentW * 0.86, "700", Math.round(minDim * 0.021), fonts.sans);
      const pw = Math.min(contentW * 0.9, ctx.measureText(fP.text).width + minDim * 0.052);
      const ph = Math.round(minDim * 0.046);
      drawRoundedRectPath(ctx, (width - pw) / 2, y, pw, ph, ph / 2);
      ctx.fillStyle = hexWithAlpha(state.accentColor, 0.18);
      ctx.fill();
      ctx.strokeStyle = state.accentColor;
      ctx.stroke();

      ctx.fillStyle = state.textColor;
      ctx.font = `700 ${fP.size}px ${fonts.sans}`;
      ctx.textBaseline = "middle";
      ctx.fillText(fP.text, width / 2, y + ph / 2);
      y += ph + Math.round(minDim * 0.02);
    }

    const ctaReserve = Math.round(minDim * 0.095);
    const availH = Math.max(minDim * 0.34, footerTopY - y - ctaReserve);
    const desiredQr = Math.round(minDim * Math.max(0.42, state.qrScale));
    const qrBoxSize = Math.min(desiredQr, Math.round(availH * 0.9), Math.round(contentW * 0.7));
    const qrBoxX = Math.round((width - qrBoxSize) / 2);
    const qrBoxY = Math.round(y + (availH - qrBoxSize) / 2);

    qrRegion = drawSingleQrModule({
      ctx,
      qrImg,
      centerLogoImg,
      boxX: qrBoxX,
      boxY: qrBoxY,
      boxSize: qrBoxSize,
      state,
      minDim,
      isLightBg: isLightThemeBg,
      fontSans: fonts.sans,
    });

    const ctaY = qrBoxY + qrBoxSize + Math.round(minDim * 0.026);
    if (ctaY + minDim * 0.046 < footerTopY) {
      const fCta = fitSingleLineText(ctx, state.ctaLabel || "Scan With Camera", contentW * 0.78, "700", Math.round(minDim * 0.022), fonts.sans);
      const pillW = Math.min(contentW * 0.84, ctx.measureText(fCta.text).width + minDim * 0.06);
      const pillH = Math.round(minDim * 0.048);
      drawRoundedRectPath(ctx, (width - pillW) / 2, ctaY, pillW, pillH, pillH / 2);
      ctx.fillStyle = state.accentColor;
      ctx.fill();
      ctx.fillStyle = isLightThemeBg ? "#FFFFFF" : "#0D110C";
      ctx.font = `700 ${fCta.size}px ${fonts.sans}`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(fCta.text, width / 2, ctaY + pillH / 2);
    }
  }

  // =========================================================================
  // TEMPLATE D — PROPERTY ADVERTISEMENT (Clear Visual Photo Top + Specs Row +
  // Prominent Price/CTA Left & Scannable QR Right)
  // =========================================================================
  else if (tpl.composition === "property-ad") {
    const visualH = Math.round(height * 0.43);

    ctx.save();
    if (propertyImg) {
      drawCoverImage(ctx, propertyImg, 0, 0, width, visualH);
    } else if (bgImg) {
      drawCoverImage(ctx, bgImg, 0, 0, width, visualH);
    } else {
      ctx.fillStyle = state.secondaryColor;
      ctx.fillRect(0, 0, width, visualH);
    }
    const grad = ctx.createLinearGradient(0, 0, 0, visualH);
    grad.addColorStop(0, "rgba(10,14,22,0.5)");
    grad.addColorStop(0.45, "rgba(10,14,22,0.12)");
    grad.addColorStop(1, hexWithAlpha(state.backgroundColor, 0.94));
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, visualH);
    ctx.restore();

    const lSize = Math.round(minDim * 0.056);
    if (state.visibility.showLogo || state.visibility.showAgencyName) {
      if (state.visibility.showLogo) {
        drawAgencyLogoBadge(ctx, logoImg, state.agencyName, marginX, marginY, lSize, state.accentColor, fonts.sans);
      }
      if (state.visibility.showAgencyName) {
        ctx.textAlign = "left";
        ctx.textBaseline = "middle";
        const fA = fitSingleLineText(ctx, state.agencyName, contentW * 0.5, "700", Math.round(minDim * 0.022), fonts.sans);
        ctx.font = `700 ${fA.size}px ${fonts.sans}`;
        ctx.fillStyle = "#FFFFFF";
        ctx.fillText(fA.text, marginX + (state.visibility.showLogo ? lSize + minDim * 0.018 : 0), marginY + lSize / 2);
      }
    }

    const intentBadge = isPropertyMode
      ? `${(selectedProperty?.intent || "FEATURED").toUpperCase()} · ${propPrice || "ENQUIRE"}`
      : "FEATURED LISTINGS";
    const fBadge = fitSingleLineText(ctx, intentBadge, contentW * 0.42, "800", Math.round(minDim * 0.018), fonts.sans);
    const bpW = Math.min(contentW * 0.46, ctx.measureText(fBadge.text).width + minDim * 0.044);
    const bpH = Math.round(minDim * 0.044);
    drawRoundedRectPath(ctx, width - marginX - bpW, marginY + (lSize - bpH) / 2, bpW, bpH, bpH / 2);
    ctx.fillStyle = state.accentColor;
    ctx.fill();
    ctx.fillStyle = "#101828";
    ctx.font = `800 ${fBadge.size}px ${fonts.sans}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(fBadge.text, width - marginX - bpW / 2, marginY + lSize / 2);

    let y = visualH - Math.round(minDim * 0.135);
    ctx.textAlign = "left";
    ctx.textBaseline = "top";
    const hLines = wrapTextLines(ctx, state.heading || tpl.defaultHeading, contentW, 2);
    const hSize = Math.round(minDim * 0.052);
    ctx.font = `800 ${hSize}px ${fonts.sans}`;
    ctx.fillStyle = isLightThemeBg ? "#FFFFFF" : state.textColor;
    for (const line of hLines) {
      ctx.fillText(line, marginX, y);
      y += hSize * 1.1;
    }

    const locLine = isPropertyMode && propLocation ? propLocation : state.subheadline;
    if (locLine.trim()) {
      const fSub = fitSingleLineText(ctx, locLine, contentW, "600", Math.round(minDim * 0.023), fonts.sans);
      ctx.font = `600 ${fSub.size}px ${fonts.sans}`;
      ctx.fillStyle = state.accentColor;
      ctx.fillText(fSub.text, marginX, y + 4);
    }

    let sheetY = visualH + Math.round(height * 0.024);
    const chipItems = isPropertyMode
      ? [...propSpecs, ...(selectedProperty?.amenities || []).slice(0, 2)].slice(0, 4)
      : ["Verified Properties", "Direct Agency Support", "Quick Visit Booking"];

    if (chipItems.length > 0) {
      let cx = marginX;
      const chipH = Math.round(minDim * 0.044);
      ctx.font = `600 ${Math.round(minDim * 0.0185)}px ${fonts.sans}`;
      for (const chip of chipItems) {
        const w = Math.min(contentW * 0.45, ctx.measureText(chip).width + minDim * 0.036);
        if (cx + w > width - marginX) break;
        drawRoundedRectPath(ctx, cx, sheetY, w, chipH, chipH / 2);
        ctx.fillStyle = isLightThemeBg ? state.secondaryColor : hexWithAlpha(state.textColor, 0.08);
        ctx.fill();
        ctx.strokeStyle = hexWithAlpha(state.accentColor, 0.32);
        ctx.stroke();

        ctx.fillStyle = state.textColor;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(chip, cx + w / 2, sheetY + chipH / 2, w - 12);
        cx += w + Math.round(minDim * 0.014);
      }
      sheetY += chipH + Math.round(height * 0.024);
    }

    const availH = footerTopY - sheetY - Math.round(minDim * 0.024);
    const desiredQr = Math.round(minDim * state.qrScale);
    const qrBoxSize = Math.min(desiredQr, Math.round(availH * 0.94), Math.round(contentW * 0.46));
    const qrBoxX = width - marginX - qrBoxSize;
    const qrBoxY = sheetY + Math.round((availH - qrBoxSize) / 2);
    const leftColW = qrBoxX - marginX - Math.round(minDim * 0.034);

    let ly = qrBoxY + Math.round(qrBoxSize * 0.14);
    ctx.textAlign = "left";
    ctx.textBaseline = "top";
    if (isPropertyMode && propPrice) {
      ctx.font = `800 ${Math.round(minDim * 0.048)}px ${fonts.sans}`;
      ctx.fillStyle = state.accentColor;
      ctx.fillText(propPrice, marginX, ly);
      ly += Math.round(minDim * 0.06);
    }

    const ctaFit = fitSingleLineText(ctx, state.ctaLabel || "Scan for Details", leftColW, "800", Math.round(minDim * 0.03), fonts.sans);
    ctx.font = `800 ${ctaFit.size}px ${fonts.sans}`;
    ctx.fillStyle = state.textColor;
    ctx.fillText(ctaFit.text, marginX, ly);
    ly += ctaFit.size * 1.35;

    if (state.visibility.showDescription && state.description.trim()) {
      ctx.font = `400 ${Math.round(minDim * 0.019)}px ${fonts.sans}`;
      ctx.fillStyle = hexWithAlpha(state.textColor, 0.82);
      for (const l of wrapTextLines(ctx, state.description, leftColW, 2)) {
        if (ly + minDim * 0.024 < footerTopY - minDim * 0.02) {
          ctx.fillText(l, marginX, ly);
          ly += Math.round(minDim * 0.026);
        }
      }
    }

    qrRegion = drawSingleQrModule({
      ctx,
      qrImg,
      centerLogoImg,
      boxX: qrBoxX,
      boxY: qrBoxY,
      boxSize: qrBoxSize,
      state,
      minDim,
      isLightBg: isLightThemeBg,
      fontSans: fonts.sans,
    });
  }

  // =========================================================================
  // TEMPLATE E — MINIMAL EDITORIAL (Spacious Cream Parchment, Deep Green Pine,
  // Serif Title + Italic Location Subtitle + Prominent Framed QR)
  // =========================================================================
  else {
    let y = marginY + Math.round(minDim * 0.01);
    if (state.visibility.showLogo || state.visibility.showAgencyName) {
      if (state.visibility.showLogo) {
        const ls = Math.round(minDim * 0.056);
        drawAgencyLogoBadge(ctx, logoImg, state.agencyName, (width - ls) / 2, y, ls, state.accentColor, fonts.sans);
        y += ls + Math.round(minDim * 0.014);
      }
      if (state.visibility.showAgencyName) {
        ctx.textAlign = "center";
        ctx.textBaseline = "top";
        const fA = fitSingleLineText(ctx, state.agencyName.toUpperCase(), contentW * 0.8, "700", Math.round(minDim * 0.0185), fonts.sans);
        ctx.font = `700 ${fA.size}px ${fonts.sans}`;
        ctx.fillStyle = state.accentColor;
        ctx.fillText(fA.text, width / 2, y);
        y += fA.size * 1.8;
      }
    }

    ctx.textAlign = "center";
    ctx.textBaseline = "top";
    const hSize = Math.round(minDim * 0.072);
    ctx.font = `700 ${hSize}px ${fonts.serif}`;
    ctx.fillStyle = state.textColor;
    for (const line of wrapTextLines(ctx, state.heading || tpl.defaultHeading, contentW * 0.9, 2)) {
      ctx.fillText(line, width / 2, y);
      y += hSize * 1.04;
    }

    const subText = isPropertyMode && propLocation ? propLocation : state.subheadline;
    if (subText.trim()) {
      const subFit = fitSingleLineText(ctx, subText, contentW * 0.88, "italic 500", Math.round(minDim * 0.05), fonts.serif);
      ctx.font = `italic 500 ${subFit.size}px ${fonts.serif}`;
      ctx.fillStyle = "#B86B52";
      ctx.fillText(subFit.text, width / 2, y);
      y += subFit.size * 1.18;
    }

    y += Math.round(minDim * 0.018);
    ctx.strokeStyle = hexWithAlpha(state.accentColor, 0.3);
    ctx.lineWidth = Math.max(1.5, minDim * 0.0018);
    ctx.beginPath();
    ctx.moveTo(marginX + contentW * 0.16, y);
    ctx.lineTo(width - marginX - contentW * 0.16, y);
    ctx.stroke();
    y += Math.round(minDim * 0.028);

    const lowerReserve = Math.round(minDim * (isPropertyMode ? 0.088 : 0.058));
    const availH = Math.max(minDim * 0.34, footerTopY - y - lowerReserve);
    const desiredQr = Math.round(minDim * state.qrScale);
    const qrBoxSize = Math.min(desiredQr, Math.round(availH * 0.88), Math.round(contentW * 0.68));
    const qrBoxX = Math.round((width - qrBoxSize) / 2);
    const qrBoxY = Math.round(y + (availH - qrBoxSize) / 2);

    qrRegion = drawSingleQrModule({
      ctx,
      qrImg,
      centerLogoImg,
      boxX: qrBoxX,
      boxY: qrBoxY,
      boxSize: qrBoxSize,
      state,
      minDim,
      isLightBg: true,
      topCaption: state.ctaLabel || "SCAN FOR DETAILS",
      fontSans: fonts.sans,
    });

    const metaY = qrBoxY + qrBoxSize + Math.round(minDim * 0.032);
    if (isPropertyMode && selectedProperty && metaY < footerTopY - minDim * 0.02) {
      const edLine = [propPrice, ...propSpecs.slice(0, 3)].filter(Boolean).join("  ·  ");
      const fEd = fitSingleLineText(ctx, edLine, contentW * 0.88, "600", Math.round(minDim * 0.022), fonts.sans);
      ctx.font = `600 ${fEd.size}px ${fonts.sans}`;
      ctx.fillStyle = state.accentColor;
      ctx.textAlign = "center";
      ctx.textBaseline = "top";
      ctx.fillText(fEd.text, width / 2, metaY);
    }
  }

  // Layer 8 & Layer 9: Contact & Agency Website Footer
  drawContactAndFooterLayers({
    ctx,
    state,
    destinationUrl,
    width,
    height,
    marginX,
    topY: footerTopY,
    minDim,
    isLightBg: isLightThemeBg,
    fontSans: fonts.sans,
  });

  const verification = verifyPosterQrOnCanvas(
    canvas,
    qrRegion,
    destinationUrl,
    state.qrColor,
    state.qrBgColor,
  );

  return { qrRegion, verification };
}

export function exportPosterCanvasToPng(canvas: HTMLCanvasElement, filename: string) {
  const dataUrl = canvas.toDataURL("image/png", 1.0);
  const link = document.createElement("a");
  link.href = dataUrl;
  link.download = filename.endsWith(".png") ? filename : `${filename}.png`;
  document.body.appendChild(link);
  link.click();
  link.remove();
}

export async function exportPosterCanvasToPdf(
  canvas: HTMLCanvasElement,
  preset: PosterSizePreset,
  customW: number,
  customH: number,
  filename: string,
) {
  const { jsPDF } = await import("jspdf");
  const widthMm =
    preset.id === "custom" ? Math.round((customW / 300) * 25.4 * 10) / 10 : preset.pdfWidthMm;
  const heightMm =
    preset.id === "custom" ? Math.round((customH / 300) * 25.4 * 10) / 10 : preset.pdfHeightMm;
  const orientation = widthMm > heightMm ? "landscape" : "portrait";

  const pdf = new jsPDF({
    orientation,
    unit: "mm",
    format: [widthMm, heightMm],
    compress: true,
  });

  const dataUrl = canvas.toDataURL("image/png", 1.0);
  pdf.addImage(dataUrl, "PNG", 0, 0, widthMm, heightMm, undefined, "FAST");
  pdf.save(filename.endsWith(".pdf") ? filename : `${filename}.pdf`);
}
