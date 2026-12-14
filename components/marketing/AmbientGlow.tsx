import styles from "@/app/landing.module.css";

/**
 * Layer 3 — Multi-layered radial ambient green lighting behind the hero
 * headline, dashboard stage, and outer viewport edges.
 */
export function AmbientGlow() {
  return (
    <div className={styles.ambientGlowLayer} aria-hidden="true">
      {/* Large central glow rising behind the main dashboard */}
      <div className={styles.glowDashboardCenter} />
      {/* Smaller, brighter lime focal glow near lower hero & dashboard top edge */}
      <div className={styles.glowDashboardCore} />
      {/* Subtle atmospheric left and right edge illumination */}
      <div className={styles.glowEdgeLeft} />
      <div className={styles.glowEdgeRight} />
    </div>
  );
}
