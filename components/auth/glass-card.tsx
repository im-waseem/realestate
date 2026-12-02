import type { ReactNode } from "react";

export function GlassCard({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <section className={`auth-glass-card${className ? ` ${className}` : ""}`} aria-label="Account access">{children}</section>;
}
