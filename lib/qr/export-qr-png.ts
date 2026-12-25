export interface QrPngExportOptions {
  size?: number;
  filename: string;
  padding?: number;
  backgroundColor?: string;
}

/**
 * Converts a rendered `<svg>` QR element into a verified high-resolution PNG
 * and triggers browser download. Decodes via jsQR before downloading to guarantee scannability.
 */
export async function downloadSvgElementAsQrPng(
  svg: SVGSVGElement,
  { size = 1024, filename, padding = 48, backgroundColor = "#FFFFFF" }: QrPngExportOptions,
): Promise<{ ok: boolean; decodedValue?: string; error?: string }> {
  const copy = svg.cloneNode(true) as SVGSVGElement;
  copy.setAttribute("xmlns", "http://www.w3.org/2000/svg");
  copy.setAttribute("width", String(size));
  copy.setAttribute("height", String(size));

  const svgMarkup = new XMLSerializer().serializeToString(copy);
  const svgDataUrl = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svgMarkup)}`;

  const img = new Image();
  img.width = size;
  img.height = size;

  await new Promise<void>((resolve, reject) => {
    img.onload = () => resolve();
    img.onerror = () => reject(new Error("Unable to render QR image for PNG export."));
    img.src = svgDataUrl;
  });

  const canvasSize = size + padding * 2;
  const canvas = document.createElement("canvas");
  canvas.width = canvasSize;
  canvas.height = canvasSize;

  const ctx = canvas.getContext("2d");
  if (!ctx) {
    return { ok: false, error: "Canvas 2D context is unavailable." };
  }

  ctx.fillStyle = backgroundColor;
  ctx.fillRect(0, 0, canvasSize, canvasSize);
  ctx.drawImage(img, padding, padding, size, size);

  const imageData = ctx.getImageData(0, 0, canvasSize, canvasSize);
  const { default: jsQR } = await import("jsqr");
  const decoded = jsQR(imageData.data, canvasSize, canvasSize);
  if (!decoded || !decoded.data) {
    return {
      ok: false,
      error: "Generated QR code could not be verified as scannable. Check contrast or quiet zone.",
    };
  }

  const pngDataUrl = canvas.toDataURL("image/png", 1.0);
  const link = document.createElement("a");
  link.href = pngDataUrl;
  link.download = filename.endsWith(".png") ? filename : `${filename}.png`;
  document.body.appendChild(link);
  link.click();
  link.remove();

  return { ok: true, decodedValue: decoded.data };
}
