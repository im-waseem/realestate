import styles from "@/app/landing.module.css";

/**
 * Layer 2 — Curved geographical & land-parcel contour lines inspired by
 * topographic elevation maps and architectural site-plan curves.
 */
export function TopographicLines() {
  return (
    <div className={styles.topoLayer} aria-hidden="true">
      {/* Upper-left sweeping topographic & parcel contour arcs */}
      <svg
        className={styles.topoSvgTopLeft}
        viewBox="0 0 760 640"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        <defs>
          <linearGradient id="nbTopoFadeL" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="currentColor" stopOpacity="0.85" />
            <stop offset="65%" stopColor="currentColor" stopOpacity="0.32" />
            <stop offset="100%" stopColor="currentColor" stopOpacity="0" />
          </linearGradient>
        </defs>
        <path
          d="M-60 22C88 18 228 96 296 218C354 322 332 454 242 560"
          stroke="url(#nbTopoFadeL)"
          strokeWidth="1.2"
        />
        <path
          d="M-80 86C52 84 176 154 234 260C284 352 266 468 184 568"
          stroke="url(#nbTopoFadeL)"
          strokeWidth="1.15"
        />
        <path
          d="M-90 152C22 152 128 214 176 306C218 386 200 486 126 576"
          stroke="url(#nbTopoFadeL)"
          strokeWidth="1.1"
        />
        <path
          d="M-70 220C14 222 92 276 126 352C154 416 140 496 76 572"
          stroke="url(#nbTopoFadeL)"
          strokeWidth="1"
        />
        <path
          d="M42 -36C212 -18 362 76 446 214C516 328 518 476 438 602"
          stroke="url(#nbTopoFadeL)"
          strokeWidth="0.9"
          strokeDasharray="6 8"
        />
        {/* Subtle surveyor elevation ticks along outer contour */}
        <circle cx="296" cy="218" r="3" fill="currentColor" fillOpacity="0.45" />
        <circle cx="234" cy="260" r="2.5" fill="currentColor" fillOpacity="0.35" />
      </svg>

      {/* Outer-right and lower fading land-survey contour sweeps */}
      <svg
        className={styles.topoSvgRight}
        viewBox="0 0 720 680"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        <defs>
          <linearGradient id="nbTopoFadeR" x1="1" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="currentColor" stopOpacity="0.7" />
            <stop offset="70%" stopColor="currentColor" stopOpacity="0.22" />
            <stop offset="100%" stopColor="currentColor" stopOpacity="0" />
          </linearGradient>
        </defs>
        <path
          d="M760 88C612 104 494 188 446 312C402 426 438 552 544 646"
          stroke="url(#nbTopoFadeR)"
          strokeWidth="1.15"
        />
        <path
          d="M780 156C652 172 548 244 506 352C468 450 500 562 594 648"
          stroke="url(#nbTopoFadeR)"
          strokeWidth="1.1"
        />
        <path
          d="M790 228C684 242 598 302 564 394C532 478 562 572 644 648"
          stroke="url(#nbTopoFadeR)"
          strokeWidth="1"
          strokeDasharray="5 7"
        />
        <circle cx="446" cy="312" r="2.8" fill="currentColor" fillOpacity="0.4" />
      </svg>
    </div>
  );
}
