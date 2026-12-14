import type { ReactNode } from "react";
import styles from "./shared/DashboardPrimitives.module.css";

export function PageHeader({
  eyebrow,
  title,
  subtitle,
  badge,
  actions,
}: {
  eyebrow?: string;
  title: string;
  subtitle: string;
  badge?: string;
  actions?: ReactNode;
}) {
  return (
    <section className={styles.welcomeBanner}>
      <div className={styles.welcomeCopy}>
        <div className={styles.welcomeMetaRow}>
          {eyebrow && (
            <span className={styles.eyebrowPill}>
              <span className={styles.eyebrowDot} aria-hidden="true" />
              {eyebrow}
            </span>
          )}
          {badge && <span className={styles.identityBadge}>{badge}</span>}
        </div>
        <h1 className={styles.welcomeTitle}>{title}</h1>
        <p className={styles.welcomeSubtitle}>{subtitle}</p>
      </div>
      {actions && <div className={styles.welcomeActions}>{actions}</div>}
    </section>
  );
}
