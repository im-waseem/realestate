export const MOTION_DURATIONS = {
  fast: 120,
  normal: 180,
  medium: 250,
  reveal: 500,
  chart: 560,
} as const;

export const MOTION_EASINGS = {
  standard: "cubic-bezier(0.2, 0.8, 0.2, 1)",
  reveal: "cubic-bezier(0.22, 1, 0.36, 1)",
  press: "cubic-bezier(0.3, 0, 0.2, 1)",
} as const;

export const MOTION_STAGGER = {
  stepMs: 70,
  maxItems: 8,
} as const;

export const REVEAL_OBSERVER_OPTIONS: IntersectionObserverInit = {
  threshold: 0.08,
  rootMargin: "0px 0px -32px 0px",
};

export function prefersReducedMotion(): boolean {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
    return false;
  }
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}
