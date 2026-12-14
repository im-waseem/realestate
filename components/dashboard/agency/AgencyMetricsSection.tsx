import type { OverviewPipelineCounts } from "@/lib/data/agency-overview";
import type { User } from "@/lib/db";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { StatCard } from "../shared/StatCard";
import { EnquiryPipeline } from "../shared/EnquiryPipeline";
import { BusinessSummary } from "./BusinessSummary";
import styles from "../shared/DashboardPrimitives.module.css";

function buildPipelineFromStatuses(statuses: { status: string }[]): {
  pipeline: OverviewPipelineCounts;
  openCount: number;
  visitCount: number;
} {
  const pipeline: OverviewPipelineCounts = {
    new: 0,
    contacted: 0,
    visit_scheduled: 0,
    negotiating: 0,
    closed: 0,
    lost: 0,
  };
  let openCount = 0;

  for (const row of statuses) {
    if (row.status === "new") pipeline.new += 1;
    else if (row.status === "contacted") pipeline.contacted += 1;
    else if (row.status === "visit" || row.status === "visit scheduled") pipeline.visit_scheduled += 1;
    else if (row.status === "negotiating") pipeline.negotiating += 1;
    else if (row.status === "closed") pipeline.closed += 1;
    else if (row.status === "lost") pipeline.lost += 1;

    if (row.status !== "closed" && row.status !== "lost") openCount += 1;
  }

  return { pipeline, openCount, visitCount: pipeline.visit_scheduled };
}

export async function AgencyMetricsSection({ user }: { user: User }) {
  const agencyId = user.agency_id || "";
  const isAgent = user.role === "agent";
  const supabase = await createSupabaseServerClient();

  if (isAgent) {
    const [summaryResult, agentLeadsResult, agentDealsResult] = await Promise.all([
      supabase.rpc("realty_dashboard_summary", {}),
      supabase
        .from("leads")
        .select("status")
        .eq("agency_id", agencyId)
        .eq("assigned_to", user.id)
        .limit(2000),
      supabase
        .from("property_deals")
        .select("status")
        .eq("agency_id", agencyId)
        .eq("created_by", user.id)
        .limit(1000),
    ]);

    const summary = summaryResult.data?.[0];
    let totalProps = summary?.property_total ?? 0;
    let publishedProps = summary?.published ?? 0;
    if (!summary) {
      const { data: propRows } = await supabase
        .from("properties")
        .select("status")
        .eq("agency_id", agencyId)
        .limit(2000);
      totalProps = propRows?.length ?? 0;
      publishedProps = propRows?.filter((p) => p.status === "published").length ?? 0;
    }

    const { pipeline, openCount, visitCount } = buildPipelineFromStatuses(agentLeadsResult.data ?? []);
    const deals = agentDealsResult.data ?? [];
    const closedDeals = deals.filter((d) => d.status === "closed").length;

    return (
      <>
        <section className={styles.kpiGrid} aria-label="Your work metrics">
          <StatCard
            label="My Properties"
            value={totalProps}
            description={`${publishedProps} published in agency`}
            icon="home"
          />
          <StatCard
            label="My Active Enquiries"
            value={openCount}
            description="Open enquiries assigned to you"
            icon="leads"
          />
          <StatCard
            label="Upcoming Site Visits"
            value={visitCount}
            description="Enquiries in visit stage"
            icon="calendar"
          />
          <StatCard
            label="My Deals"
            value={deals.length}
            description={`${closedDeals} closed`}
            icon="orders"
          />
        </section>

        <EnquiryPipeline
          pipeline={pipeline}
          title="My enquiry pipeline"
          subtitle="Stages for enquiries assigned to you"
        />
      </>
    );
  }

  // Agency Admin: single fast RPC call (target_days = 0 for all-time totals & business summary)
  const rpcResult = await supabase.rpc("realty_agency_overview_metrics", { target_days: 0 });
  const rpc = rpcResult.data as {
    authorized?: boolean;
    total_properties?: number;
    published_properties?: number;
    pending_properties?: number;
    open_enquiries?: number;
    total_enquiries?: number;
    team_count?: number;
    closed_deals_in_period?: number;
    commission_earned_total?: number;
    commission_received_total?: number;
    commission_pending_total?: number;
    pipeline?: OverviewPipelineCounts;
  } | null;

  let totalProperties = rpc?.total_properties ?? 0;
  let publishedProperties = rpc?.published_properties ?? 0;
  let pendingProperties = rpc?.pending_properties ?? 0;
  let openEnquiries = rpc?.open_enquiries ?? 0;
  let totalEnquiries = rpc?.total_enquiries ?? 0;
  let teamCount = rpc?.team_count ?? 0;
  let pipeline: OverviewPipelineCounts = rpc?.pipeline ?? {
    new: 0,
    contacted: 0,
    visit_scheduled: 0,
    negotiating: 0,
    closed: 0,
    lost: 0,
  };
  let dealsClosed = rpc?.closed_deals_in_period ?? 0;
  let commissionEarned = Number(rpc?.commission_earned_total ?? 0);
  let commissionReceived = Number(rpc?.commission_received_total ?? 0);
  let commissionPending = Number(rpc?.commission_pending_total ?? 0);

  if (rpcResult.error || !rpc || rpc.authorized === false || !rpc.pipeline) {
    const [summaryResult, leadsResult, dealsResult] = await Promise.all([
      supabase.rpc("realty_dashboard_summary", {}),
      supabase.from("leads").select("status").eq("agency_id", agencyId).limit(5000),
      supabase
        .from("property_deals")
        .select("status,commission_amount,commission_paid")
        .eq("agency_id", agencyId)
        .limit(2000),
    ]);
    const summary = summaryResult.data?.[0];
    totalProperties = summary?.property_total ?? 0;
    publishedProperties = summary?.published ?? 0;
    pendingProperties = summary?.pending ?? 0;
    teamCount = summary?.team_count ?? 0;

    const built = buildPipelineFromStatuses(leadsResult.data ?? []);
    pipeline = built.pipeline;
    openEnquiries = built.openCount;
    totalEnquiries = leadsResult.data?.length ?? 0;

    const dealRows = dealsResult.data ?? [];
    dealsClosed = 0;
    commissionEarned = 0;
    commissionReceived = 0;
    commissionPending = 0;
    for (const deal of dealRows) {
      const amount = Number(deal.commission_amount || 0);
      const paid = Number(deal.commission_paid || 0);
      if (deal.status === "closed") {
        dealsClosed += 1;
        commissionEarned += amount;
      }
      if (deal.status !== "cancelled") {
        commissionReceived += paid;
        commissionPending += Math.max(0, amount - paid);
      }
    }
  }

  return (
    <>
      <section className={styles.kpiGrid} aria-label="Agency summary metrics">
        <StatCard
          label="Total Properties"
          value={totalProperties}
          description={pendingProperties ? `${pendingProperties} pending review` : "All agency listings"}
          icon="home"
        />
        <StatCard
          label="Published Properties"
          value={publishedProperties}
          description="Live and visible listings"
          icon="check"
        />
        <StatCard
          label="Active Enquiries"
          value={openEnquiries}
          description={`${totalEnquiries} total enquiries`}
          icon="leads"
        />
        <StatCard
          label="Team Members"
          value={teamCount}
          description="Active admins and agents"
          icon="team"
        />
      </section>

      <EnquiryPipeline
        pipeline={pipeline}
        title="Enquiry pipeline"
        subtitle={`${totalEnquiries} total enquiries across all stages`}
      />

      <BusinessSummary
        dealsClosed={dealsClosed}
        commissionEarned={commissionEarned}
        commissionReceived={commissionReceived}
        commissionPending={commissionPending}
      />
    </>
  );
}
