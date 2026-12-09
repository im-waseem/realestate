import type { ReactNode } from "react";

type MotionCardProps = {
  children: ReactNode;
  className?: string;
  interactive?: boolean;
};

export function MotionCard({ children, className = "", interactive = true }: MotionCardProps) {
  return (
    <div className={`${interactive ? "nb-motion-card" : ""} ${className}`.trim()}>
      {children}
    </div>
  );
}
