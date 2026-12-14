import { Suspense } from "react";
import { PageHeader } from "../PageHeader";
import { QuickActions, type QuickActionItem } from "../shared/QuickActions";
import { KpiGridSkeleton, RecentEnquiriesSkeleton } from "../shared/Skeleton";
import { PlatformMetrics } from "./PlatformMetrics";
import { PendingApprovals } from "./PendingApprovals";
import { AgencyOverviewSection } from "./AgencyOverviewSection";
import { PlatformActivityCard } from "./PlatformActivityCard";
import styles from "../shared/DashboardPrimitives.module.css";

export function PlatformOverview() {
  const quickActions: QuickActionItem[] = [
    { label: "Review Approvals", href: "/dashboard/admin/agencies", icon: "shield", primary: true },
    { label: "Manage Agencies", href: "#agencies", icon: "agencies" },
    { label: "View Properties", href: "#inventory", icon: "home" },
    { label: "Analytics", href: "#analytics", icon: "chart" },
  ];

  return (
    <div style={{ display: "grid", gap: 20 }}>
      {/* Priority 1: Immediate Welcome & Quick Actions */}
      <PageHeader
        eyebrow="Platform Administration"
        badge="NammaBhoomi Super Admin"
        title="Platform Overview"
        subtitle="Manage and monitor NammaBhoomi."
        actions={<QuickActions items={quickActions} />}
      />

      {/* Priority 2: Platform KPIs & Pending Agency Approvals */}
      <Suspense fallback={<KpiGridSkeleton count={4} />}>
        <PlatformMetrics />
      </Suspense>

      <Suspense fallback={<RecentEnquiriesSkeleton rows={3} />}>
        <PendingApprovals />
      </Suspense>

      {/* Priority 3: Agency Overview Table & Recent Platform Activity */}
      <div className={styles.twoColGrid}>
        <Suspense fallback={<RecentEnquiriesSkeleton rows={6} />}>
          <AgencyOverviewSection />
        </Suspense>

        <Suspense fallback={<RecentEnquiriesSkeleton rows={5} />}>
          <PlatformActivityCard />
        </Suspense>
      </div>
    </div>
  );
}
