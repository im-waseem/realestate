export type WebsiteTemplateId =
  | "estate-luxe"
  | "modern-living"
  | "urban-realty"
  | "minimal-homes"
  | "signature-estates"
  | "green-habitat"
  | "property-finder"
  | "professional-agency";

export type WebsiteTypographyOption = "editorial" | "modern" | "classic";

export interface AgencyWebsiteSectionsVisibility {
  hero: boolean;
  search: boolean;
  featured: boolean;
  latest: boolean;
  categories: boolean;
  about: boolean;
  services: boolean;
  team: boolean;
  contact: boolean;
}

export interface AgencyWebsiteSocialLinks {
  instagram?: string;
  facebook?: string;
  linkedin?: string;
  youtube?: string;
}

export interface AgencyWebsiteConfig {
  templateId: WebsiteTemplateId;
  published: boolean;
  primaryColor: string;
  accentColor: string;
  typography: WebsiteTypographyOption;
  heroImageUrl: string;
  heroHeadline: string;
  heroDescription: string;
  ctaText: string;
  featuredPropertyIds: string[];
  sections: AgencyWebsiteSectionsVisibility;
  socialLinks: AgencyWebsiteSocialLinks;
  footerNote: string;
  customPhone?: string;
  customWhatsApp?: string;
  customEmail?: string;
}

export interface WebsiteTemplateMeta {
  id: WebsiteTemplateId;
  name: string;
  tagline: string;
  description: string;
  bestSuitedFor: string;
  layoutVariant: WebsiteTemplateId;
  defaultPrimaryColor: string;
  defaultAccentColor: string;
  defaultSurfaceBg: string;
  defaultSurfaceText: string;
  defaultTypography: WebsiteTypographyOption;
  defaultHeroImage: string;
  defaultHeadline: string;
  defaultCtaText: string;
  swatches: [string, string, string];
}
