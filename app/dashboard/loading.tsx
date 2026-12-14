import shellStyles from "@/components/dashboard/AppShell.module.css";
import {
  KpiGridSkeleton,
  PipelineSkeleton,
  RecentEnquiriesSkeleton,
  RecentPropertiesSkeleton,
} from "@/components/dashboard/shared/Skeleton";
import primStyles from "@/components/dashboard/shared/DashboardPrimitives.module.css";

export default function DashboardLoading() {
  return (
    <div className={shellStyles.nbDashboardTheme} aria-busy="true" aria-label="Loading dashboard">
      <aside className={shellStyles.sidebar} aria-hidden="true">
        <div className={shellStyles.sidebarHeader}>
          <div className={primStyles.skeletonBlock} style={{ width: 170, height: 34, borderRadius: 10 }} />
        </div>
        <div style={{ display: "grid", gap: 8, marginTop: 8 }}>
          {Array.from({ length: 7 }).map((_, index) => (
            <div key={index} className={primStyles.skeletonBlock} style={{ height: 38, borderRadius: 11 }} />
          ))}
        </div>
      </aside>

      <div className={shellStyles.mainColumn}>
        <header className={shellStyles.topbar} aria-hidden="true">
          <div className={primStyles.skeletonBlock} style={{ width: 220, height: 22, borderRadius: 999 }} />
          <div className={primStyles.skeletonBlock} style={{ width: 140, height: 34, borderRadius: 999 }} />
        </header>

        <main className={shellStyles.contentArea}>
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
        </main>
      </div>
    </div>
  );
}
