import Link from "next/link";
import { UiIcon, type UiIconName } from "@/components/ui-icon";
import styles from "./trust.module.css";

export function ContactInformationCard({
  icon,
  title,
  description,
  value,
  href,
  actionLabel,
}: {
  icon: UiIconName;
  title: string;
  description: string;
  value?: string;
  href?: string;
  actionLabel?: string;
}) {
  return (
    <article className={styles.infoCard}>
      <span className={styles.infoCardIcon} aria-hidden="true">
        <UiIcon name={icon} size={18} />
      </span>
      <h3>{title}</h3>
      <p>{description}</p>
      {value && <div className={styles.infoCardValue}>{value}</div>}
      {href && actionLabel && (
        href.startsWith("/") || href.startsWith("#") ? (
          <Link href={href} className={styles.infoCardLink}>
            {actionLabel} <span aria-hidden="true">→</span>
          </Link>
        ) : (
          <a href={href} className={styles.infoCardLink}>
            {actionLabel} <span aria-hidden="true">→</span>
          </a>
        )
      )}
    </article>
  );
}
