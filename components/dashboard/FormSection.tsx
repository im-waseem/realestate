import type { ReactNode } from "react";
import { UiIcon, type UiIconName } from "@/components/ui-icon";
import styles from "./FormSection.module.css";

export function FormSection({
  id,
  title,
  description,
  icon,
  badge,
  children,
  className = "",
}: {
  id?: string;
  title: string;
  description?: string;
  icon?: UiIconName;
  badge?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  const headingId = id ? `${id}-heading` : undefined;

  return (
    <section
      id={id}
      aria-labelledby={headingId}
      className={`${styles.section} ${className}`.trim()}
    >
      <div className={styles.header}>
        <div className={styles.titleGroup}>
          {icon && (
            <span className={styles.iconBox} aria-hidden="true">
              <UiIcon name={icon} size={15} />
            </span>
          )}
          <div>
            <h2 id={headingId} className={styles.title}>
              {title}
            </h2>
            {description && <p className={styles.description}>{description}</p>}
          </div>
        </div>
        {badge ? <div className={styles.badgeSlot}>{badge}</div> : null}
      </div>

      <div className={styles.body}>{children}</div>
    </section>
  );
}
