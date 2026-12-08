"use client";

import { useEffect, useId, useRef, useState } from "react";

type PropertyTypeDropdownProps = {
  value: string;
  onChange: (nextValue: string) => void;
  options: readonly string[];
  allLabel?: string;
  label?: string;
  name?: string;
};

export function PropertyTypeDropdown({
  value,
  onChange,
  options,
  allLabel = "All types",
  label = "Property Type",
  name = "type",
}: PropertyTypeDropdownProps) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const listboxId = useId();

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
        triggerRef.current?.focus();
      }
    };
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  const allOptions = ["", ...options];

  return (
    <div ref={rootRef} className="nb-search-field nb-type-dropdown">
      <input type="hidden" name={name} value={value} />
      <span>{label}</span>
      <button
        ref={triggerRef}
        type="button"
        className={`nb-glass-select-trigger ${open ? "is-open" : ""}`}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listboxId}
        onClick={() => setOpen((current) => !current)}
      >
        <span className="nb-glass-select-value">{value || allLabel}</span>
        <svg
          className="nb-glass-select-chevron"
          width="15"
          height="15"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="m6 9 6 6 6-6" />
        </svg>
      </button>

      {open && (
        <div
          id={listboxId}
          className="nb-glass-select-menu"
          role="listbox"
          aria-label={label}
        >
          <p className="nb-glass-select-title">{label}</p>
          <div className="nb-glass-select-grid">
            {allOptions.map((option) => {
              const isSelected = value === option;
              const optionLabel = option || allLabel;
              return (
                <button
                  key={option || "__all"}
                  type="button"
                  role="option"
                  aria-selected={isSelected}
                  className={`nb-glass-select-option ${isSelected ? "is-selected" : ""}`}
                  onClick={() => {
                    onChange(option);
                    setOpen(false);
                  }}
                >
                  <span>{optionLabel}</span>
                  {isSelected && (
                    <svg
                      width="14"
                      height="14"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2.2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      aria-hidden="true"
                    >
                      <path d="m5 12 4 4L19 6" />
                    </svg>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
