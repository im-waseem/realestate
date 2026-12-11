"use client";

import { Children, useEffect, useRef, useState, type ReactNode } from "react";
import { prefersReducedMotion, REVEAL_OBSERVER_OPTIONS } from "@/lib/motion/motion-config";
import { getStaggerStyle } from "@/lib/motion/motion-presets";

type MotionStaggerProps = {
  children: ReactNode;
  className?: string;
  itemClassName?: string;
  stepMs?: number;
};

export function MotionStagger({
  children,
  className = "",
  itemClassName = "",
  stepMs = 70,
}: MotionStaggerProps) {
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
          } else {
            observer.disconnect();
          }
          continue;
        }
        if (entry.isIntersecting) {
          setVisible(true);
          observer.disconnect();
        }
      }
    }, REVEAL_OBSERVER_OPTIONS);

    observer.observe(node);
    return () => {
      observer.disconnect();
    };
  }, []);

  return (
    <div
      ref={ref}
      className={`nb-stagger ${armed ? "is-armed" : ""} ${visible ? "is-visible" : ""} ${className}`.trim()}
    >
      {Children.map(children, (child, index) => (
        <div
          className={`nb-stagger-item ${itemClassName}`.trim()}
          style={getStaggerStyle(index, stepMs)}
        >
          {child}
        </div>
      ))}
    </div>
  );
}
