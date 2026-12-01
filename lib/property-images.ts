export function propertyImages(value: string | string[] | null | undefined): string[] {
  if (Array.isArray(value)) return value.map(normalizeImage).filter(isPropertyImage).slice(0, 5);
  if (typeof value !== "string" || !value.trim()) return [];
  const normalized = value.trim();
  let images: unknown;
  try {
    images = JSON.parse(normalized);
  } catch {
    // Older records may contain one plain URL or newline-separated URLs instead
    // of the JSON array used by the current property editor.
    images = normalized.includes("\n") ? normalized.split(/\r?\n/) : [normalized];
  }
  if (typeof images === "string") images = [images];
  if (!Array.isArray(images)) return [];
  return images.map(normalizeImage).filter(isPropertyImage).slice(0, 5);
}

function isPropertyImage(value: unknown): value is string {
  return typeof value === "string" && (/^https:\/\//i.test(value) || /^\/media\/[a-f0-9-]{36}\.(jpg|png|webp)$/i.test(value) || /^\/images\/(interior|architecture)\.jpg$/i.test(value));
}

function normalizeImage(value: unknown): unknown {
  return typeof value === "string" ? value.trim().replace(/^['"]|['"]$/g, "") : value;
}
