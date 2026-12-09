import type { CSSProperties } from "react";
import { MOTION_DURATIONS, MOTION_EASINGS, MOTION_STAGGER } from "./motion-config";

export type RevealDirection = "up" | "none";

export function getStaggerStyle(index: number, stepMs: number = MOTION_STAGGER.stepMs): CSSProperties {
  const clamped = Math.max(0, Math.min(index, MOTION_STAGGER.maxItems));
  return {
    "--nb-stagger-delay": `${clamped * stepMs}ms`,
  } as CSSProperties;
}

export function getRevealTransitionStyle(durationMs: number = MOTION_DURATIONS.reveal): CSSProperties {
  return {
    "--nb-reveal-duration": `${durationMs}ms`,
    "--nb-reveal-ease": MOTION_EASINGS.reveal,
  } as CSSProperties;
}
