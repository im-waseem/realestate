import { DashboardShellSkeleton } from "@/components/dashboard/shared/DashboardShellSkeleton";
import {
  KpiGridSkeleton,
  PipelineSkeleton,
  RecentEnquiriesSkeleton,
  RecentPropertiesSkeleton,
} from "@/components/dashboard/shared/Skeleton";
import primStyles from "@/components/dashboard/shared/DashboardPrimitives.module.css";

export default function DashboardLoading() {
  return (
    <DashboardShellSkeleton label="Loading dashboard">
      <div className={primStyles.welcomeBanner} aria-hidden="true">
        <div style={{ display: "grid", gap: 8, width: "50%" }}>
          <div className={primStyles.skeletonBlock} style={{ width: 140, height: 22, borderRadius: 999 }} />
          <div className={primStyles.skeletonBlock} style={{ width: "80%", height: 32 }} />
          <div className={primStyles.skeletonBlock} style={{ width: "60%", height: 16 }} />
        </div>
        <div style={{ display: "flex", gap: 10 }}>
          <div className={primStyles.skeletonBlock} style={{ width: 132, height: 40, borderRadius: 999 }} />
          <div className={primStyles.skeletonBlock} style={{ width: 120, height: 40, borderRadius: 999 }} />
        </div>
      </div>

      <KpiGridSkeleton count={4} />
      <PipelineSkeleton />

      <div className={primStyles.twoColGrid}>
        <RecentEnquiriesSkeleton rows={5} />
        <RecentPropertiesSkeleton rows={5} />
      </div>
    </DashboardShellSkeleton>
  );
}
