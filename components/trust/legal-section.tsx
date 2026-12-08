import type { ReactNode } from "react";
import styles from "./trust.module.css";

export function LegalSection({
  id,
  number,
  title,
  children,
}: {
  id: string;
  number: number;
  title: string;
  children: ReactNode;
}) {
  return (
    <section id={id} className={styles.legalSection} aria-labelledby={`${id}-heading`}>
      <div className={styles.sectionHeader}>
        <span className={styles.sectionNumber}>{String(number).padStart(2, "0")}</span>
        <h2 id={`${id}-heading`} className={styles.sectionHeading}>
          {title}
        </h2>
      </div>
      <div className={styles.sectionBody}>{children}</div>
    </section>
  );
}
