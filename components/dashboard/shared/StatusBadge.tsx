import styles from "./DashboardPrimitives.module.css";

const TONE_CLASSES = {
  success: styles.statusSuccess,
  warn: styles.statusWarn,
  danger: styles.statusDanger,
  info: styles.statusInfo,
  neutral: styles.statusNeutral,
} as const;

export type StatusTone = keyof typeof TONE_CLASSES;

export function toneForStatus(status: string): StatusTone {
  const normalized = status.trim().toLowerCase();
  if (["approved", "published", "active", "verified", "closed", "disbursed", "sanctioned"].includes(normalized)) {
    return "success";
  }
  if (["pending", "visit", "visit scheduled", "negotiating", "under_review", "info_requested"].includes(normalized)) {
    return "warn";
  }
  if (["rejected", "suspended", "lost", "cancelled"].includes(normalized)) {
    return "danger";
  }
  if (["new", "contacted", "submitted_to_admin", "open"].includes(normalized)) {
    return "info";
  }
  return "neutral";
}

export function StatusBadge({
  label,
  tone,
}: {
  label: string;
  tone?: StatusTone;
}) {
  const resolved = tone || toneForStatus(label);
  return <span className={`${styles.statusBadge} ${TONE_CLASSES[resolved]}`}>{label}</span>;
}
