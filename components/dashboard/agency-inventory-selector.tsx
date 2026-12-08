"use client";

import { useMemo, useState } from "react";
import type { Property } from "@/lib/db";
import { PropertyTable } from "@/components/dashboard/property-table";
import { UiIcon } from "@/components/ui-icon";

type AgencyOption = { id: string; name: string; status?: string };
type InventoryProperty = Property & { agency_name?: string };

export function AgencyInventorySelector({ agencies, properties }: { agencies: AgencyOption[]; properties: InventoryProperty[] }) {
  const [agencyId, setAgencyId] = useState("");
  const visibleProperties = useMemo(() => agencyId ? properties.filter((property) => property.agency_id === agencyId) : properties, [agencyId, properties]);
  const selectedAgency = agencies.find((agency) => agency.id === agencyId);

  return <div className="agency-inventory-browser">
    <div className="agency-inventory-browser-head">
      <span className="agency-inventory-illustration" aria-hidden="true">
        <svg viewBox="0 0 72 72" fill="none">
          <path d="M9 60h54M14 59V31l14-10 14 10v28M42 59V17l15-9v51" />
          <path d="M20 38h5m-5 9h5m8-9h3m-3 9h3m13-27h4m-4 8h4m-4 8h4m-4 8h4m-4 8h4" />
          <path className="agency-inventory-illustration-accent" d="M21 59V51h9v8m15-40 12-8" />
          <circle className="agency-inventory-illustration-dot" cx="56" cy="58" r="7" />
          <path className="agency-inventory-illustration-check" d="m53 58 2 2 4-5" />
        </svg>
      </span>
      <div className="agency-inventory-browser-copy">
        <p className="kicker">AGENCY INVENTORY</p>
        <h3>Choose an agency to view its listings</h3>
        <p className="muted">Filter the property table by agency. You can still search, sort, edit, and update listings below.</p>
      </div>
      <label className="agency-inventory-select"><span>Agency</span><select aria-label="Filter inventory by agency" value={agencyId} onChange={(event) => setAgencyId(event.target.value)}>
        <option value="">All agencies ({properties.length})</option>
        {agencies.map((agency) => {
          const count = properties.filter((property) => property.agency_id === agency.id).length;
          return <option key={agency.id} value={agency.id}>{agency.name} · {count} {count === 1 ? "listing" : "listings"}</option>;
        })}
      </select></label>
    </div>
    <div className="agency-inventory-current" aria-live="polite">
      <span className="agency-inventory-current-icon" aria-hidden="true"><UiIcon name="home" size={16} /></span>
      <span><strong>{selectedAgency?.name || "All agency listings"}</strong><small>{visibleProperties.length} {visibleProperties.length === 1 ? "property" : "properties"} shown</small></span>
      {agencyId && <button type="button" className="text-button" onClick={() => setAgencyId("")}>Show all agencies</button>}
    </div>
    <PropertyTable properties={visibleProperties} isAdmin />
  </div>;
}
