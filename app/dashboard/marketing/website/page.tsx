import type { Metadata } from "next";
import { DashboardRouteShell } from "@/components/dashboard/dashboard-route-shell";
import { WebsiteStudio } from "@/components/dashboard/marketing/WebsiteStudio";
import { agencySlug } from "@/lib/agency-slug";
import {
  getPublicAgencyProperties,
  getPublicAgencyServices,
  getPublicAgencyTeam,
} from "@/lib/agency-website/data";
import { loadAgencyWebsiteConfig } from "@/lib/agency-website/storage";
import { requireAgencyUser } from "@/lib/auth";
import type { PublicAgencyProfile } from "@/lib/public-agency";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Agency Website Builder | Marketing | NammaBhoomi",
  robots: { index: false, follow: false },
};

export default async function AgencyWebsiteBuilderPage() {
  const user = await requireAgencyUser("/dashboard/marketing/website");
  const agencyId = user.agency_id!;

  const admin = createSupabaseAdminClient();
  const { data: row } = await admin
    .from("agencies")
    .select(
      "id,name,public_catalog_slug,status,is_active,features,contact_name,contact_email,phone,whatsapp,logo_url,address,city,state,postal_code,website,working_hours,service_areas,description,rera_agent_number,rera_verified,lat,lng,approved_at,created_at",
    )
    .eq("id", agencyId)
    .maybeSingle();

  const featuresObj =
    row?.features && typeof row.features === "object" && !Array.isArray(row.features)
      ? (row.features as Record<string, unknown>)
      : {};

  const websiteConfig = await loadAgencyWebsiteConfig(
    agencyId,
    {
      name: row?.name || user.agency_name || "Real Estate Agency",
      description: row?.description || "",
      city: row?.city || "",
      state: row?.state || "",
    },
    featuresObj,
  );

  const agencyProfile: PublicAgencyProfile = {
    id: agencyId,
    name: row?.name || user.agency_name || "Real Estate Agency",
    public_catalog_slug: (row?.public_catalog_slug || "").trim() || agencySlug(row?.name || user.agency_name || agencyId),
    status: row?.status || "approved",
    is_active: row?.is_active !== false,
    contact_name: row?.contact_name || "",
    contact_email: row?.contact_email || "",
    phone: row?.phone || "",
    whatsapp: row?.whatsapp || "",
    logo_url: row?.logo_url || "",
    address: row?.address || "",
    city: row?.city || "",
    state: row?.state || "",
    postal_code: row?.postal_code || "",
    website: row?.website || "",
    working_hours: row?.working_hours || "",
    service_areas: row?.service_areas || "",
    description: row?.description || "",
    rera_agent_number: row?.rera_verified ? row.rera_agent_number || "" : "",
    rera_verified: Boolean(row?.rera_verified),
    lat: typeof row?.lat === "number" ? row.lat : null,
    lng: typeof row?.lng === "number" ? row.lng : null,
    approved_at: row?.approved_at || null,
    created_at: row?.created_at || null,
    websiteConfig,
    card_title: websiteConfig.heroHeadline,
    card_tagline: websiteConfig.heroDescription,
    card_color: websiteConfig.primaryColor,
    card_accent: websiteConfig.accentColor,
    card_font: websiteConfig.typography === "editorial" ? "elegant" : websiteConfig.typography,
  };

  const [listings, team, services] = await Promise.all([
    getPublicAgencyProperties({
      agencyId,
      agencyName: agencyProfile.name,
      limit: 50,
    }),
    getPublicAgencyTeam(agencyId),
    getPublicAgencyServices(agencyId),
  ]);

  return (
    <DashboardRouteShell user={user} currentPath="/dashboard/marketing/website">
      <WebsiteStudio
        agency={agencyProfile}
        initialConfig={websiteConfig}
        listings={listings}
        team={team}
        services={services}
        canEdit={user.role === "agency_admin"}
      />
    </DashboardRouteShell>
  );
}
