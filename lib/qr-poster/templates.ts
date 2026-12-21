import type {
  PosterAgencyContext,
  PosterDesignState,
  PosterDestinationType,
  PosterPropertyItem,
  PosterTemplateId,
  QrFrameStyle,
} from "./types";
import { agencySlug } from "@/lib/agency-slug";

export type PosterCompositionKind =
  | "luxury-photo"
  | "modern-split"
  | "creative-center"
  | "property-ad"
  | "minimal-editorial";

export interface PosterTemplateDefinition {
  id: PosterTemplateId;
  name: string;
  subtitle: string;
  composition: PosterCompositionKind;
  qrFrameStyle: QrFrameStyle;
  backgroundColor: string;
  secondaryColor: string;
  accentColor: string;
  textColor: string;
  qrColor: string;
  qrBgColor: string;
  defaultHeading: string;
  defaultSubheadline: string;
  defaultCta: string;
  swatchColors: [string, string, string];
}

export const POSTER_TEMPLATES: PosterTemplateDefinition[] = [
  {
    id: "luxury-gold",
    name: "Luxury Property",
    subtitle: "Full-bleed photography, dark emerald veil & serif luxury typography",
    composition: "luxury-photo",
    qrFrameStyle: "corner-brackets",
    backgroundColor: "#0B1F16",
    secondaryColor: "#143426",
    accentColor: "#D8B36A",
    textColor: "#FAF7F0",
    qrColor: "#0B1F16",
    qrBgColor: "#FFFFFF",
    defaultHeading: "Signature Residences",
    defaultSubheadline: "Private Viewings · Verified Homes",
    defaultCta: "Scan for Details",
    swatchColors: ["#0B1F16", "#D8B36A", "#FAF7F0"],
  },
  {
    id: "modern-minimal",
    name: "Modern Real Estate",
    subtitle: "Gallery white layout with hero property showcase & crisp spec strip",
    composition: "modern-split",
    qrFrameStyle: "rounded-glass",
    backgroundColor: "#F9FAF8",
    secondaryColor: "#EDF2EC",
    accentColor: "#12523A",
    textColor: "#141A16",
    qrColor: "#12523A",
    qrBgColor: "#FFFFFF",
    defaultHeading: "Explore Our Properties",
    defaultSubheadline: "Curated residential & commercial portfolio",
    defaultCta: "Scan to Explore",
    swatchColors: ["#F9FAF8", "#12523A", "#EDF2EC"],
  },
  {
    id: "premium-lime",
    name: "Creative QR Poster",
    subtitle: "Large central obsidian-glass QR pedestal with geometric lime accents",
    composition: "creative-center",
    qrFrameStyle: "rounded-glass",
    backgroundColor: "#0D110C",
    secondaryColor: "#171F14",
    accentColor: "#B7F000",
    textColor: "#F5F7F2",
    qrColor: "#11160C",
    qrBgColor: "#FFFFFF",
    defaultHeading: "SCAN TO DISCOVER",
    defaultSubheadline: "Your next home awaits inside",
    defaultCta: "Point Camera Here",
    swatchColors: ["#0D110C", "#B7F000", "#F5F7F2"],
  },
  {
    id: "property-launch",
    name: "Property Advertisement",
    subtitle: "High-converting photo lead visual, pricing callout & spec chips",
    composition: "property-ad",
    qrFrameStyle: "clean-square",
    backgroundColor: "#101828",
    secondaryColor: "#1D2939",
    accentColor: "#F59E0B",
    textColor: "#FFFFFF",
    qrColor: "#101828",
    qrBgColor: "#FFFFFF",
    defaultHeading: "Featured Property Listing",
    defaultSubheadline: "Pricing, floor plan & private tour booking",
    defaultCta: "Scan for Details",
    swatchColors: ["#101828", "#F59E0B", "#FFFFFF"],
  },
  {
    id: "elegant-cream",
    name: "Minimal Editorial",
    subtitle: "Warm parchment cream, deep pine ink & spacious serif-script pairing",
    composition: "minimal-editorial",
    qrFrameStyle: "corner-brackets",
    backgroundColor: "#F4ECE1",
    secondaryColor: "#EAE0D0",
    accentColor: "#174238",
    textColor: "#17302A",
    qrColor: "#174238",
    qrBgColor: "#FCF9F4",
    defaultHeading: "FIND YOUR",
    defaultSubheadline: "next address.",
    defaultCta: "Scan Portfolio",
    swatchColors: ["#F4ECE1", "#174238", "#D4886A"],
  },
  {
    id: "minimal-qr",
    name: "Desk & Lobby Minimal",
    subtitle: "Clean reception print with violet edge labels & spacious quiet zone",
    composition: "creative-center",
    qrFrameStyle: "corner-brackets",
    backgroundColor: "#F6F4EF",
    secondaryColor: "#ECE8DF",
    accentColor: "#5B3DF5",
    textColor: "#181B18",
    qrColor: "#181B18",
    qrBgColor: "#FFFFFF",
    defaultHeading: "SCAN TO VIEW",
    defaultSubheadline: "Live agency property catalogue",
    defaultCta: "SCAN ME",
    swatchColors: ["#F6F4EF", "#5B3DF5", "#181B18"],
  },
  {
    id: "open-house",
    name: "Open House Invite",
    subtitle: "Warm ivory & terracotta property tour flyer with bold photo card",
    composition: "property-ad",
    qrFrameStyle: "rounded-glass",
    backgroundColor: "#FBF5EE",
    secondaryColor: "#F3E4D4",
    accentColor: "#C2410C",
    textColor: "#1F1712",
    qrColor: "#1F1712",
    qrBgColor: "#FFFFFF",
    defaultHeading: "OPEN HOUSE INVITATION",
    defaultSubheadline: "Tour this property in person or browse details",
    defaultCta: "Scan to Book Visit",
    swatchColors: ["#FBF5EE", "#C2410C", "#1F1712"],
  },
  {
    id: "agency-catalogue",
    name: "Agency Catalogue",
    subtitle: "Emerald storefront display for window glass & brochure stands",
    composition: "luxury-photo",
    qrFrameStyle: "rounded-glass",
    backgroundColor: "#0F2B21",
    secondaryColor: "#1B4A38",
    accentColor: "#A8E600",
    textColor: "#F7FAF5",
    qrColor: "#0F2B21",
    qrBgColor: "#FFFFFF",
    defaultHeading: "Explore Our Properties",
    defaultSubheadline: "Homes, plots & commercial spaces",
    defaultCta: "Scan to Discover",
    swatchColors: ["#0F2B21", "#A8E600", "#F7FAF5"],
  },
];

export function getPosterTemplate(templateId: PosterTemplateId): PosterTemplateDefinition {
  return POSTER_TEMPLATES.find((t) => t.id === templateId) ?? POSTER_TEMPLATES[0];
}

export function buildDestinationUrl(
  state: Pick<PosterDesignState, "destinationType" | "selectedPropertyId" | "customUrl" | "whatsapp">,
  agency: PosterAgencyContext,
  origin: string,
): string {
  const safeOrigin = origin.replace(/\/$/, "");
  const slug = encodeURIComponent(agency.publicSlug || agencySlug(agency.name));
  const baseCatalog = safeOrigin ? `${safeOrigin}/${slug}` : `/${slug}`;

  switch (state.destinationType) {
    case "agency-catalogue":
    case "agency-profile":
      return baseCatalog;
    case "contact-agency":
      return `${baseCatalog}#enquire`;
    case "property-page": {
      if (!state.selectedPropertyId) return baseCatalog;
      return `${baseCatalog}/property/${encodeURIComponent(state.selectedPropertyId)}`;
    }
    case "whatsapp-enquiry": {
      const digits = (state.whatsapp || agency.whatsapp || agency.phone || "").replace(/\D/g, "");
      if (!digits) return baseCatalog;
      const normalized = digits.length === 10 ? `91${digits}` : digits;
      const msg = encodeURIComponent(`Hi ${agency.name}, I scanned your QR poster and would like property details.`);
      return `https://wa.me/${normalized}?text=${msg}`;
    }
    case "custom-url": {
      const raw = state.customUrl.trim();
      if (!raw) return baseCatalog;
      if (/^https?:\/\//i.test(raw)) return raw;
      return `https://${raw}`;
    }
    default:
      return baseCatalog;
  }
}

export function formatIndianPrice(price: number | null): string {
  if (!price || !Number.isFinite(price)) return "";
  if (price >= 10_000_000) {
    return `₹${(price / 10_000_000).toFixed(2).replace(/\.00$/, "")} Cr`;
  }
  if (price >= 100_000) {
    return `₹${(price / 100_000).toFixed(2).replace(/\.00$/, "")} Lakh`;
  }
  return `₹${price.toLocaleString("en-IN")}`;
}

function cleanAgencyDescription(raw: string): string {
  return raw
    .replace(/\[Sample Demo Agency\]\s*/gi, "")
    .replace(/\[Sample Demo Listing[^\]]*\]/gi, "")
    .trim();
}

export function buildInitialPosterState(
  agency: PosterAgencyContext,
  properties: PosterPropertyItem[],
  templateId: PosterTemplateId = "luxury-gold",
): PosterDesignState {
  const tpl = getPosterTemplate(templateId);
  const firstProp = properties[0];
  const fullAddress = [agency.address, agency.city, agency.state, agency.postalCode]
    .filter(Boolean)
    .join(", ");
  const cleanedDesc = cleanAgencyDescription(agency.description || "");

  return {
    templateId: tpl.id,
    aiStyleId: "ultra-luxury",
    sizeId: "instagram-portrait",
    customWidth: 1080,
    customHeight: 1350,
    destinationType: "agency-catalogue",
    selectedPropertyId: firstProp?.id || "",
    customUrl: agency.website || "",
    agencyName: agency.name,
    tagline: agency.tagline || [agency.city, agency.state].filter(Boolean).join(", ") || "Real Estate Advisory",
    heading: tpl.defaultHeading,
    subheadline: tpl.defaultSubheadline,
    ctaLabel: tpl.defaultCta,
    description:
      cleanedDesc ||
      "Browse verified homes, residential plots & commercial spaces directly from our catalogue.",
    phone: agency.phone || "",
    whatsapp: agency.whatsapp || "",
    website: agency.website || "",
    socialHandle: "",
    address: fullAddress,
    footerText: "Verified Agency Storefront · NammaBhoomi",
    logoUrl: agency.logoUrl || "",
    backgroundColor: tpl.backgroundColor,
    secondaryColor: tpl.secondaryColor,
    accentColor: tpl.accentColor,
    textColor: tpl.textColor,
    backgroundImageUrl: "",
    backgroundOpacity: 0.92,
    qrColor: tpl.qrColor,
    qrBgColor: tpl.qrBgColor,
    qrScale: 0.4,
    qrErrorLevel: "H",
    qrFrameStyle: tpl.qrFrameStyle,
    contactPlacement: "footer",
    centerLogoUrl: agency.logoUrl || "",
    propertyImageUrl: firstProp?.imageUrl || "/images/architecture.jpg",
    visibility: {
      showLogo: Boolean(agency.logoUrl),
      showAgencyName: true,
      showTagline: true,
      showDescription: false,
      showPhone: Boolean(agency.phone),
      showWhatsApp: Boolean(agency.whatsapp),
      showWebsite: Boolean(agency.website),
      showSocialHandle: false,
      showAddress: Boolean(fullAddress),
      showFooter: true,
      showPropertyCard: true,
      showDestinationUrl: true,
      showCenterLogo: false,
      showCornerBrackets: true,
    },
  };
}

export function getDefaultCopyForDestination(
  destination: PosterDestinationType,
  template: PosterTemplateDefinition,
  property?: PosterPropertyItem,
): { heading: string; subheadline: string; ctaLabel: string } {
  if (destination === "property-page" && property) {
    return {
      heading: property.title.replace(/\s+—\s+.*$/, "").slice(0, 44),
      subheadline: [property.locality, property.city].filter(Boolean).join(", ") || template.defaultSubheadline,
      ctaLabel: "Scan for Details",
    };
  }
  if (destination === "whatsapp-enquiry") {
    return {
      heading: "Connect on WhatsApp",
      subheadline: "Instant property brochures & private viewing slots",
      ctaLabel: "Scan to Chat Instantly",
    };
  }
  if (destination === "contact-agency") {
    return {
      heading: "Speak With Our Advisors",
      subheadline: "Share your requirements & shortlist homes faster",
      ctaLabel: "Scan to Enquire",
    };
  }
  return {
    heading: template.defaultHeading,
    subheadline: template.defaultSubheadline,
    ctaLabel: template.defaultCta,
  };
}
