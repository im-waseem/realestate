"use client";

import { useState } from "react";
import { propertyStatus } from "@/app/actions";
import { PropertyDetailsDialog } from "@/components/property-details-dialog";
import type { Property } from "@/lib/db";

type AgencyProperty = Property & { agency_name?: string };

export function AgencyPropertyList({ properties }: { properties: AgencyProperty[] }) {
  const [selected, setSelected] = useState<AgencyProperty | null>(null);
  const [rows, setRows] = useState(properties);
  const [pending, setPending] = useState("");
  const [message, setMessage] = useState("");
  const publishedCount = rows.filter(property => property.status === "published").length;
  const customerListingCount = rows.filter(property => property.status === "published" && ["sale", "rent"].includes(property.intent)).length;

  async function publishListing(property: AgencyProperty) {
    const form = new FormData();
    form.set("id", property.id);
    form.set("status", "active");
    setPending(property.id);
    setMessage("");
    try {
      const result = await propertyStatus(form);
      if (result.ok) setRows(current => current.map(row => row.id === property.id ? { ...row, status: "published" } : row));
      setMessage(result.message);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Unable to publish listing.");
    } finally {
      setPending("");
    }
  }

  if (!properties.length) return <p className="empty">This agency has no properties yet.</p>;
  return <>
    <div className="agency-catalog-admin-summary">
      <span>{rows.length} total | {publishedCount} published | {customerListingCount} live in customer catalog</span>
    </div>
    <ul>{rows.map(property => (
      <li key={property.id}>
        <span>
          <button type="button" className="text-button" onClick={() => setSelected(property)}>{property.title}</button>
          <small>{property.locality}, {property.city}</small>
        </span>
        <span className={`badge ${property.status === "published" && ["sale", "rent"].includes(property.intent) ? "approved" : property.status}`}>
          {property.status !== "published" ? property.status : !["sale", "rent"].includes(property.intent) ? `${property.intent} - not in public catalog` : "Live in customer catalog"}
        </span>
        {["draft", "pending"].includes(property.status)
          ? <button type="button" className="text-button" disabled={pending === property.id} onClick={() => void publishListing(property)}>{pending === property.id ? "Publishing..." : "Publish listing"}</button>
          : null}
      </li>
    ))}</ul>
    {message && <p role="status" className="muted">{message}</p>}
    {selected && <PropertyDetailsDialog property={selected} onClose={() => setSelected(null)} />}
  </>;
}
