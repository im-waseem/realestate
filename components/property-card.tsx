"use client";

import Image from "next/image";
import Link from "next/link";
import { useState } from "react";
import { propertyImages } from "@/lib/property-images";
import { PropertyDetailsDialog } from "@/components/property-details-dialog";
import type { PublicProperty } from "@/lib/supabase/database.types";
import styles from "./property-market.module.css";

const money = (value: number) => new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(value);

function CardIcon({ name }: { name: "home" | "location" | "bed" | "bath" | "area" }) {
  const paths = {
    home: "M3 10.5 12 3l9 7.5M5.5 9v11h13V9M9 20v-6h6v6",
    location: "M20 10c0 5-8 11-8 11S4 15 4 10a8 8 0 1 1 16 0ZM12 10h.01",
    bed: "M3 20v-8m0 4h18v4M3 14V9a3 3 0 0 1 3-3h4a3 3 0 0 1 3 3v3m0 0V8h5a3 3 0 0 1 3 3v5",
    bath: "M3 12h18M5 12v4a5 5 0 0 0 5 5h4a5 5 0 0 0 5-5v-4M7 12V7a3 3 0 0 1 6 0v1M3 19v2m18-2v2",
    area: "M4 8V4h4m8 0h4v4m0 8v4h-4M8 20H4v-4M8 12h8",
  };
  return <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><path d={paths[name]} /></svg>;
}

export function PropertyCard({ property, agencySlug }: { property: PublicProperty; agencySlug?: string }) {
  const [detailsOpen, setDetailsOpen] = useState(false);
  const image = propertyImages(property.images)[0];
  const detailHref = agencySlug ? `/${encodeURIComponent(agencySlug)}/property/${encodeURIComponent(property.id)}` : "";
  const photoContent = <>{image ? <Image src={image} alt={property.title} fill sizes="(max-width:650px) 100vw, (max-width:1100px) 50vw, 33vw" unoptimized={image.startsWith("https://")} /> : <span className={styles.photoPlaceholder}>Photos coming soon</span>}<span className={styles.intent}><CardIcon name="home" />For {property.intent === "sale" ? "sale" : property.intent}</span></>;
  return <article className={styles.card}>
    {agencySlug ? <Link href={detailHref} className={`${styles.photo} ${styles.photoTrigger}`} aria-label={`View ${property.title}`}>{photoContent}</Link> : <button type="button" className={`${styles.photo} ${styles.photoTrigger}`} onClick={() => setDetailsOpen(true)} aria-label={`View ${property.title}`}>{photoContent}</button>}
    <div className={styles.cardBody}>
      <p className={styles.price}>{money(property.price)}{property.intent === "rent" && <small> / month</small>}</p>
      <h2>{agencySlug ? <Link className={styles.titleButton} href={detailHref}>{property.title}</Link> : <button type="button" className={styles.titleButton} onClick={() => setDetailsOpen(true)}>{property.title}</button>}</h2>
      <p className={styles.location}><CardIcon name="location" />{property.locality}, {property.city}</p>
      <div className={styles.specs} aria-label="Property details"><span><CardIcon name="bed" /><b>{property.beds}</b> {property.beds === 1 ? "bed" : "beds"}</span><span><CardIcon name="bath" /><b>{property.baths}</b> {property.baths === 1 ? "bath" : "baths"}</span><span><CardIcon name="area" /><b>{property.area.toLocaleString("en-IN")}</b> sq ft</span></div>
      <footer><span>{property.agency_name}</span>{agencySlug ? <Link className={styles.viewButton} href={detailHref}>View details →</Link> : <button type="button" className={styles.viewButton} onClick={() => setDetailsOpen(true)}>View details →</button>}</footer>
    </div>
    {detailsOpen && <PropertyDetailsDialog property={{ ...property, publicView: true }} onClose={() => setDetailsOpen(false)} />}
  </article>;
}
