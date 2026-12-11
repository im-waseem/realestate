import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { agencySlug } from "@/lib/agency-slug";

const publicFields = "id,name,public_catalog_slug,is_active,phone,whatsapp,logo_url,address,city,state,website,working_hours,service_areas,description,rera_agent_number,rera_verified,lat,lng,card_title,card_tagline,card_color,card_accent,card_font,approved_at,created_at";
const basicPublicFields = "id,name,phone,whatsapp,logo_url,address,lat,lng";

export async function publicAgencyByIdOrSlug(key: string) {
  const admin = createSupabaseAdminClient();
  const { data: byId } = await admin.from("agencies").select(publicFields).eq("id", key).in("status", ["approved", "active"]).maybeSingle();
  if (byId) return byId.is_active === false ? null : byId;
  const { data: agencies } = await admin.from("agencies").select(publicFields).in("status", ["approved", "active"]).order("name").limit(1000);
  const activeAgencies = agencies?.filter((agency) => agency.is_active !== false);
  const slugMatch = activeAgencies?.find(agency => agency.public_catalog_slug === key.toLowerCase())
    || activeAgencies?.find(agency => agencySlug(agency.name) === key.toLowerCase());
  if (slugMatch) return slugMatch;

  const fallbackMeta = {
    city: "",
    state: "",
    website: "",
    working_hours: "",
    service_areas: "",
    description: "",
    rera_agent_number: "",
    rera_verified: false,
    is_active: true,
    card_title: "",
    card_tagline: "",
    card_color: "#173b30",
    card_accent: "#b8d9bd",
    card_font: "modern",
    approved_at: null as string | null,
    created_at: undefined as string | undefined,
  };
  const { data: legacyById } = await admin.from("agencies").select(basicPublicFields).eq("id", key).in("status", ["approved", "active"]).maybeSingle();
  if (legacyById) return { ...legacyById, public_catalog_slug: agencySlug(legacyById.name), ...fallbackMeta };
  const { data: legacyAgencies } = await admin.from("agencies").select(basicPublicFields).in("status", ["approved", "active"]).order("name").limit(1000);
  const legacyMatch = legacyAgencies?.find(agency => agencySlug(agency.name) === key.toLowerCase());
  return legacyMatch ? { ...legacyMatch, public_catalog_slug: agencySlug(legacyMatch.name), ...fallbackMeta } : null;
}
