import styles from "@/app/landing.module.css";
import { AmbientGlow } from "./AmbientGlow";
import { ArchitecturalTexture } from "./ArchitecturalTexture";
import { TopographicLines } from "./TopographicLines";

/**
 * 4-layer custom hero background visual system:
 * 1. Base surface + subtle central & olive/pale-green gradients
 * 2. Curved geographical / land-parcel topographic contour lines
 * 3. Multi-point ambient green radial lighting
 * 4. Architectural site-plan drafting lines and subtle technical grid
 */
export function HeroBackground() {
  return (
    <div className={styles.heroBgSystem} aria-hidden="true">
      <div className={styles.heroBgBase} />
      <ArchitecturalTexture />
      <TopographicLines />
      <AmbientGlow />
      <div className={styles.heroBottomFade} />
    </div>
  );
}
