export type PosterTemplateId =
  | "luxury-gold"
  | "modern-minimal"
  | "premium-lime"
  | "elegant-cream"
  | "property-launch"
  | "minimal-qr"
  | "open-house"
  | "agency-catalogue";

export type AiPosterStyleId =
  | "ultra-luxury"
  | "modern-bengaluru"
  | "premium-villa"
  | "apartment-marketing"
  | "plot-land"
  | "rental-property"
  | "property-launch"
  | "minimal-editorial";

export type AiPosterModifier =
  | "more-luxurious"
  | "more-minimal"
  | "more-modern"
  | "more-architectural"
  | "better-lighting"
  | "alt-composition";

export type PosterSizeId =
  | "instagram-portrait"
  | "instagram-story"
  | "square-social"
  | "a4-portrait"
  | "a5-flyer"
  | "custom";

export type PosterDestinationType =
  | "agency-catalogue"
  | "property-page"
  | "agency-profile"
  | "contact-agency"
  | "whatsapp-enquiry"
  | "custom-url";

export type QrErrorCorrectionLevel = "M" | "Q" | "H";
export type QrFrameStyle = "rounded-glass" | "clean-square" | "corner-brackets";
export type ContactPlacement = "footer" | "card";

export interface PosterAgencyContext {
  id: string;
  name: string;
  publicSlug: string;
  tagline: string;
  description: string;
  logoUrl: string;
  contactName: string;
  phone: string;
  whatsapp: string;
  email: string;
  website: string;
  address: string;
  city: string;
  state: string;
  postalCode: string;
  workingHours: string;
  publishedPropertyCount: number;
}

export interface PosterPropertyItem {
  id: string;
  title: string;
  locality: string;
  city: string;
  address?: string;
  price: number | null;
  intent: string;
  type: string;
  category?: string;
  beds: number | null;
  baths: number | null;
  area: number | null;
  floorNumber?: number | null;
  totalFloors?: number | null;
  furnishing?: string | null;
  carParking?: number | null;
  twoWheelerParking?: number | null;
  amenities?: string[];
  description?: string;
  status?: string;
  imageUrl: string | null;
  images?: string[];
}

export interface PosterVisibilityConfig {
  showLogo: boolean;
  showAgencyName: boolean;
  showTagline: boolean;
  showDescription: boolean;
  showPhone: boolean;
  showWhatsApp: boolean;
  showWebsite: boolean;
  showSocialHandle: boolean;
  showAddress: boolean;
  showFooter: boolean;
  showPropertyCard: boolean;
  showDestinationUrl: boolean;
  showCenterLogo: boolean;
  showCornerBrackets: boolean;
}

export interface PosterDesignState {
  templateId: PosterTemplateId;
  aiStyleId: AiPosterStyleId;
  sizeId: PosterSizeId;
  customWidth: number;
  customHeight: number;
  destinationType: PosterDestinationType;
  selectedPropertyId: string;
  customUrl: string;
  agencyName: string;
  tagline: string;
  heading: string;
  subheadline: string;
  ctaLabel: string;
  description: string;
  phone: string;
  whatsapp: string;
  website: string;
  socialHandle: string;
  address: string;
  footerText: string;
  logoUrl: string;
  backgroundColor: string;
  secondaryColor: string;
  accentColor: string;
  textColor: string;
  backgroundImageUrl: string;
  backgroundOpacity: number;
  qrColor: string;
  qrBgColor: string;
  qrScale: number;
  qrErrorLevel: QrErrorCorrectionLevel;
  qrFrameStyle: QrFrameStyle;
  contactPlacement: ContactPlacement;
  centerLogoUrl: string;
  propertyImageUrl: string;
  visibility: PosterVisibilityConfig;
}

export interface PosterSizePreset {
  id: PosterSizeId;
  label: string;
  width: number;
  height: number;
  pdfWidthMm: number;
  pdfHeightMm: number;
  subtitle: string;
}

export const POSTER_SIZE_PRESETS: Record<PosterSizeId, PosterSizePreset> = {
  "instagram-portrait": {
    id: "instagram-portrait",
    label: "Instagram Portrait",
    width: 1080,
    height: 1350,
    pdfWidthMm: 210,
    pdfHeightMm: 262.5,
    subtitle: "1080 × 1350 px (4:5)",
  },
  "instagram-story": {
    id: "instagram-story",
    label: "Instagram Story",
    width: 1080,
    height: 1920,
    pdfWidthMm: 135,
    pdfHeightMm: 240,
    subtitle: "1080 × 1920 px (9:16)",
  },
  "square-social": {
    id: "square-social",
    label: "Square Social Post",
    width: 1080,
    height: 1080,
    pdfWidthMm: 210,
    pdfHeightMm: 210,
    subtitle: "1080 × 1080 px (1:1)",
  },
  "a4-portrait": {
    id: "a4-portrait",
    label: "A4 Portrait Print",
    width: 2480,
    height: 3508,
    pdfWidthMm: 210,
    pdfHeightMm: 297,
    subtitle: "2480 × 3508 px (300 DPI)",
  },
  "a5-flyer": {
    id: "a5-flyer",
    label: "A5 Flyer Print",
    width: 1748,
    height: 2480,
    pdfWidthMm: 148,
    pdfHeightMm: 210,
    subtitle: "1748 × 2480 px (300 DPI)",
  },
  custom: {
    id: "custom",
    label: "Custom Size",
    width: 1200,
    height: 1500,
    pdfWidthMm: 210,
    pdfHeightMm: 262.5,
    subtitle: "Custom px dimensions",
  },
};
