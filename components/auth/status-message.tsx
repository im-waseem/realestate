import type { ReactNode } from "react";

export function StatusMessage({ children, kind = "error" }: { children: ReactNode; kind?: "error" | "success" | "info" }) {
  return <div className={`auth-feedback auth-feedback--${kind}`} role={kind === "error" ? "alert" : "status"} aria-live={kind === "error" ? "assertive" : "polite"}>{children}</div>;
}
