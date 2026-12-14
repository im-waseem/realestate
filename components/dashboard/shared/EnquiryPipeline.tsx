import type { OverviewPipelineCounts } from "@/lib/data/agency-overview";
import styles from "./DashboardPrimitives.module.css";

const STAGE_ITEMS = [
  { key: "new", label: "New", color: "#3B82F6" },
  { key: "contacted", label: "Contacted", color: "#8B5CF6" },
  { key: "visit_scheduled", label: "Visit Scheduled", color: "#F59E0B" },
  { key: "negotiating", label: "Negotiating", color: "#10B981" },
  { key: "closed_lost", label: "Closed / Lost", color: "#A8E600" },
] as const;

export function EnquiryPipeline({
  pipeline,
  title = "Enquiry pipeline",
  subtitle,
  viewAllHref = "#leads",
}: {
  pipeline: OverviewPipelineCounts;
  title?: string;
  subtitle?: string;
  viewAllHref?: string;
}) {
  const closedLostTotal = pipeline.closed + pipeline.lost;
  const total =
    pipeline.new +
    pipeline.contacted +
    pipeline.visit_scheduled +
    pipeline.negotiating +
    closedLostTotal;

  const stages = [
    {
      ...STAGE_ITEMS[0],
      count: pipeline.new,
      meta: total > 0 ? `${Math.round((pipeline.new / total) * 100)}% of total` : "No enquiries",
    },
    {
      ...STAGE_ITEMS[1],
      count: pipeline.contacted,
      meta: total > 0 ? `${Math.round((pipeline.contacted / total) * 100)}% of total` : "No enquiries",
    },
    {
      ...STAGE_ITEMS[2],
      count: pipeline.visit_scheduled,
      meta: total > 0 ? `${Math.round((pipeline.visit_scheduled / total) * 100)}% of total` : "No enquiries",
    },
    {
      ...STAGE_ITEMS[3],
      count: pipeline.negotiating,
      meta: total > 0 ? `${Math.round((pipeline.negotiating / total) * 100)}% of total` : "No enquiries",
    },
    {
      ...STAGE_ITEMS[4],
      count: closedLostTotal,
      meta: `${pipeline.closed} closed · ${pipeline.lost} lost`,
    },
  ];

  return (
    <article className={styles.card}>
      <div className={styles.cardHeader}>
        <div className={styles.cardTitleGroup}>
          <h2 className={styles.cardTitle}>{title}</h2>
          <p className={styles.cardSubtitle}>
            {subtitle || `${total} total enquiries across all stages`}
          </p>
        </div>
        <a className={styles.cardLink} href={viewAllHref}>
          Open pipeline →
        </a>
      </div>

      <div className={styles.pipelineProgressTrack} aria-label="Enquiry pipeline stage distribution">
        {stages.map((stage) => {
          const pct = total > 0 && stage.count > 0 ? Math.max(4, (stage.count / total) * 100) : 0;
          if (pct === 0) return null;
          return (
            <div
              key={stage.key}
              className={styles.pipelineSegment}
              style={{ width: `${pct}%`, backgroundColor: stage.color }}
              title={`${stage.label}: ${stage.count}`}
            />
          );
        })}
      </div>

      <div className={styles.pipelineStagesGrid}>
        {stages.map((stage) => (
          <a key={stage.key} href={viewAllHref} className={styles.pipelineStageItem}>
            <span className={styles.pipelineStageTop}>
              <span className={styles.pipelineStageDot} style={{ backgroundColor: stage.color }} aria-hidden="true" />
              <span>{stage.label}</span>
            </span>
            <strong className={styles.pipelineStageCount}>{stage.count}</strong>
            <span className={styles.pipelineStageMeta}>{stage.meta}</span>
          </a>
        ))}
      </div>
    </article>
  );
}
