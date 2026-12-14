import styles from "./DashboardPrimitives.module.css";

export function KpiGridSkeleton({ count = 4 }: { count?: number }) {
  return (
    <section className={styles.kpiGrid} aria-hidden="true" aria-label="Loading summary metrics">
      {Array.from({ length: count }).map((_, index) => (
        <article key={index} className={styles.statCard} style={{ minHeight: 132 }}>
          <div className={styles.statTop}>
            <div className={styles.skeletonBlock} style={{ width: "54%", height: 14 }} />
            <div className={styles.skeletonBlock} style={{ width: 34, height: 34, borderRadius: 10 }} />
          </div>
          <div className={styles.skeletonBlock} style={{ width: "38%", height: 34 }} />
          <div className={styles.skeletonBlock} style={{ width: "74%", height: 12 }} />
        </article>
      ))}
    </section>
  );
}

export function PipelineSkeleton() {
  return (
    <article className={styles.card} aria-hidden="true">
      <div className={styles.cardHeader}>
        <div className={styles.cardTitleGroup} style={{ width: "45%" }}>
          <div className={styles.skeletonBlock} style={{ width: 150, height: 20 }} />
          <div className={styles.skeletonBlock} style={{ width: 220, height: 13 }} />
        </div>
      </div>
      <div className={styles.skeletonBlock} style={{ width: "100%", height: 10, borderRadius: 999 }} />
      <div className={styles.pipelineStagesGrid}>
        {Array.from({ length: 5 }).map((_, index) => (
          <div key={index} className={styles.pipelineStageItem} style={{ minHeight: 84 }}>
            <div className={styles.skeletonBlock} style={{ width: "65%", height: 13 }} />
            <div className={styles.skeletonBlock} style={{ width: "35%", height: 24 }} />
            <div className={styles.skeletonBlock} style={{ width: "80%", height: 11 }} />
          </div>
        ))}
      </div>
    </article>
  );
}

export function RecentEnquiriesSkeleton({ rows = 5 }: { rows?: number }) {
  return (
    <article className={styles.card} aria-hidden="true">
      <div className={styles.cardHeader}>
        <div className={styles.cardTitleGroup}>
          <div className={styles.skeletonBlock} style={{ width: 160, height: 20 }} />
          <div className={styles.skeletonBlock} style={{ width: 210, height: 13 }} />
        </div>
      </div>
      <div className={styles.tableWrap}>
        <div style={{ display: "grid", gap: 10, padding: 14 }}>
          {Array.from({ length: rows }).map((_, index) => (
            <div key={index} className={styles.skeletonBlock} style={{ width: "100%", height: 36 }} />
          ))}
        </div>
      </div>
    </article>
  );
}

export function RecentPropertiesSkeleton({ rows = 5 }: { rows?: number }) {
  return (
    <article className={styles.card} aria-hidden="true">
      <div className={styles.cardHeader}>
        <div className={styles.cardTitleGroup}>
          <div className={styles.skeletonBlock} style={{ width: 150, height: 20 }} />
          <div className={styles.skeletonBlock} style={{ width: 180, height: 13 }} />
        </div>
      </div>
      <div className={styles.propertyList}>
        {Array.from({ length: rows }).map((_, index) => (
          <div key={index} className={styles.propertyRow}>
            <div className={styles.skeletonBlock} style={{ width: 52, height: 52, borderRadius: 11 }} />
            <div style={{ flex: 1, display: "grid", gap: 6 }}>
              <div className={styles.skeletonBlock} style={{ width: "62%", height: 15 }} />
              <div className={styles.skeletonBlock} style={{ width: "44%", height: 12 }} />
            </div>
            <div className={styles.skeletonBlock} style={{ width: 72, height: 22, borderRadius: 999 }} />
          </div>
        ))}
      </div>
    </article>
  );
}

export function ChartSkeleton({ height = 220 }: { height?: number }) {
  return (
    <article className={styles.card} aria-hidden="true">
      <div className={styles.skeletonBlock} style={{ width: 180, height: 20 }} />
      <div className={styles.skeletonBlock} style={{ width: "100%", height, borderRadius: 14 }} />
    </article>
  );
}

export function SectionSkeleton() {
  return (
    <div style={{ display: "grid", gap: 16 }} aria-hidden="true">
      <div className={styles.skeletonBlock} style={{ width: 240, height: 28 }} />
      <RecentEnquiriesSkeleton rows={6} />
    </div>
  );
}
