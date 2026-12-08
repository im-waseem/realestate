import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { agencySlug } from "@/lib/agency-slug";

const publicFields = "id,name,public_catalog_slug,phone,whatsapp,logo_url,address,city,state,website,working_hours,service_areas,description,rera_agent_number,rera_verified,lat,lng,card_title,card_tagline,card_color,card_accent,card_font";
const basicPublicFields = "id,name,phone,whatsapp,logo_url,address,lat,lng";

export async function publicAgencyByIdOrSlug(key: string) {
  const admin = createSupabaseAdminClient();
  const { data: byId } = await admin.from("agencies").select(publicFields).eq("id", key).in("status", ["approved", "active"]).maybeSingle();
  if (byId) return byId;
  const { data: agencies } = await admin.from("agencies").select(publicFields).in("status", ["approved", "active"]).order("name").limit(1000);
  const slugMatch = agencies?.find(agency => agency.public_catalog_slug === key.toLowerCase())
    || agencies?.find(agency => agencySlug(agency.name) === key.toLowerCase());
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
    card_title: "",
    card_tagline: "",
    card_color: "#173b30",
    card_accent: "#b8d9bd",
    card_font: "modern",
  };
  const { data: legacyById } = await admin.from("agencies").select(basicPublicFields).eq("id", key).in("status", ["approved", "active"]).maybeSingle();
  if (legacyById) return { ...legacyById, public_catalog_slug: agencySlug(legacyById.name), ...fallbackMeta };
  const { data: legacyAgencies } = await admin.from("agencies").select(basicPublicFields).in("status", ["approved", "active"]).order("name").limit(1000);
  const legacyMatch = legacyAgencies?.find(agency => agencySlug(agency.name) === key.toLowerCase());
  return legacyMatch ? { ...legacyMatch, public_catalog_slug: agencySlug(legacyMatch.name), ...fallbackMeta } : null;
}
