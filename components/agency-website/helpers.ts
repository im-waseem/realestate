import type { WebsiteTemplateId, WebsiteTypographyOption } from "@/lib/agency-website/types";
import { propertyImages } from "@/lib/property-images";
import type { PublicProperty } from "@/lib/supabase/database.types";

export function formatPublicPrice(value: number, intent?: string): string {
  if (!Number.isFinite(value) || value <= 0) return "Price on request";
  const suffix = intent === "rent" || intent === "lease" ? "/mo" : "";
  if (value >= 10_000_000) {
    const cr = value / 10_000_000;
    return `₹${cr.toFixed(cr >= 10 ? 1 : 2).replace(/\.0+$/, "")} Cr${suffix}`;
  }
  if (value >= 100_000) {
    const lac = value / 100_000;
    return `₹${lac.toFixed(lac >= 10 ? 1 : 2).replace(/\.0+$/, "")} L${suffix}`;
  }
  return `${new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(value)}${suffix}`;
}

export function getPrimaryPropertyImage(property: Pick<PublicProperty, "images" | "type">): string {
  const imgs = propertyImages(property.images);
  if (imgs.length > 0) return imgs[0];
  const lower = String(property.type || "").toLowerCase();
  if (lower.includes("villa") || lower.includes("plot") || lower.includes("commercial") || lower.includes("house")) {
    return "/images/architecture.jpg";
  }
  return "/images/interior.jpg";
}

export function getTypographyStack(option: WebsiteTypographyOption): {
  heading: string;
  body: string;
} {
  if (option === "editorial") {
    return {
      heading: "'Playfair Display', Georgia, 'Times New Roman', serif",
      body: "var(--font-albert), 'Albert Sans', -apple-system, BlinkMacSystemFont, sans-serif",
    };
  }
  if (option === "classic") {
    return {
      heading: "Georgia, 'Cambria', 'Times New Roman', serif",
      body: "'Trebuchet MS', var(--font-albert), 'Segoe UI', sans-serif",
    };
  }
  return {
    heading: "var(--font-albert), 'Albert Sans', -apple-system, BlinkMacSystemFont, sans-serif",
    body: "var(--font-albert), 'Albert Sans', -apple-system, BlinkMacSystemFont, sans-serif",
  };
}

export function isDarkTemplate(templateId: WebsiteTemplateId): boolean {
  return (
    templateId === "estate-luxe" ||
    templateId === "urban-realty" ||
    templateId === "signature-estates"
  );
}

export function contrastTextForHex(hex: string): string {
  const clean = String(hex || "").replace("#", "");
  if (clean.length !== 6) return "#ffffff";
  const r = parseInt(clean.slice(0, 2), 16) / 255;
  const g = parseInt(clean.slice(2, 4), 16) / 255;
  const b = parseInt(clean.slice(4, 6), 16) / 255;
  const luminance = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return luminance > 0.56 ? "#0d1310" : "#ffffff";
}

export function formatWhatsAppHref(rawNumber: string | undefined, message: string): string | null {
  const digits = String(rawNumber || "").replace(/[^\d]/g, "");
  if (digits.length < 7) return null;
  const normalized = digits.length === 10 ? `91${digits}` : digits;
  return `https://wa.me/${normalized}?text=${encodeURIComponent(message)}`;
}

export function formatIntentBadge(intent: string): string {
  const lower = String(intent || "").toLowerCase();
  if (lower === "rent") return "For Rent";
  if (lower === "lease") return "For Lease";
  return "For Sale";
}

export function parseServiceAreas(raw: string | undefined): string[] {
  return String(raw || "")
    .split(/[,;\n]+/)
    .map((s) => s.trim())
    .filter(Boolean);
}

export function sanitizeExternalUrl(url: string | undefined): string | null {
  const trimmed = String(url || "").trim();
  if (!trimmed) return null;
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  if (/^[a-z0-9.-]+\.[a-z]{2,}/i.test(trimmed)) return `https://${trimmed}`;
  return null;
}

export function getHeroStats(
  saleCount: number,
  rentCount: number,
  leaseCount: number,
  total: number,
  city?: string,
) {
  return [
    { value: String(total), label: total === 1 ? "Active Listing" : "Active Listings" },
    { value: `${saleCount} Sale · ${rentCount + leaseCount} Rent`, label: "Portfolio Mix" },
    { value: city || "Direct Desk", label: "Primary Market" },
  ];
}
