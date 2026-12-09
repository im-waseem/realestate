"use client";

import { createContext, useCallback, useContext, useMemo, useState } from "react";

interface Toast {
  id: string;
  message: string;
  kind: "success" | "info" | "error";
  exiting?: boolean;
}

const ToastContext = createContext<{
  toast: (message: string, kind?: Toast["kind"]) => void;
}>({ toast: () => undefined });

export function ToasterProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);

  const toast = useCallback((message: string, kind: Toast["kind"] = "info") => {
    const id = crypto.randomUUID();
    setToasts((prev) => [...prev, { id, message, kind }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.map((item) => (item.id === id ? { ...item, exiting: true } : item)));
      window.setTimeout(() => {
        setToasts((prev) => prev.filter((item) => item.id !== id));
      }, 200);
    }, 3800);
  }, []);

  const value = useMemo(() => ({ toast }), [toast]);

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div className="toast-container" aria-live="polite">
        {toasts.map((item) => (
          <div
            key={item.id}
            className={`toast toast-${item.kind}${item.exiting ? " is-exiting" : ""}`}
            role="status"
          >
            {item.kind === "success" ? (
              <svg
                className="nb-success-check"
                width="16"
                height="16"
                viewBox="0 0 24 24"
                fill="none"
                stroke="#3d8455"
                strokeWidth="2.4"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
                style={{ flexShrink: 0 }}
              >
                <path d="m5 12 4 4L19 6" />
              </svg>
            ) : (
              <span className="toast-dot" />
            )}
            <span>{item.message}</span>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  return useContext(ToastContext).toast;
}
