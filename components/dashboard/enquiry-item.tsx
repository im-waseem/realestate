"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { deleteLead, saveLead } from "@/app/actions";
import { ConfirmDeleteButton } from "@/components/confirm-delete-button";
import { EnquiryEditCode } from "@/components/dashboard/enquiry-edit-code";
import type { Lead } from "@/lib/db";
import { buildWhatsAppRentMessage, type RentalShareProperty } from "@/lib/whatsapp-rent-message";
import styles from "./enquiry-item.module.css";

const stages = ["new", "contacted", "visit", "closed", "lost", "visit scheduled", "negotiating"];
const intents = ["buy", "sell", "rent", "lease"];
const sources = [["walk_in", "Walk-in"], ["phone", "Phone call"], ["website", "Website"], ["referral", "Referral"], ["other", "Other"]];

const statusBadge: Record<string, string> = {
  new: "badgeNew",
  contacted: "badgeContacted",
  "visit scheduled": "badgeVisit",
  visit: "badgeVisit",
  negotiating: "badgeNegotiating",
  closed: "badgeClosed",
  lost: "badgeLost",
};

// Show only the last 4 digits of a phone number for table-list privacy.
function maskPhone(phone: string) {
  const digits = phone.replace(/\D/g, "");
  if (digits.length <= 4) return phone;
  return `**** **** ${digits.slice(-4)}`;
}

// Short customer reference so the agency can still identify each enquiry
// without exposing the full name in the table list.
function customerRef(id: string) {
  return `CUST-${id.slice(-6).toUpperCase()}`;
}

interface EnquiryRowProps {
  lead: Lead & { agency_name?: string; property_title?: string; assignee_name?: string };
  isOpen?: boolean;
  onOpen: () => void;
}

export function EnquiryRow({ lead, isOpen, onOpen }: EnquiryRowProps) {
  return (
    <tr className={`${styles.row} ${isOpen ? styles.rowOpen : ""}`}>
      <td className={`${styles.cell} ${styles.cellCustomer}`} data-label="Customer">
        <span className={styles.avatar} aria-hidden="true">
          {lead.name.split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]).join("").toUpperCase()}
        </span>
        <span className={styles.customerCopy}>
          <strong className={styles.customerRef}>{customerRef(lead.id)}</strong>
          <small className={styles.customerInitials}>
            {lead.name.split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]).join("").toUpperCase()}
          </small>
          {lead.property_title && <small className={styles.customerInitials}>{lead.property_title}</small>}
        </span>
      </td>
      <td className={`${styles.cell} ${styles.cellAgency}`} data-label="Assignee">
        <span>{lead.assignee_name || <span className={styles.muted}>Unassigned</span>}</span>
        {lead.agency_name && <small className={styles.muted}>{lead.agency_name}</small>}
      </td>
      <td className={`${styles.cell} ${styles.cellContact}`} data-label="Contact">
        <span className={styles.maskedPhone}>{maskPhone(lead.phone)}</span>
      </td>
      <td className={`${styles.cell} ${styles.cellIntent}`} data-label="Looking to">
        <span className={`${styles.badge} ${styles.badgeIntent}`}>{lead.intent}</span>
      </td>
      <td className={`${styles.cell} ${styles.cellStatus}`} data-label="Progress">
        <span className={`${styles.badge} ${styles[statusBadge[lead.status] ?? "badgeNew"] as keyof typeof styles}`}>
          {lead.status}
        </span>
      </td>
      <td className={`${styles.cell} ${styles.cellActions}`} data-label="Details">
        <div className={styles.actions}>
          <button type="button" className={styles.openButton} onClick={onOpen} aria-label={`View enquiry details for ${lead.name}`}>
            View details
          </button>
        </div>
      </td>
    </tr>
  );
}

interface EnquiryDialogProps {
  lead: Lead & { agency_name?: string; property_title?: string; assignee_name?: string };
  assignees: { id: string; name: string }[];
  properties: (RentalShareProperty & { id: string; agency_id: string; status: string })[];
  homeLoansEnabled: boolean;
  loansEnabled?: boolean;
  canShareRental?: boolean;
  open: boolean;
  onClose: () => void;
}

export function EnquiryDialog({ lead, open, onClose, assignees, properties, homeLoansEnabled, loansEnabled = false, canShareRental = false }: EnquiryDialogProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  const rentalProperties = properties.filter((property) => (property.intent === "rent" || property.intent === "lease") && property.status === "published");
  const preferredPropertyId = rentalProperties.some((property) => property.id === lead.property_id) ? lead.property_id || "" : rentalProperties[0]?.id || "";
  const [sharePropertyId, setSharePropertyId] = useState(preferredPropertyId);
  const selectedPropertyId = rentalProperties.some((property) => property.id === sharePropertyId) ? sharePropertyId : preferredPropertyId;
  const shareProperty = rentalProperties.find((property) => property.id === selectedPropertyId);

  useEffect(() => {
    if (open) dialog.current?.showModal();
    else if (dialog.current?.open) dialog.current.close();
  }, [open]);

  return (
    <dialog
      ref={dialog}
      className={styles.dialog}
      aria-labelledby={`enquiry-title-${lead.id}`}
      onClose={onClose}
      onClick={(event) => {
        if (event.target === dialog.current) onClose();
      }}
    >
      <div className={styles.dialogHeader}>
        <div>
          <p className="kicker">CUSTOMER ENQUIRY</p>
          <h2 id={`enquiry-title-${lead.id}`}>{lead.name}</h2>
          {lead.agency_name && <p className={styles.agency}>{lead.agency_name}</p>}
        </div>
        <button type="button" className={styles.closeButton} onClick={onClose} aria-label="Close enquiry details">
          ×
        </button>
      </div>

      <div className={styles.contact}>
        <a href={`tel:${lead.phone}`}>{lead.phone}</a>
        {lead.email && <a href={`mailto:${lead.email}`}>{lead.email}</a>}
      </div>
      <div className={styles.detailsTags}>
        <span className={`${styles.badge} ${styles.badgeIntent}`}>{lead.intent}</span>
        <span className={`${styles.badge} ${styles[statusBadge[lead.status] ?? "badgeNew"] as keyof typeof styles}`}>
          {lead.status}
        </span>
      </div>
      {lead.source === "website" && !lead.property_id && <EnquiryEditCode leadId={lead.id} agencyId={lead.agency_id} />}
      {homeLoansEnabled && <Link className="btn small" href={`/dashboard/home-loans/new?source_lead_id=${encodeURIComponent(lead.id)}`}>
        Request home loan
      </Link>}
      {loansEnabled && <Link className="btn small" href={`/dashboard/loans/new?source_lead_id=${encodeURIComponent(lead.id)}`}>Request loan</Link>}
      {canShareRental && ["rent", "lease"].includes(lead.intent.toLowerCase()) && rentalProperties.length > 0 && <section className={styles.whatsappShare}>
        <p className="kicker">SHARE RENT DETAILS</p>
        <h3>Prepare a WhatsApp message</h3>
        <label>Choose your rental listing<select value={shareProperty?.id || ""} onChange={(event) => setSharePropertyId(event.target.value)}>
          {rentalProperties.map((property) => <option key={property.id} value={property.id}>{property.title} · {property.locality}, {property.city}</option>)}
        </select></label>
        {shareProperty && <>
          <pre className={styles.whatsappPreview}>{buildWhatsAppRentMessage(lead.name, lead.agency_name || "", shareProperty)}</pre>
          {(() => {
            const phone = lead.phone.replace(/\D/g, "");
            const whatsappPhone = phone.length === 10 ? `91${phone}` : phone.startsWith("0") && phone.length === 11 ? `91${phone.slice(1)}` : phone;
            const href = `https://wa.me/${whatsappPhone}?text=${encodeURIComponent(buildWhatsAppRentMessage(lead.name, lead.agency_name || "", shareProperty))}`;
            return whatsappPhone.length >= 10 && whatsappPhone.length <= 15
              ? <a className="btn small" href={href} target="_blank" rel="noreferrer">Open WhatsApp draft</a>
              : <p role="alert">Add a valid customer phone number before opening WhatsApp.</p>;
          })()}
          <small>Review and send the message in WhatsApp. Only the agency&apos;s rental details are included; owner contacts and the exact address are left out.</small>
        </>}
      </section>}
      {lead.client_address && <p className={styles.requirements}><strong>Client area:</strong> {lead.client_address}</p>}
      <p className={styles.requirements}><strong>Property:</strong> {lead.property_title || "No property selected"}</p>
      <p className={styles.notes}><strong>Source:</strong> {sources.find(([value]) => value === lead.source)?.[1] || "Other"}</p>
      <p className={styles.requirements}><strong>Message:</strong> {lead.requirements}</p>
      {lead.notes && <p className={styles.notes}><strong>Internal notes:</strong> {lead.notes}</p>}

      <form action={saveLead} className={styles.form}>
        <input type="hidden" name="id" value={lead.id} />
        <label>Customer name<input name="name" defaultValue={lead.name} maxLength={100} required /></label>
        <div className={styles.formGrid}>
          <label>Phone<input name="phone" type="tel" defaultValue={lead.phone} maxLength={25} required /></label>
          <label>Email (optional)<input name="email" type="email" defaultValue={lead.email} maxLength={254} /></label>
        </div>
        <label>Client area or address<input name="client_address" defaultValue={lead.client_address} maxLength={500} /></label>
        <label>Enquiry source<select name="source" defaultValue={lead.source}>{sources.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
        <label>Looking to<select name="intent" defaultValue={lead.intent}>{intents.map((intent) => <option key={intent}>{intent}</option>)}</select></label>
        <label>Requirements<textarea name="requirements" defaultValue={lead.requirements} maxLength={2000} required /></label>
        <label>Property<select name="property_id" defaultValue={lead.property_id || ""}><option value="">No property selected</option>{properties.map((property) => <option key={property.id} value={property.id}>{property.title}</option>)}</select></label>
        <label>Assignee<select name="assigned_to" defaultValue={lead.assigned_to || ""}><option value="">Unassigned</option>{assignees.map((person) => <option key={person.id} value={person.id}>{person.name}</option>)}</select></label>
        <label>Progress<select name="status" defaultValue={lead.status}>{stages.map((stage) => <option key={stage}>{stage}</option>)}</select></label>
        <label>Internal notes<textarea name="notes" defaultValue={lead.notes || ""} maxLength={4000} /></label>
        <div className={styles.actions}>
          <button type="submit" className="btn small">Save enquiry</button>
        </div>
      </form>

      <form action={deleteLead} className={styles.deleteForm}>
        <input type="hidden" name="id" value={lead.id} />
        <ConfirmDeleteButton confirmMessage={`Delete the enquiry from ${lead.name}? This cannot be undone.`}>
          Delete enquiry
        </ConfirmDeleteButton>
      </form>
    </dialog>
  );
}
