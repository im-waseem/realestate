"use client";

import { QRCodeSVG } from "qrcode.react";
import { useEffect, useState } from "react";
import { agencySlug } from "@/lib/agency-slug";

export function AgencyLeadQr({ agencyId, agencyName, publicSlug }: { agencyId: string; agencyName: string; publicSlug?: string | null }) {
  const configuredOrigin = process.env.NEXT_PUBLIC_SITE_URL?.trim().replace(/\/$/, "");
  const [browserOrigin, setBrowserOrigin] = useState("");
  const [shareMessage, setShareMessage] = useState("");
  useEffect(() => { setBrowserOrigin(window.location.origin); }, [configuredOrigin]);
  const siteOrigin = browserOrigin || configuredOrigin;
  const url = siteOrigin ? `${siteOrigin}/${encodeURIComponent(publicSlug || agencySlug(agencyName))}` : "";

  async function shareCatalog() {
    if (!url) return;
    const shareData = { title: `${agencyName} properties`, text: `Browse the latest listings from ${agencyName}.`, url };
    try {
      if (navigator.share) await navigator.share(shareData);
      else { await navigator.clipboard.writeText(url); setShareMessage("Catalog link copied. Share it with your clients."); }
    } catch (error) {
      if (error instanceof Error && error.name === "AbortError") return;
      try { await navigator.clipboard.writeText(url); setShareMessage("Catalog link copied. Share it with your clients."); }
      catch { setShareMessage(url); }
    }
  }

  function downloadQr() {
    const svg = document.querySelector<SVGSVGElement>("#agency-lead-qr svg");
    if (!svg || !url) return;
    const copy = svg.cloneNode(true) as SVGSVGElement;
    copy.setAttribute("xmlns", "http://www.w3.org/2000/svg");
    const blob = new Blob([new XMLSerializer().serializeToString(copy)], { type: "image/svg+xml;charset=utf-8" });
    const objectUrl = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = objectUrl;
    link.download = `${agencyName.trim().replace(/[^a-z0-9]+/gi, "-").replace(/^-|-$/g, "") || "agency"}-lead-qr.svg`;
    link.click();
    URL.revokeObjectURL(objectUrl);
  }

  return (
    <article className="panel agency-lead-qr-card">
      <div>
        <p className="kicker">LET CLIENTS FIND YOU</p>
        <h2>Agency enquiry QR</h2>
        <p className="muted">Share one link to your public profile and published listings. Clients can browse properties, view details, and contact your agency without signing in.</p>
        {url && <p className="agency-lead-qr-url"><a href={url} target="_blank" rel="noreferrer">{url}</a></p>}
        <div className="agency-lead-qr-actions"><button className="btn" type="button" onClick={shareCatalog} disabled={!url}>Share agency catalog</button><button className="btn workspace-secondary" type="button" onClick={downloadQr} disabled={!url}>Download QR code</button></div>
        {shareMessage && <p className="agency-lead-qr-share-message" role="status">{shareMessage}</p>}
      </div>
      <div id="agency-lead-qr" className="agency-lead-qr-image" aria-label="QR code linking to the agency enquiry page">
        {url ? <QRCodeSVG value={url} size={168} level="M" includeMargin fgColor="#153c30" bgColor="#ffffff" /> : <span>Preparing QR code…</span>}
      </div>
    </article>
  );
}
