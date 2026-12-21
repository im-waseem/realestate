import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { agencySlug } from "@/lib/agency-slug";
import { loadAgencyWebsiteConfig } from "@/lib/agency-website/storage";
import type { AgencyWebsiteConfig } from "@/lib/agency-website/types";

const PUBLIC_AGENCY_COLUMNS =
  "id,name,public_catalog_slug,status,is_active,features,contact_name,contact_email,phone,whatsapp,logo_url,address,city,state,postal_code,website,working_hours,service_areas,description,rera_agent_number,rera_verified,lat,lng,approved_at,created_at";

export interface PublicAgencyProfile {
  id: string;
  name: string;
  public_catalog_slug: string;
  status: string;
  is_active: boolean;
  contact_name: string;
  contact_email: string;
  phone: string;
  whatsapp: string;
  logo_url: string;
  address: string;
  city: string;
  state: string;
  postal_code: string;
  website: string;
  working_hours: string;
  service_areas: string;
  description: string;
  rera_agent_number: string;
  rera_verified: boolean;
  lat: number | null;
  lng: number | null;
  approved_at: string | null;
  created_at: string | null;
  websiteConfig: AgencyWebsiteConfig;
  // Derived compatibility fields for legacy components without relying on dropped card_* DB columns
  card_title: string;
  card_tagline: string;
  card_color: string;
  card_accent: string;
  card_font: string;
}

type RawAgencyRow = {
  id: string;
  name: string;
  public_catalog_slug?: string | null;
  status?: string | null;
  is_active?: boolean | null;
  features?: Record<string, unknown> | null;
  contact_name?: string | null;
  contact_email?: string | null;
  phone?: string | null;
  whatsapp?: string | null;
  logo_url?: string | null;
  address?: string | null;
  city?: string | null;
  state?: string | null;
  postal_code?: string | null;
  website?: string | null;
  working_hours?: string | null;
  service_areas?: string | null;
  description?: string | null;
  rera_agent_number?: string | null;
  rera_verified?: boolean | null;
  lat?: number | null;
  lng?: number | null;
  approved_at?: string | null;
  created_at?: string | null;
};

async function sanitizeAgency(row: RawAgencyRow): Promise<PublicAgencyProfile | null> {
  if (!row || row.is_active === false) return null;
  const status = String(row.status || "").toLowerCase();
  if (status && status !== "approved" && status !== "active") return null;

  const featuresObj =
    row.features && typeof row.features === "object" && !Array.isArray(row.features)
      ? row.features
      : {};

  const websiteConfig = await loadAgencyWebsiteConfig(
    row.id,
    {
      name: row.name || "",
      description: row.description || "",
      city: row.city || "",
      state: row.state || "",
    },
    featuresObj,
  );

  const resolvedSlug = (row.public_catalog_slug || "").trim() || agencySlug(row.name || "");

  return {
    id: row.id,
    name: row.name || "",
    public_catalog_slug: resolvedSlug,
    status: row.status || "approved",
    is_active: true,
    contact_name: row.contact_name || "",
    contact_email: row.contact_email || "",
    phone: row.phone || "",
    whatsapp: row.whatsapp || "",
    logo_url: row.logo_url || "",
    address: row.address || "",
    city: row.city || "",
    state: row.state || "",
    postal_code: row.postal_code || "",
    website: row.website || "",
    working_hours: row.working_hours || "",
    service_areas: row.service_areas || "",
    description: row.description || "",
    rera_agent_number: row.rera_verified ? row.rera_agent_number || "" : "",
    rera_verified: Boolean(row.rera_verified),
    lat: typeof row.lat === "number" ? row.lat : null,
    lng: typeof row.lng === "number" ? row.lng : null,
    approved_at: row.approved_at || null,
    created_at: row.created_at || null,
    websiteConfig,
    card_title: websiteConfig.heroHeadline || row.name || "",
    card_tagline: websiteConfig.heroDescription || row.description || "",
    card_color: websiteConfig.primaryColor,
    card_accent: websiteConfig.accentColor,
    card_font: websiteConfig.typography === "editorial" ? "elegant" : websiteConfig.typography,
  };
}

/**
 * Resolves a publicly visible, approved & active agency by ID or catalog slug
 * using only real database columns and multi-tenant isolation guards.
 */
export async function publicAgencyByIdOrSlug(key: string): Promise<PublicAgencyProfile | null> {
  const normalizedKey = String(key || "").trim();
  if (!normalizedKey) return null;

  const admin = createSupabaseAdminClient();

  const { data: byId } = await admin
    .from("agencies")
    .select(PUBLIC_AGENCY_COLUMNS)
    .eq("id", normalizedKey)
    .in("status", ["approved", "active"])
    .maybeSingle();

  if (byId) {
    return sanitizeAgency(byId as unknown as RawAgencyRow);
  }

  const lower = normalizedKey.toLowerCase();
  const { data: bySlug } = await admin
    .from("agencies")
    .select(PUBLIC_AGENCY_COLUMNS)
    .eq("public_catalog_slug", lower)
    .in("status", ["approved", "active"])
    .maybeSingle();

  if (bySlug) {
    return sanitizeAgency(bySlug as unknown as RawAgencyRow);
  }

  const { data: agencies } = await admin
    .from("agencies")
    .select(PUBLIC_AGENCY_COLUMNS)
    .in("status", ["approved", "active"])
    .order("name")
    .limit(1000);

  const match = (agencies || []).find((agency) => {
    const row = agency as unknown as RawAgencyRow;
    return (
      row.is_active !== false &&
      ((row.public_catalog_slug || "").toLowerCase() === lower || agencySlug(row.name || "") === lower)
    );
  });

  return match ? sanitizeAgency(match as unknown as RawAgencyRow) : null;
}
