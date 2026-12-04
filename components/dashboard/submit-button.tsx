"use client";

import { useFormStatus } from "react-dom";
import type { ReactNode } from "react";

export function SubmitButton({ children, className = "btn", pendingLabel = "Saving…", disabled = false, onClick }: { children: ReactNode; className?: string; pendingLabel?: string; disabled?: boolean; onClick?: () => void }) {
  const { pending } = useFormStatus();
  return <button type="submit" className={className} disabled={pending || disabled} aria-busy={pending || disabled} onClick={onClick}>
    {pending && <span className="submit-spinner" aria-hidden="true" />}
    <span aria-live="polite">{pending ? pendingLabel : children}</span>
  </button>;
}
