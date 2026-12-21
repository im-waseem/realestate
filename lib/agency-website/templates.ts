import type { AgencyWebsiteConfig, WebsiteTemplateId, WebsiteTemplateMeta } from "./types";

export const WEBSITE_TEMPLATES: WebsiteTemplateMeta[] = [
  {
    id: "estate-luxe",
    name: "Estate Luxe",
    tagline: "Luxury real estate editorial",
    description:
      "Deep forest emerald and champagne gold aesthetic with centered luxury serif masthead, full-width architectural hero, and refined gallery property cards.",
    bestSuitedFor: "Luxury brokerages, penthouses & boutique villas",
    layoutVariant: "estate-luxe",
    defaultPrimaryColor: "#0B2017",
    defaultAccentColor: "#D4AF37",
    defaultSurfaceBg: "#0B2017",
    defaultSurfaceText: "#F6F2E9",
    defaultTypography: "editorial",
    defaultHeroImage: "/images/architecture.jpg",
    defaultHeadline: "Architectural Residences Curated With Quiet Authority",
    defaultCtaText: "Explore Signature Homes",
    swatches: ["#0B2017", "#D4AF37", "#F6F2E9"],
  },
  {
    id: "modern-living",
    name: "Modern Living",
    tagline: "Contemporary crisp white & charcoal",
    description:
      "Asymmetric split hero pairing bold modern sans typography and integrated search with framed architectural photography and clean monochrome property grids.",
    bestSuitedFor: "Contemporary residential agencies & new city developments",
    layoutVariant: "modern-living",
    defaultPrimaryColor: "#14171A",
    defaultAccentColor: "#2563EB",
    defaultSurfaceBg: "#FFFFFF",
    defaultSurfaceText: "#14171A",
    defaultTypography: "modern",
    defaultHeroImage: "/images/interior.jpg",
    defaultHeadline: "Modern Homes Designed For Contemporary City Living",
    defaultCtaText: "Browse Available Homes",
    swatches: ["#FFFFFF", "#14171A", "#2563EB"],
  },
  {
    id: "urban-realty",
    name: "Urban Realty",
    tagline: "Bold dark charcoal with lime energy",
    description:
      "High-contrast obsidian workspace look with bold geometric titles, electric lime highlights, bento property category strip, and commercial-ready listing cards.",
    bestSuitedFor: "High-growth urban apartments & commercial leasing teams",
    layoutVariant: "urban-realty",
    defaultPrimaryColor: "#0D110C",
    defaultAccentColor: "#B7F000",
    defaultSurfaceBg: "#0D110C",
    defaultSurfaceText: "#F5F7F2",
    defaultTypography: "modern",
    defaultHeroImage: "/images/architecture.jpg",
    defaultHeadline: "City Apartments, Villas & Workspaces Ready Today",
    defaultCtaText: "Search Active Listings",
    swatches: ["#0D110C", "#B7F000", "#F5F7F2"],
  },
  {
    id: "minimal-homes",
    name: "Minimal Homes",
    tagline: "Warm museum cream & spacious gallery",
    description:
      "Restrained gallery parchment layout with generous architectural whitespace, framed imagery, serif-sans pairing, and calm unhurried property browsing.",
    bestSuitedFor: "Design-led residential advisors & architectural homes",
    layoutVariant: "minimal-homes",
    defaultPrimaryColor: "#1F2924",
    defaultAccentColor: "#B87D5B",
    defaultSurfaceBg: "#F7F2EA",
    defaultSurfaceText: "#1F2924",
    defaultTypography: "editorial",
    defaultHeroImage: "/images/interior.jpg",
    defaultHeadline: "Thoughtfully Selected Homes In Calm Neighbourhoods",
    defaultCtaText: "View Portfolio",
    swatches: ["#F7F2EA", "#1F2924", "#B87D5B"],
  },
  {
    id: "signature-estates",
    name: "Signature Estates",
    tagline: "Widescreen dark showcase & VIP viewing CTA",
    description:
      "Obsidian black ultra-premium showcase featuring full-screen architectural photography, platinum bronze typography, widescreen image galleries, and private viewing focus.",
    bestSuitedFor: "Gated villa enclaves, farm estates & trophy listings",
    layoutVariant: "signature-estates",
    defaultPrimaryColor: "#090A0C",
    defaultAccentColor: "#C8B59B",
    defaultSurfaceBg: "#090A0C",
    defaultSurfaceText: "#F5F3EE",
    defaultTypography: "editorial",
    defaultHeroImage: "/images/architecture.jpg",
    defaultHeadline: "Private Estates & Exclusive Residential Collections",
    defaultCtaText: "Request Private Viewing",
    swatches: ["#090A0C", "#C8B59B", "#17191E"],
  },
  {
    id: "green-habitat",
    name: "Green Habitat",
    tagline: "Natural sage green & warm stone organic curves",
    description:
      "Sustainability-inspired palette pairing botanical pine green and warm stone beige with organic rounded cards ideal for villas, plotted estates, and garden homes.",
    bestSuitedFor: "Suburban villas, plotted communities & eco-focused developments",
    layoutVariant: "green-habitat",
    defaultPrimaryColor: "#1C4532",
    defaultAccentColor: "#2F855A",
    defaultSurfaceBg: "#F2EFE7",
    defaultSurfaceText: "#183024",
    defaultTypography: "classic",
    defaultHeroImage: "/images/architecture.jpg",
    defaultHeadline: "Green Neighbourhoods, Open Spaces & Family Homes",
    defaultCtaText: "Explore Green Living",
    swatches: ["#1C4532", "#F2EFE7", "#2F855A"],
  },
  {
    id: "property-finder",
    name: "Property Finder",
    tagline: "Search-first functional residential portal",
    description:
      "Discovery-first catalogue experience putting location search, Buy/Rent/Lease tabs, budget range, property type, and BHK filters front-and-center above a fast grid.",
    bestSuitedFor: "High-inventory regional brokerages & multi-locality agencies",
    layoutVariant: "property-finder",
    defaultPrimaryColor: "#0F3D2E",
    defaultAccentColor: "#16A34A",
    defaultSurfaceBg: "#F4F6F8",
    defaultSurfaceText: "#111827",
    defaultTypography: "modern",
    defaultHeroImage: "/images/interior.jpg",
    defaultHeadline: "Find Verified Properties For Sale, Rent & Lease",
    defaultCtaText: "Search Properties",
    swatches: ["#F4F6F8", "#0F3D2E", "#16A34A"],
  },
  {
    id: "professional-agency",
    name: "Professional Agency",
    tagline: "Trusted classic brokerage presentation",
    description:
      "Structured corporate brokerage architecture presenting executive agency credentials, featured listings, verified team profiles, local partner services, and direct enquiry channels.",
    bestSuitedFor: "Established local brokerages & advisory firms",
    layoutVariant: "professional-agency",
    defaultPrimaryColor: "#1E293B",
    defaultAccentColor: "#0F5132",
    defaultSurfaceBg: "#FFFFFF",
    defaultSurfaceText: "#1E293B",
    defaultTypography: "classic",
    defaultHeroImage: "/images/architecture.jpg",
    defaultHeadline: "Trusted Real Estate Guidance Across Every Step",
    defaultCtaText: "Browse Listings",
    swatches: ["#FFFFFF", "#1E293B", "#0F5132"],
  },
];

export function getWebsiteTemplate(id?: string | null): WebsiteTemplateMeta {
  return WEBSITE_TEMPLATES.find((t) => t.id === id) ?? WEBSITE_TEMPLATES[1]; // Default Modern Living
}

export function buildDefaultWebsiteConfig(options: {
  templateId?: WebsiteTemplateId;
  agencyName?: string;
  description?: string;
  city?: string;
  state?: string;
} = {}): AgencyWebsiteConfig {
  const tpl = getWebsiteTemplate(options.templateId);
  const place = [options.city, options.state].filter(Boolean).join(", ");
  return {
    templateId: tpl.id,
    published: true,
    primaryColor: tpl.defaultPrimaryColor,
    accentColor: tpl.defaultAccentColor,
    typography: tpl.defaultTypography,
    heroImageUrl: tpl.defaultHeroImage,
    heroHeadline: tpl.defaultHeadline,
    heroDescription:
      options.description?.trim() ||
      `Explore verified homes, residential plots, and commercial properties marketed by ${
        options.agencyName || "our agency"
      }${place ? ` across ${place}` : ""}.`,
    ctaText: tpl.defaultCtaText,
    featuredPropertyIds: [],
    sections: {
      hero: true,
      search: true,
      featured: true,
      latest: true,
      categories: true,
      about: true,
      services: true,
      team: true,
      contact: true,
    },
    socialLinks: {},
    footerNote: "Verified Property Portfolio · Powered by NammaBhoomi",
  };
}

export function normalizeWebsiteConfig(
  raw: unknown,
  agencyMeta?: { name?: string; description?: string; city?: string; state?: string },
): AgencyWebsiteConfig {
  const input = raw && typeof raw === "object" && !Array.isArray(raw)
    ? (raw as Partial<AgencyWebsiteConfig>)
    : {};
  const tpl = getWebsiteTemplate(typeof input.templateId === "string" ? input.templateId : undefined);
  const base = buildDefaultWebsiteConfig({
    templateId: tpl.id,
    agencyName: agencyMeta?.name,
    description: agencyMeta?.description,
    city: agencyMeta?.city,
    state: agencyMeta?.state,
  });

  const sections =
    input.sections && typeof input.sections === "object" && !Array.isArray(input.sections)
      ? {
          hero: input.sections.hero !== false,
          search: input.sections.search !== false,
          featured: input.sections.featured !== false,
          latest: input.sections.latest !== false,
          categories: input.sections.categories !== false,
          about: input.sections.about !== false,
          services: input.sections.services !== false,
          team: input.sections.team !== false,
          contact: input.sections.contact !== false,
        }
      : base.sections;

  const social =
    input.socialLinks && typeof input.socialLinks === "object" && !Array.isArray(input.socialLinks)
      ? {
          instagram: typeof input.socialLinks.instagram === "string" ? input.socialLinks.instagram.trim() : undefined,
          facebook: typeof input.socialLinks.facebook === "string" ? input.socialLinks.facebook.trim() : undefined,
          linkedin: typeof input.socialLinks.linkedin === "string" ? input.socialLinks.linkedin.trim() : undefined,
          youtube: typeof input.socialLinks.youtube === "string" ? input.socialLinks.youtube.trim() : undefined,
        }
      : {};

  return {
    templateId: tpl.id,
    published: input.published !== false,
    primaryColor:
      typeof input.primaryColor === "string" && /^#[0-9a-fA-F]{6}$/.test(input.primaryColor.trim())
        ? input.primaryColor.trim()
        : base.primaryColor,
    accentColor:
      typeof input.accentColor === "string" && /^#[0-9a-fA-F]{6}$/.test(input.accentColor.trim())
        ? input.accentColor.trim()
        : base.accentColor,
    typography:
      input.typography === "editorial" || input.typography === "modern" || input.typography === "classic"
        ? input.typography
        : base.typography,
    heroImageUrl:
      typeof input.heroImageUrl === "string" && input.heroImageUrl.trim()
        ? input.heroImageUrl.trim()
        : base.heroImageUrl,
    heroHeadline:
      typeof input.heroHeadline === "string" && input.heroHeadline.trim()
        ? input.heroHeadline.trim()
        : base.heroHeadline,
    heroDescription:
      typeof input.heroDescription === "string" && input.heroDescription.trim()
        ? input.heroDescription.trim()
        : base.heroDescription,
    ctaText:
      typeof input.ctaText === "string" && input.ctaText.trim()
        ? input.ctaText.trim()
        : base.ctaText,
    featuredPropertyIds: Array.isArray(input.featuredPropertyIds)
      ? input.featuredPropertyIds.filter((id): id is string => typeof id === "string" && id.trim().length > 0).slice(0, 12)
      : [],
    sections,
    socialLinks: social,
    footerNote:
      typeof input.footerNote === "string" && input.footerNote.trim()
        ? input.footerNote.trim()
        : base.footerNote,
    customPhone: typeof input.customPhone === "string" && input.customPhone.trim() ? input.customPhone.trim() : undefined,
    customWhatsApp: typeof input.customWhatsApp === "string" && input.customWhatsApp.trim() ? input.customWhatsApp.trim() : undefined,
    customEmail: typeof input.customEmail === "string" && input.customEmail.trim() ? input.customEmail.trim() : undefined,
  };
}
