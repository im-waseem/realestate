import Link from "next/link";
import { UiIcon, type UiIconName } from "@/components/ui-icon";
import styles from "./DashboardPrimitives.module.css";

export function EmptyState({
  icon = "overview",
  title,
  description,
  actionLabel,
  actionHref,
}: {
  icon?: UiIconName;
  title: string;
  description: string;
  actionLabel?: string;
  actionHref?: string;
}) {
  return (
    <div className={styles.emptyState}>
      <span className={styles.emptyIcon} aria-hidden="true">
        <UiIcon name={icon} size={20} />
      </span>
      <h3>{title}</h3>
      <p>{description}</p>
      {actionLabel && actionHref && (
        actionHref.startsWith("#") ? (
          <a href={actionHref} className={styles.secondaryActionBtn}>
            {actionLabel}
          </a>
        ) : (
          <Link href={actionHref} className={styles.secondaryActionBtn}>
            {actionLabel}
          </Link>
        )
      )}
    </div>
  );
}
