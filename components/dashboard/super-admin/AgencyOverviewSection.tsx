import { createSupabaseServerClient } from "@/lib/supabase/server";
import { AgencyOverviewTable, type AgencyOverviewRow } from "./AgencyOverviewTable";

export async function AgencyOverviewSection() {
  const supabase = await createSupabaseServerClient();

  const [agenciesResult, propertiesResult] = await Promise.all([
    supabase
      .from("agencies")
      .select("id,name,status,is_active,rera_verified,created_at")
      .order("created_at", { ascending: false }),
    supabase.from("properties").select("agency_id").limit(10000),
  ]);

  const countsByAgency = new Map<string, number>();
  for (const row of propertiesResult.data ?? []) {
    if (row.agency_id) {
      countsByAgency.set(row.agency_id, (countsByAgency.get(row.agency_id) ?? 0) + 1);
    }
  }

  const rows: AgencyOverviewRow[] = (agenciesResult.data ?? []).map((agency) => ({
    id: agency.id,
    name: agency.name,
    status: agency.status,
    is_active: agency.is_active,
    rera_verified: Boolean(agency.rera_verified),
    property_count: countsByAgency.get(agency.id) ?? 0,
    created_at: agency.created_at,
  }));

  return <AgencyOverviewTable agencies={rows} />;
}
