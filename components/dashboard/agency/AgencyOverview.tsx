import { Suspense } from "react";
import type { User } from "@/lib/db";
import { hasAgencyFeature } from "@/lib/features";
import { PageHeader } from "../PageHeader";
import { QuickActions, type QuickActionItem } from "../shared/QuickActions";
import {
  KpiGridSkeleton,
  PipelineSkeleton,
  RecentEnquiriesSkeleton,
  RecentPropertiesSkeleton,
} from "../shared/Skeleton";
import { AgencyMetricsSection } from "./AgencyMetricsSection";
import { RecentEnquiries } from "./RecentEnquiries";
import { RecentProperties } from "./RecentProperties";
import styles from "../shared/DashboardPrimitives.module.css";

export function AgencyOverview({
  user,
  agencyName,
}: {
  user: User;
  agencyName?: string;
}) {
  const isAgent = user.role === "agent";
  const aiEnabled = hasAgencyFeature(user, "ai_agents");

  const quickActions: QuickActionItem[] = isAgent
    ? [
        { label: "Add Enquiry", href: "/dashboard/leads/new", icon: "plus", primary: true },
        { label: "My Properties", href: "#inventory", icon: "home" },
        { label: "My Enquiries", href: "#leads", icon: "leads" },
        ...(aiEnabled ? [{ label: "AI Studio", href: "/dashboard/ai", icon: "sparkles" as const }] : []),
      ]
    : [
        { label: "Add Property", href: "/dashboard/properties/new", icon: "plus", primary: true },
        { label: "Add Enquiry", href: "/dashboard/leads/new", icon: "leads" },
        { label: "Invite Agent", href: "#team", icon: "userPlus" },
        { label: "View Properties", href: "#inventory", icon: "home" },
        ...(aiEnabled ? [{ label: "AI Studio", href: "/dashboard/ai", icon: "sparkles" as const }] : []),
      ];

  return (
    <div style={{ display: "grid", gap: 20 }}>
      {/* Priority 1: Immediate Welcome & Quick Actions */}
      <PageHeader
        eyebrow={isAgent ? "Agent Workspace" : "Agency Workspace"}
        badge={agencyName}
        title={isAgent ? `Welcome back, ${user.name}` : `Good morning, ${user.name}`}
        subtitle={isAgent ? "Here's your work overview." : "Here's what's happening with your agency."}
        actions={<QuickActions items={quickActions} />}
      />

      {/* Priority 2: Main KPI Cards, Enquiry Pipeline & Business Summary */}
      <Suspense
        fallback={
          <>
            <KpiGridSkeleton count={4} />
            <PipelineSkeleton />
          </>
        }
      >
        <AgencyMetricsSection user={user} />
      </Suspense>

      {/* Priority 3: Secondary Operational Lists (independent Suspense boundaries) */}
      <div className={styles.twoColGrid}>
        <Suspense fallback={<RecentEnquiriesSkeleton rows={5} />}>
          <RecentEnquiries user={user} />
        </Suspense>

        <Suspense fallback={<RecentPropertiesSkeleton rows={5} />}>
          <RecentProperties agencyId={user.agency_id || ""} isAgent={isAgent} />
        </Suspense>
      </div>
    </div>
  );
}
