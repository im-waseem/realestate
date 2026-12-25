import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { DashboardRouteShell } from "@/components/dashboard/dashboard-route-shell";
import {
  PropertiesWorkspace,
  type AgencyPropertyRow,
} from "@/components/dashboard/properties-workspace";
import { agencySlug } from "@/lib/agency-slug";
import { requireUser } from "@/lib/auth";
import type { Property } from "@/lib/db";
import { supabaseData } from "@/lib/supabase/results";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Properties | NammaBhoomi" };

export default async function AgencyProperties() {
  const user = await requireUser();
  if (user.role === "super_admin" || !user.agency_id) notFound();

  const supabase = await createSupabaseServerClient();
  const [propertyResult, leadResult, agencyResult] = await Promise.all([
    supabase
      .from("properties")
      .select(
        "id,agency_id,title,intent,property_category,type,price,area,carpet_area,super_built_up_area,beds,baths,balconies,facing,transaction_type,khata_status,title_document_status,encumbrance_status,rera_status,rera_project_number,rera_exemption_reason,building_approval_status,survey_number,land_use,land_conversion_status,permitted_use,possession_status,road_width_ft,negotiable,postal_code,locality,city,address,owner_name,owner_phone,owner_email,lat,lng,amenities,images,status,publicly_visible,featured,floor_number,total_floors,car_parking,two_wheeler_parking,furnishing,age_years,security_deposit,maintenance_fee,available_from,created_at",
      )
      .eq("agency_id", user.agency_id)
      .order("created_at", { ascending: false }),
    supabase
      .from("leads")
      .select("property_id")
      .eq("agency_id", user.agency_id)
      .not("property_id", "is", null),
    supabase
      .from("agencies")
      .select("name,public_catalog_slug")
      .eq("id", user.agency_id)
      .maybeSingle(),
  ]);

  const leadCounts = new Map<string, number>();
  for (const lead of supabaseData(leadResult.data, leadResult.error, "Unable to load enquiries")) {
    if (lead.property_id) {
      leadCounts.set(lead.property_id, (leadCounts.get(lead.property_id) || 0) + 1);
    }
  }

  const properties: AgencyPropertyRow[] = (
    supabaseData(propertyResult.data, propertyResult.error, "Unable to load properties") as Property[]
  ).map((property) => ({
    ...property,
    lead_count: leadCounts.get(property.id) || 0,
  }));

  const resolvedName = agencyResult.data?.name || user.agency_name || "Your Agency";
  const resolvedSlug =
    (agencyResult.data?.public_catalog_slug || "").trim() || agencySlug(resolvedName);

  return (
    <DashboardRouteShell user={user} title="Properties" currentPath="/dashboard/properties">
      <PropertiesWorkspace
        properties={properties}
        agencyName={resolvedName}
        agencySlug={resolvedSlug}
      />
    </DashboardRouteShell>
  );
}
