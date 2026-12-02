import type { InputHTMLAttributes } from "react";

type FloatingInputProps = Omit<InputHTMLAttributes<HTMLInputElement>, "id"> & {
  label: string;
  id: string;
  error?: string;
};

export function FloatingInput({ label, id, error, className = "", ...props }: FloatingInputProps) {
  const describedBy = [props["aria-describedby"], error ? `${id}-error` : ""].filter(Boolean).join(" ") || undefined;
  return (
    <div className={`auth-field-wrap${error ? " has-error" : ""}`}>
      <label className="auth-floating-field" htmlFor={id}>
        <input id={id} className={className} placeholder=" " aria-invalid={Boolean(error)} aria-describedby={describedBy} {...props} />
        <span>{label}</span>
      </label>
      {error && <span className="auth-field-error" id={`${id}-error`}>{error}</span>}
    </div>
  );
}
