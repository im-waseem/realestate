import { BUSINESS_EMAIL, SITE_NAME, SITE_URL, SOCIAL_LINKS } from "@/lib/site-config";

export const SEO_CONFIG = {
  siteName: SITE_NAME,
  kannadaName: "ನಮ್ಮ ಭೂಮಿ",
  tagline: "Your Agency. Your Properties. Your Digital Workspace.",
  baseUrl: SITE_URL,
  defaultLocale: "en_IN",
  defaultLanguage: "en-IN",
  defaultTitle: "NammaBhoomi | Real Estate Platform & Agency Software",
  titleTemplate: "%s | NammaBhoomi",
  defaultDescription:
    "Discover properties across Karnataka and explore agency catalogues. Manage real estate listings, customer enquiries and your agency workspace.",
  defaultOgImage: "/opengraph-image",
  defaultOgImageAlt: "NammaBhoomi — Real Estate Platform & Agency Software",
  fallbackPhotoImage: "/images/architecture.jpg",
  businessEmail: BUSINESS_EMAIL,
  socialLinks: SOCIAL_LINKS,
  primaryMarket: "Karnataka",
  secondaryMarket: "India",
} as const;

export const SOCIAL_PROFILE_SLOTS = [
  { key: "instagram", label: "Instagram", envVar: "NEXT_PUBLIC_INSTAGRAM_URL" },
  { key: "facebook", label: "Facebook", envVar: "NEXT_PUBLIC_FACEBOOK_URL" },
  { key: "linkedin", label: "LinkedIn", envVar: "NEXT_PUBLIC_LINKEDIN_URL" },
  { key: "youtube", label: "YouTube", envVar: "NEXT_PUBLIC_YOUTUBE_URL" },
  { key: "x", label: "X", envVar: "NEXT_PUBLIC_X_URL" },
] as const;
