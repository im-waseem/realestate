"use client";

import styles from "./property-share-actions.module.css";
import { useToast } from "@/components/dashboard/toaster";
import { useEffect, useState } from "react";

type ShareableProperty = {
  id?: string;
  title: string;
  intent: string;
  type: string;
  price: number;
  beds: number;
  baths: number;
  area: number;
  locality: string;
  city: string;
  address?: string;
  description?: string | null;
  amenities?: string | null;
  furnishing?: string | null;
  floor_number?: number | null;
  total_floors?: number | null;
  car_parking?: number | null;
  two_wheeler_parking?: number | null;
  age_years?: number | null;
  security_deposit?: number | null;
  maintenance_fee?: number | null;
  available_from?: string | null;
  images?: string | null;
  lat?: number | null;
  lng?: number | null;
  map_lat?: number | null;
  map_lng?: number | null;
};

const money = (value: number) => new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  maximumFractionDigits: 0,
}).format(value);

function detailsText(property: ShareableProperty, origin = "") {
  const intent = property.intent === "sale" ? "For sale" : property.intent === "rent" ? "For rent" : "For lease";
  const details = [
    `Property: ${property.title}`,
    property.id ? `Property ID: ${property.id}` : "",
    `${property.type} · ${intent}`,
    `Price: ${money(property.price)}${property.intent === "rent" || property.intent === "lease" ? " / month" : ""}`,
    `Bedrooms: ${property.beds} · Bathrooms: ${property.baths} · Area: ${property.area.toLocaleString("en-IN")} sq ft`,
    `Location: ${[property.locality, property.city].filter(Boolean).join(", ")}`,
    property.address ? `Address: ${property.address}` : "",
    property.furnishing ? `Furnishing: ${property.furnishing.replaceAll("_", " ")}` : "",
    property.floor_number !== null && property.floor_number !== undefined ? `Floor: ${property.floor_number === 0 ? "Ground" : property.floor_number}${property.total_floors ? ` of ${property.total_floors}` : ""}` : "",
    property.car_parking ? `Car parking: ${property.car_parking}` : "",
    property.two_wheeler_parking ? `Two-wheeler parking: ${property.two_wheeler_parking}` : "",
    property.age_years !== null && property.age_years !== undefined ? `Property age: ${property.age_years} years` : "",
    property.security_deposit ? `Security deposit: ${money(property.security_deposit)}` : "",
    property.maintenance_fee ? `Monthly maintenance: ${money(property.maintenance_fee)}` : "",
    property.available_from ? `Available from: ${property.available_from}` : "",
    property.amenities ? `Amenities: ${property.amenities}` : "",
    property.description ? `Details: ${property.description}` : "",
  ].filter(Boolean);

  const lat = property.map_lat ?? property.lat;
  const lng = property.map_lng ?? property.lng;
  if (lat !== null && lat !== undefined && lng !== null && lng !== undefined) {
    details.push(`Map: https://www.openstreetmap.org/?mlat=${lat}&mlon=${lng}#map=16/${lat}/${lng}`);
  }

  if (property.images) {
    try {
      const images = JSON.parse(property.images) as string[];
      const urls = images.filter((url) => typeof url === "string" && url.trim()).map((url) =>
        url.startsWith("/") && origin ? `${origin}${url}` : url,
      );
      if (urls.length) details.push(`Photos:\n${urls.join("\n")}`);
    } catch {
      // Invalid photo JSON should not block sharing the rest of the listing.
    }
  }

  return `${details.join("\n")}\n\nShared by Waseem Realty`;
}

export function PropertyShareActions({ property, compact = false }: { property: ShareableProperty; compact?: boolean }) {
  const toast = useToast();
  const [origin, setOrigin] = useState("");
  useEffect(() => setOrigin(window.location.origin), []);
  const text = detailsText(property, origin);
  const subject = `${property.title} | Waseem Realty`;

  async function copyDetails() {
    try {
      await navigator.clipboard.writeText(text);
      toast("Property details copied. Owner contact details are excluded.", "success");
    } catch {
      toast("Could not copy details. Check clipboard permission and try again.", "error");
    }
  }

  return <div className={`${styles.actions} ${compact ? styles.compact : ""}`} aria-label="Share property details">
    <a className={styles.whatsapp} href={`https://wa.me/?text=${encodeURIComponent(text)}`} target="_blank" rel="noreferrer">Share on WhatsApp</a>
    <a className={styles.email} href={`https://mail.google.com/mail/?view=cm&fs=1&su=${encodeURIComponent(subject)}&body=${encodeURIComponent(text)}`} target="_blank" rel="noreferrer">Share by Gmail</a>
    <button className={styles.copy} type="button" onClick={copyDetails}>Copy details</button>
  </div>;
}
