import { createSupabaseServerClient } from "@/lib/supabase/server";
import { StatCard } from "../shared/StatCard";
import styles from "../shared/DashboardPrimitives.module.css";

export async function PlatformMetrics() {
  const supabase = await createSupabaseServerClient();

  const [summaryResult, activeAgenciesResult] = await Promise.all([
    supabase.rpc("realty_dashboard_summary", {}),
    supabase
      .from("agencies")
      .select("id", { count: "exact", head: true })
      .eq("status", "approved")
      .eq("is_active", true),
  ]);

  const summary = summaryResult.data?.[0];
  let totalAgencies = summary?.agency_total ?? 0;
  let pendingApprovals = summary?.pending_agencies ?? 0;
  let totalProperties = summary?.property_total ?? 0;

  if (!summary) {
    const [allAgenciesRes, pendingRes, propsRes] = await Promise.all([
      supabase.from("agencies").select("id", { count: "exact", head: true }),
      supabase.from("agencies").select("id", { count: "exact", head: true }).eq("status", "pending"),
      supabase.from("properties").select("id", { count: "exact", head: true }),
    ]);
    totalAgencies = allAgenciesRes.count ?? 0;
    pendingApprovals = pendingRes.count ?? 0;
    totalProperties = propsRes.count ?? 0;
  }

  const activeAgencies = activeAgenciesResult.count ?? 0;

  return (
    <section className={styles.kpiGrid} aria-label="Platform summary metrics">
      <StatCard
        label="Total Agencies"
        value={totalAgencies}
        description="Registered agency workspaces"
        icon="agencies"
      />
      <StatCard
        label="Pending Approvals"
        value={pendingApprovals}
        description={pendingApprovals > 0 ? "Awaiting admin review" : "All applications reviewed"}
        icon="clock"
      />
      <StatCard
        label="Active Agencies"
        value={activeAgencies}
        description="Approved and currently active"
        icon="shield"
      />
      <StatCard
        label="Total Properties"
        value={totalProperties}
        description="Listings across all agencies"
        icon="home"
      />
    </section>
  );
}
