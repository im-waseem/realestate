"use client";

import styles from "./SkeletonComponents.module.css";

export function KpiCardSkeleton() {
  return (
    <article className={styles.kpiCard}>
      <div className={styles.kpiTop}>
        <div className={`${styles.skeleton} ${styles.skeletonText}`} aria-hidden="true" />
      </div>
      <div className={styles.kpiValueRow}>
        <div className={`${styles.skeleton} ${styles.skeletonValue}`} aria-hidden="true" />
        <div className={`${styles.skeleton} ${styles.skeletonBadge}`} aria-hidden="true" />
      </div>
      <div className={`${styles.skeleton} ${styles.skeletonSub}`} aria-hidden="true" />
      <div className={`${styles.skeleton} ${styles.sparkline}`} aria-hidden="true" />
    </article>
  );
}

export function MetricCardSkeleton() {
  return (
    <article className={styles.metricCard}>
      <div className={styles.metricLabel}>
        <div className={`${styles.skeleton} ${styles.metricIcon}`} aria-hidden="true" />
        <div className={`${styles.skeleton} ${styles.skeletonText}`} aria-hidden="true" />
      </div>
      <div className={`${styles.skeleton} ${styles.metricValue}`} aria-hidden="true" />
      <div className={`${styles.skeleton} ${styles.metricDetail}`} aria-hidden="true" />
    </article>
  );
}

export function ChartSkeleton({ height = 220 }: { height?: number }) {
  return (
    <div className={styles.chartSkeleton} style={{ height }} aria-hidden="true">
      <div className={styles.chartSvgPlaceholder} />
    </div>
  );
}

export function DonutChartSkeleton() {
  return (
    <div className={styles.donutSkeleton} aria-hidden="true">
      <div className={styles.donutPlaceholder} />
      <div className={styles.pipelineList}>
        {[1, 2, 3, 4, 5, 6].map((i) => (
          <div key={i} className={styles.pipelineRowSkeleton}>
            <div className={`${styles.skeleton} ${styles.pipelineDot}`} />
            <div className={`${styles.skeleton} ${styles.skeletonText}`} />
            <div className={`${styles.skeleton} ${styles.skeletonBadge}`} />
          </div>
        ))}
      </div>
    </div>
  );
}

export function TableSkeleton({ rows = 5, columns = 7 }: { rows?: number; columns?: number }) {
  return (
    <div className={styles.tableScroller} aria-hidden="true">
      <table className={styles.table}>
        <thead>
          <tr>
            {Array.from({ length: columns }, (_, i) => (
              <th key={i}><div className={`${styles.skeleton} ${styles.skeletonTh}`} /></th>
            ))}
          </tr>
        </thead>
        <tbody>
          {Array.from({ length: rows }, (_, i) => (
            <tr key={i}>
              {Array.from({ length: columns }, (_, j) => (
                <td key={j}><div className={`${styles.skeleton} ${styles.skeletonTd}`} /></td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function ActivityListSkeleton({ items = 5 }: { items?: number }) {
  return (
    <div className={styles.activityList} aria-hidden="true">
      {Array.from({ length: items }, (_, i) => (
        <div key={i} className={styles.activityItemSkeleton}>
          <div className={`${styles.skeleton} ${styles.activityIcon}`} />
          <div className={styles.activityCopySkeleton}>
            <div className={`${styles.skeleton} ${styles.skeletonText}`} />
            <div className={`${styles.skeleton} ${styles.skeletonTextSmall}`} />
          </div>
          <div className={`${styles.skeleton} ${styles.skeletonTextSmall} ${styles.activityTime}`} />
        </div>
      ))}
    </div>
  );
}

export function CardSkeleton({ showHeader = true }: { showHeader?: boolean }) {
  return (
    <article className={styles.cardSkeleton}>
      {showHeader && (
        <div className={styles.cardHeadSkeleton}>
          <div className={styles.cardTitleSkeleton}>
            <div className={`${styles.skeleton} ${styles.skeletonText}`} />
            <div className={`${styles.skeleton} ${styles.skeletonTextSmall}`} />
          </div>
          <div className={`${styles.skeleton} ${styles.cardIcon}`} />
        </div>
      )}
      <div className={styles.cardBodySkeleton}>
        <div className={`${styles.skeleton} ${styles.skeletonText}`} />
        <div className={`${styles.skeleton} ${styles.skeletonText}`} />
        <div className={`${styles.skeleton} ${styles.skeletonText}`} />
      </div>
    </article>
  );
}

export function WelcomeSectionSkeleton() {
  return (
    <section className={styles.heroSkeleton} aria-hidden="true">
      <div className={styles.heroCopy}>
        <div className={`${styles.skeleton} ${styles.kicker}`} />
        <div className={`${styles.skeleton} ${styles.heroTitle}`} />
        <div className={`${styles.skeleton} ${styles.skeletonText}`} />
      </div>
      <div className={styles.heroActions}>
        <div className={`${styles.skeleton} ${styles.btn}`} />
        <div className={`${styles.skeleton} ${styles.btn}`} />
      </div>
    </section>
  );
}

export function SectionSkeleton({ title = true }: { title?: boolean }) {
  return (
    <section className={styles.sectionSkeleton} aria-hidden="true">
      {title && (
        <div className={styles.sectionHeading}>
          <div className={styles.sectionTitleArea}>
            <div className={`${styles.skeleton} ${styles.kicker}`} />
            <div className={`${styles.skeleton} ${styles.skeletonTitle}`} />
            <div className={`${styles.skeleton} ${styles.skeletonText}`} />
          </div>
        </div>
      )}
      <div className={styles.sectionBody}>
        <CardSkeleton />
        <CardSkeleton />
      </div>
    </section>
  );
}

export function PageLoadingSkeleton() {
  return (
    <div className={styles.pageSkeleton} aria-hidden="true">
      <WelcomeSectionSkeleton />
      <div className={styles.kpiGrid}>
        <KpiCardSkeleton />
        <KpiCardSkeleton />
        <KpiCardSkeleton />
        <KpiCardSkeleton />
      </div>
      <SectionSkeleton />
      <SectionSkeleton />
    </div>
  );
}