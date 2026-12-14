import styles from "@/app/landing.module.css";

/**
 * Layer 4 — Subtle real-estate architectural drafting texture:
 * parcel boundary geometry, site-plan setbacks, and faint drafting grid.
 */
export function ArchitecturalTexture() {
  return (
    <div className={styles.archTextureLayer} aria-hidden="true">
      <div className={styles.archGridPattern} />
      <svg
        className={styles.archPlanSvg}
        viewBox="0 0 1440 900"
        fill="none"
        preserveAspectRatio="xMidYMid slice"
        xmlns="http://www.w3.org/2000/svg"
      >
        <defs>
          <radialGradient id="nbPlanMask" cx="50%" cy="56%" r="54%">
            <stop offset="0%" stopColor="white" stopOpacity="0.9" />
            <stop offset="62%" stopColor="white" stopOpacity="0.38" />
            <stop offset="100%" stopColor="white" stopOpacity="0" />
          </radialGradient>
          <mask id="nbArchMask">
            <rect width="1440" height="900" fill="url(#nbPlanMask)" />
          </mask>
        </defs>

        <g mask="url(#nbArchMask)" stroke="currentColor">
          {/* Outer parcel boundary drafting frame */}
          <path d="M190 290 L1250 290 L1295 790 L145 790 Z" strokeWidth="0.9" strokeOpacity="0.34" />
          <path d="M228 326 L1212 326 L1250 754 L190 754 Z" strokeWidth="0.7" strokeDasharray="4 6" strokeOpacity="0.26" />

          {/* Architectural site-plan subdivisions & setback lines */}
          <line x1="480" y1="290" x2="462" y2="790" strokeWidth="0.75" strokeOpacity="0.24" />
          <line x1="960" y1="290" x2="978" y2="790" strokeWidth="0.75" strokeOpacity="0.24" />
          <line x1="168" y1="530" x2="1272" y2="530" strokeWidth="0.75" strokeOpacity="0.22" />

          {/* Minimal building footprint outlines behind dashboard edges */}
          <rect x="260" y="372" width="174" height="122" rx="4" strokeWidth="0.9" strokeOpacity="0.28" />
          <rect x="276" y="388" width="142" height="90" rx="2" strokeWidth="0.65" strokeDasharray="3 4" strokeOpacity="0.22" />

          <rect x="1008" y="372" width="176" height="122" rx="4" strokeWidth="0.9" strokeOpacity="0.28" />
          <rect x="1024" y="388" width="144" height="90" rx="2" strokeWidth="0.65" strokeDasharray="3 4" strokeOpacity="0.22" />

          <rect x="252" y="566" width="192" height="148" rx="4" strokeWidth="0.85" strokeOpacity="0.24" />
          <rect x="996" y="566" width="192" height="148" rx="4" strokeWidth="0.85" strokeOpacity="0.24" />

          {/* Drafting crosshairs / survey benchmarks */}
          <path d="M720 268 v44 M698 290 h44" strokeWidth="1" strokeOpacity="0.38" />
          <circle cx="720" cy="290" r="14" strokeWidth="0.75" strokeOpacity="0.28" />
          <path d="M480 518 v24 M468 530 h24" strokeWidth="0.9" strokeOpacity="0.32" />
          <path d="M960 518 v24 M948 530 h24" strokeWidth="0.9" strokeOpacity="0.32" />
        </g>
      </svg>
    </div>
  );
}
