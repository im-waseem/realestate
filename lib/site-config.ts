export const SITE_NAME = "NammaBhoomi";

export const SITE_URL = (
  process.env.NEXT_PUBLIC_SITE_URL || "https://nammabhoomi.in"
).replace(/\/$/, "");

export const BUSINESS_EMAIL =
  process.env.NEXT_PUBLIC_BUSINESS_EMAIL?.trim() || "hello@nammabhoomi.in";

export const SUPPORT_PHONE =
  process.env.NEXT_PUBLIC_SUPPORT_PHONE?.trim() || "";

export const OFFICE_ADDRESS =
  process.env.NEXT_PUBLIC_OFFICE_ADDRESS?.trim() || "";

export const SUPPORT_HOURS =
  process.env.NEXT_PUBLIC_SUPPORT_HOURS?.trim() || "";

export const SOCIAL_LINKS = [
  { label: "LinkedIn", href: process.env.NEXT_PUBLIC_LINKEDIN_URL?.trim() || "" },
  { label: "Instagram", href: process.env.NEXT_PUBLIC_INSTAGRAM_URL?.trim() || "" },
  { label: "Facebook", href: process.env.NEXT_PUBLIC_FACEBOOK_URL?.trim() || "" },
  { label: "YouTube", href: process.env.NEXT_PUBLIC_YOUTUBE_URL?.trim() || "" },
  { label: "X", href: process.env.NEXT_PUBLIC_X_URL?.trim() || "" },
].filter((item) => /^https:\/\//i.test(item.href));

// Editable footer social links (uses env overrides when configured, otherwise safe placeholders you can replace anytime)
export const FOOTER_SOCIAL_LINKS = [
  {
    label: "LinkedIn",
    href: process.env.NEXT_PUBLIC_LINKEDIN_URL?.trim() || "https://www.linkedin.com/company/nammabhoomi",
  },
  {
    label: "Instagram",
    href: process.env.NEXT_PUBLIC_INSTAGRAM_URL?.trim() || "https://www.instagram.com/nammabhoomi",
  },
  {
    label: "Facebook",
    href: process.env.NEXT_PUBLIC_FACEBOOK_URL?.trim() || "https://www.facebook.com/nammabhoomi",
  },
  {
    label: "YouTube",
    href: process.env.NEXT_PUBLIC_YOUTUBE_URL?.trim() || "https://www.youtube.com/@nammabhoomi",
  },
  {
    label: "X",
    href: process.env.NEXT_PUBLIC_X_URL?.trim() || "https://x.com/nammabhoomi",
  },
] as const;

export const LEGAL_VERSION = "2026-12-08";
export const LEGAL_UPDATED_LABEL = "8 December 2026";

export const LEGAL_COUNSEL_REVIEW_NOTE =
  "Prepared for NammaBhoomi based on current platform architecture and Indian regulatory frameworks (including the Digital Personal Data Protection Act, 2023 and applicable RERA requirements). Have this text reviewed and approved by a qualified Indian legal practitioner before formal commercial publication.";

export const CONTACT_CATEGORIES = [
  "Buying a Property",
  "Selling a Property",
  "Listing a Property",
  "Rental Enquiry",
  "Property Loan Assistance",
  "Agent / Broker Partnership",
  "Technical Support",
  "General Enquiry",
  "Other",
] as const;

export const REPORT_REASONS = [
  "Misleading price or details",
  "Already sold or rented",
  "Duplicate listing",
  "Suspicious advance payment request",
  "Unauthorised or fraudulent owner claim",
  "Prohibited or inaccurate location",
  "Other policy concern",
] as const;

export const PRIVACY_REQUEST_TYPES = [
  "Data access request",
  "Correction request",
  "Account deletion request",
  "Privacy complaint",
] as const;

export const PUBLIC_TRUST_PATHS = [
  "/about",
  "/contact",
  "/faq",
  "/privacy-policy",
  "/terms-and-conditions",
  "/disclaimer",
  "/listing-policy",
  "/safety",
  "/cookie-policy",
] as const;
