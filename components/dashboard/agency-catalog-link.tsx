"use client";

import { useState } from "react";
import styles from "./agency-catalog-link.module.css";
import { agencySlug } from "@/lib/agency-slug";

export function AgencyCatalogLink({ agencyId, agencyName, status, publicSlug, showAgencyId = true }: { agencyId: string; agencyName: string; status: string; publicSlug?: string | null; showAgencyId?: boolean }) {
  const [message, setMessage] = useState("");
  const catalogPath = `/${encodeURIComponent(publicSlug || agencySlug(agencyName))}`;
  const canOpen = status === "approved" || status === "active";

  async function copy(value: string, kind: "id" | "link") {
    try {
      const copyValue = kind === "link" ? new URL(value, window.location.origin).toString() : value;
      await navigator.clipboard.writeText(copyValue);
      setMessage(kind === "id" ? "Agency ID copied." : "Catalog link copied.");
    } catch {
      setMessage(value);
    }
  }

  return <div className={styles.wrap}>
    {showAgencyId && <div className={styles.idLine}><span>Agency ID</span><code title={agencyId}>{agencyId}</code><button type="button" onClick={() => void copy(agencyId, "id")}>Copy ID</button></div>}
    {canOpen ? <div className={styles.linkLine}>
      <a href={catalogPath} target="_blank" rel="noreferrer">Preview public catalog</a>
      <button type="button" onClick={() => void copy(catalogPath, "link")}>Copy catalog link</button>
    </div> : <p className={styles.note}>Catalog link is available after agency approval.</p>}
    {message && <p className={styles.message} role="status">{message}</p>}
  </div>;
}
