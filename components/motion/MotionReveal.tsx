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

    const rect = node.getBoundingClientRect();
    const inViewport = rect.top <= window.innerHeight * 0.96 && rect.bottom >= 0;
    if (inViewport) {
      return;
    }

    const frame = window.requestAnimationFrame(() => {
      setArmed(true);
      setVisible(false);
    });

    const observer = new IntersectionObserver((entries) => {
      for (const entry of entries) {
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
      window.cancelAnimationFrame(frame);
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
