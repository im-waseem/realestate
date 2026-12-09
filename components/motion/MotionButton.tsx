"use client";

import type { ButtonHTMLAttributes, ReactNode } from "react";

type MotionButtonVariant = "primary" | "secondary" | "icon" | "danger";

type MotionButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: MotionButtonVariant;
  loading?: boolean;
  success?: boolean;
  loadingLabel?: string;
  successLabel?: string;
  children: ReactNode;
};

export function MotionButton({
  variant = "primary",
  loading = false,
  success = false,
  loadingLabel,
  successLabel,
  className = "",
  disabled,
  type = "button",
  children,
  ...rest
}: MotionButtonProps) {
  const variantClass =
    variant === "secondary"
      ? "btn workspace-secondary"
      : variant === "danger"
        ? "btn danger-button"
        : variant === "icon"
          ? "nb-icon-btn"
          : "btn";

  return (
    <button
      type={type}
      disabled={Boolean(disabled || loading)}
      aria-busy={loading || undefined}
      className={`${variantClass} nb-motion-btn ${success ? "is-success" : ""} ${className}`.trim()}
      {...rest}
    >
      {loading && <span className="submit-spinner" aria-hidden="true" />}
      {!loading && success && (
        <svg
          className="nb-success-check"
          width="15"
          height="15"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.4"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="m5 12 4 4L19 6" />
        </svg>
      )}
      <span>{loading && loadingLabel ? loadingLabel : success && successLabel ? successLabel : children}</span>
    </button>
  );
}
