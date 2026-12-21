import jsQR from "jsqr";

function parseHexRgb(hex: string): [number, number, number] | null {
  const cleaned = hex.trim().replace(/^#/, "");
  if (/^[0-9a-fA-F]{3}$/.test(cleaned)) {
    return [
      parseInt(cleaned[0] + cleaned[0], 16),
      parseInt(cleaned[1] + cleaned[1], 16),
      parseInt(cleaned[2] + cleaned[2], 16),
    ];
  }
  if (/^[0-9a-fA-F]{6}$/.test(cleaned)) {
    return [
      parseInt(cleaned.slice(0, 2), 16),
      parseInt(cleaned.slice(2, 4), 16),
      parseInt(cleaned.slice(4, 6), 16),
    ];
  }
  return null;
}

function relativeLuminance(rgb: [number, number, number]): number {
  const channels = rgb.map((v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2];
}

export function getQrContrastRatio(foregroundHex: string, backgroundHex: string): number {
  const fg = parseHexRgb(foregroundHex);
  const bg = parseHexRgb(backgroundHex);
  if (!fg || !bg) return 1;
  const l1 = relativeLuminance(fg);
  const l2 = relativeLuminance(bg);
  const brighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return (brighter + 0.05) / (darker + 0.05);
}

export function hasRecommendedQrContrast(foregroundHex: string, backgroundHex: string): boolean {
  return getQrContrastRatio(foregroundHex, backgroundHex) >= 3.2;
}

export interface QrDecodeVerificationResult {
  valid: boolean;
  decodedText: string | null;
  contrastRatio: number;
  lowContrast: boolean;
  reason?: string;
}

/**
 * Verifies scannability of a rendered QR region on an HTMLCanvasElement via jsQR.
 */
export function verifyPosterQrOnCanvas(
  canvas: HTMLCanvasElement,
  region: { x: number; y: number; size: number },
  expectedUrl: string,
  qrColor: string,
  qrBgColor: string,
): QrDecodeVerificationResult {
  const contrastRatio = getQrContrastRatio(qrColor, qrBgColor);
  const lowContrast = contrastRatio < 3.2;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    return {
      valid: false,
      decodedText: null,
      contrastRatio,
      lowContrast,
      reason: "Canvas 2D context unavailable for QR validation.",
    };
  }

  const sx = Math.max(0, Math.floor(region.x));
  const sy = Math.max(0, Math.floor(region.y));
  const sw = Math.min(canvas.width - sx, Math.ceil(region.size));
  const sh = Math.min(canvas.height - sy, Math.ceil(region.size));

  if (sw < 48 || sh < 48) {
    return {
      valid: false,
      decodedText: null,
      contrastRatio,
      lowContrast,
      reason: "QR code region is too small to scan reliably.",
    };
  }

  const imageData = ctx.getImageData(sx, sy, sw, sh);
  const result = jsQR(imageData.data, sw, sh, {
    inversionAttempts: "attemptBoth",
  });

  if (!result || !result.data) {
    return {
      valid: false,
      decodedText: null,
      contrastRatio,
      lowContrast,
      reason: lowContrast
        ? "QR foreground and background contrast is too low. Increase color separation."
        : "QR code failed scan verification. Try a lighter QR background, larger QR size, or smaller centre logo.",
    };
  }

  if (expectedUrl && result.data !== expectedUrl) {
    return {
      valid: false,
      decodedText: result.data,
      contrastRatio,
      lowContrast,
      reason: "Decoded QR payload did not match destination URL.",
    };
  }

  return {
    valid: true,
    decodedText: result.data,
    contrastRatio,
    lowContrast,
  };
}
