"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { prefersReducedMotion, REVEAL_OBSERVER_OPTIONS } from "@/lib/motion/motion-config";
import { getRevealTransitionStyle } from "@/lib/motion/motion-presets";

type MotionRevealProps = {
  children: ReactNode;
  className?: string;
  delayMs?: number;
  durationMs?: number;
  once?: boolean;
};

export function MotionReveal({
  children,
  className = "",
  delayMs = 0,
  durationMs,
  once = true,
}: MotionRevealProps) {
  const ref = useRef<HTMLDivElement>(null);
  const [armed, setArmed] = useState(false);
  const [visible, setVisible] = useState(true);

  useEffect(() => {
    const node = ref.current;
    if (!node || prefersReducedMotion() || typeof IntersectionObserver === "undefined") {
      return;
    }

    let initialized = false;
    const observer = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        if (!initialized) {
          initialized = true;
          if (!entry.isIntersecting && entry.boundingClientRect.top > window.innerHeight * 0.96) {
            setArmed(true);
            setVisible(false);
          } else if (once) {
            observer.disconnect();
          }
          continue;
        }
        if (entry.isIntersecting) {
          setVisible(true);
          if (once) observer.disconnect();
        } else if (!once) {
          setVisible(false);
        }
      }
    }, REVEAL_OBSERVER_OPTIONS);

    observer.observe(node);
    return () => {
      observer.disconnect();
    };
  }, [once]);

  const style = {
    ...getRevealTransitionStyle(durationMs),
    ...(delayMs > 0 ? { transitionDelay: `${delayMs}ms` } : {}),
  };

  return (
    <div
      ref={ref}
      style={style}
      className={`nb-reveal ${armed ? "is-armed" : ""} ${visible ? "is-visible" : ""} ${className}`.trim()}
    >
      {children}
    </div>
  );
}
