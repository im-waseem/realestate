import type { ReactNode } from "react";
import shellStyles from "@/components/dashboard/AppShell.module.css";
import primStyles from "@/components/dashboard/shared/DashboardPrimitives.module.css";

export function DashboardShellSkeleton({
  label = "Loading dashboard",
  children,
}: {
  label?: string;
  children: ReactNode;
}) {
  return (
    <div className={shellStyles.nbDashboardTheme} aria-busy="true" aria-label={label}>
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

        <main className={shellStyles.contentArea}>{children}</main>
      </div>
    </div>
  );
}
