"use client";

import { useState } from "react";

export function WorkspaceExcelExport() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function exportWorkbook() {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/dashboard/export", { method: "GET", cache: "no-store" });
      if (!response.ok) {
        const result = await response.json().catch(() => null) as { error?: string } | null;
        throw new Error(result?.error || "Could not export workspace data.");
      }
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = response.headers.get("Content-Disposition")?.match(/filename="([^"]+)"/)?.[1] || "waseem-realty-workspace.xlsx";
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      URL.revokeObjectURL(url);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not export workspace data.");
    } finally {
      setBusy(false);
    }
  }

  return <div className="workspace-export-control">
    <button className="btn workspace-secondary" type="button" onClick={() => void exportWorkbook()} disabled={busy}>
      {busy ? <><span className="submit-spinner" aria-hidden="true" /> Preparing Excel…</> : <><span aria-hidden="true">⇩</span> Export all data · Excel</>}
    </button>
    {error && <span className="workspace-export-error" role="alert">{error}</span>}
  </div>;
}
