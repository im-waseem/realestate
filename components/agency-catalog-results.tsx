"use client";

import { useState, type CSSProperties } from "react";
import type { PublicProperty } from "@/lib/supabase/database.types";
import { PropertyCard } from "@/components/property-card";
import { UiIcon } from "@/components/ui-icon";
import styles from "./agency-catalog-results.module.css";

export function AgencyCatalogResults({ properties, agencySlug, emptyMessage, theme }: { properties: PublicProperty[]; agencySlug: string; emptyMessage: string; theme: { color: string; accent: string; font: string } }) {
  const [view, setView] = useState<"grid" | "map">("grid");
  const [selectedId, setSelectedId] = useState(properties.find(property => Number.isFinite(property.map_lat) && Number.isFinite(property.map_lng))?.id || properties[0]?.id || "");
  const [shareMessage, setShareMessage] = useState("");
  const selected = properties.find(property => property.id === selectedId) || properties[0];
  const fontFamily = theme.font === "elegant" ? "Georgia, serif" : theme.font === "classic" ? "'Trebuchet MS', sans-serif" : "Arial, sans-serif";
  const themeStyle = { "--catalog-brand": theme.color, "--catalog-accent": theme.accent, "--catalog-font": fontFamily } as CSSProperties;
  const hasMapPoint = Boolean(selected && Number.isFinite(selected.map_lat) && Number.isFinite(selected.map_lng));
  const mapUrl = selected && hasMapPoint
    ? `https://www.openstreetmap.org/export/embed.html?bbox=${selected.map_lng - .018},${selected.map_lat - .012},${selected.map_lng + .018},${selected.map_lat + .012}&layer=mapnik&marker=${selected.map_lat},${selected.map_lng}`
    : "";

  async function shareCatalog() {
    const url = new URL(`/${encodeURIComponent(agencySlug)}`, window.location.origin).toString();
    try {
      if (navigator.share) await navigator.share({ title: "Agency property listings", text: "Browse this agency's available properties.", url });
      else { await navigator.clipboard.writeText(url); setShareMessage("Catalog link copied."); }
    } catch (error) {
      if (error instanceof Error && error.name === "AbortError") return;
      try { await navigator.clipboard.writeText(url); setShareMessage("Catalog link copied."); }
      catch { setShareMessage(url); }
    }
  }

  if (!properties.length) return <div className={styles.empty}><span aria-hidden="true"><UiIcon name="home" size={24} /></span><strong>No properties match these filters</strong><p>{emptyMessage}</p></div>;
  return <section className={styles.results} style={themeStyle} aria-label="Agency properties">
    <div className={styles.toolbar}>
      <div className={styles.views} role="group" aria-label="Listing view">
        <button type="button" aria-pressed={view === "grid"} onClick={() => setView("grid")}><UiIcon name="grid" size={15} /> <span>Grid</span></button>
        <button type="button" aria-pressed={view === "map"} onClick={() => setView("map")}><UiIcon name="map" size={15} /> <span>Map</span></button>
      </div>
      <button className={styles.share} type="button" onClick={() => void shareCatalog()} aria-label="Share agency catalog">↗ <span>Share collection</span></button>
    </div>
    {view === "grid" ? <div className={styles.grid}>{properties.map(property => <PropertyCard key={property.id} property={property} agencySlug={agencySlug} />)}</div> : (
      <div className={styles.mapLayout}>
        <div className={styles.mapPanel}>{mapUrl ? <iframe title={`${selected?.title} location map`} src={mapUrl} loading="lazy" referrerPolicy="no-referrer" /> : <div className={styles.noMap}>No map pin is available for these listings.</div>}{selected && hasMapPoint && <a href={`https://www.openstreetmap.org/?mlat=${selected.map_lat}&mlon=${selected.map_lng}#map=15/${selected.map_lat}/${selected.map_lng}`} target="_blank" rel="noreferrer">Open full map ↗</a>}</div>
        <div className={styles.mapListings} aria-label="Choose a listing on the map">{properties.map(property => <button key={property.id} type="button" className={selected?.id === property.id ? styles.selected : ""} onClick={() => setSelectedId(property.id)}><strong>{property.title}</strong><span>{property.locality}, {property.city}</span><b>{new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(property.price)}</b></button>)}</div>
      </div>
    )}
    {shareMessage && <p className={styles.shareMessage} role="status">{shareMessage}</p>}
  </section>;
}
