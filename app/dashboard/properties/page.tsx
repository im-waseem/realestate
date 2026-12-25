import type { Metadata } from "next";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import { DashboardRouteShell } from "@/components/dashboard/dashboard-route-shell";
import {
  PropertiesWorkspace,
  PropertiesWorkspaceSkeleton,
  type AgencyPropertyRow,
} from "@/components/dashboard/properties-workspace";
import { agencySlug } from "@/lib/agency-slug";
import { isGlobalAiEnabled } from "@/lib/ai/access";
import { requireUser } from "@/lib/auth";
import type { Property } from "@/lib/db";
import { supabaseData } from "@/lib/supabase/results";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { isGlobalWhatsAppEnabled } from "@/lib/whatsapp/onboarding";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Properties | NammaBhoomi" };

const PROPERTY_WORKSPACE_COLUMNS =
  "id,agency_id,title,intent,property_category,transaction_type,type,price,area,beds,baths,locality,city,address,owner_name,owner_phone,owner_email,lat,lng,amenities,images,status,publicly_visible,featured,floor_number,total_floors,car_parking,two_wheeler_parking,furnishing,age_years,security_deposit,maintenance_fee,available_from,created_at";

async function AgencyPropertiesContent({
  agencyId,
  agencyName,
  agencySlugValue,
}: {
  agencyId: string;
  agencyName: string;
  agencySlugValue: string;
}) {
  const supabase = await createSupabaseServerClient();
  const [propertyResult, leadResult] = await Promise.all([
    supabase
      .from("properties")
      .select(PROPERTY_WORKSPACE_COLUMNS)
      .eq("agency_id", agencyId)
      .order("created_at", { ascending: false }),
    supabase
      .from("leads")
      .select("property_id")
      .eq("agency_id", agencyId)
      .not("property_id", "is", null),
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

  return (
    <PropertiesWorkspace
      properties={properties}
      agencyName={agencyName}
      agencySlug={agencySlugValue}
    />
  );
}

export default async function AgencyProperties() {
  const [user, globalWhatsAppEnabled, globalAiEnabled] = await Promise.all([
    requireUser(),
    isGlobalWhatsAppEnabled(),
    isGlobalAiEnabled(),
  ]);
  if (user.role === "super_admin" || !user.agency_id) notFound();

  const resolvedName = user.agency_name || "Your Agency";
  const resolvedSlug = (user.agency_slug || "").trim() || agencySlug(resolvedName);

  return (
    <DashboardRouteShell
      user={user}
      title="Properties"
      currentPath="/dashboard/properties"
      globalWhatsAppEnabled={globalWhatsAppEnabled}
      globalAiEnabled={globalAiEnabled}
    >
      <Suspense fallback={<PropertiesWorkspaceSkeleton />}>
        <AgencyPropertiesContent
          agencyId={user.agency_id}
          agencyName={resolvedName}
          agencySlugValue={resolvedSlug}
        />
      </Suspense>
    </DashboardRouteShell>
  );
}
