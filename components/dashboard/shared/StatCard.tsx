import { UiIcon, type UiIconName } from "@/components/ui-icon";
import styles from "./DashboardPrimitives.module.css";

export function StatCard({
  label,
  value,
  description,
  icon,
}: {
  label: string;
  value: number | string;
  description?: string;
  icon: UiIconName;
}) {
  return (
    <article className={styles.statCard}>
      <div className={styles.statTop}>
        <span className={styles.statLabel}>{label}</span>
        <span className={styles.statIcon} aria-hidden="true">
          <UiIcon name={icon} size={17} />
        </span>
      </div>
      <strong className={styles.statValue}>{value}</strong>
      {description && <p className={styles.statDescription}>{description}</p>}
    </article>
  );
}
