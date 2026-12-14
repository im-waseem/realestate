"use client";

import Link from "next/link";
import { useCallback, useState } from "react";
import { useToast } from "@/components/dashboard/toaster";
import {
  CONSENT_PURPOSES,
  CONSENT_SOURCES,
  CUSTOMER_TYPES,
  type CsvImportPreviewRow,
  type EnrichedWhatsAppContact,
  type WhatsAppConsentPurpose,
} from "@/lib/whatsapp/types";
import styles from "./whatsapp-marketing.module.css";

type InitialContactsPayload = {
  contacts: EnrichedWhatsAppContact[];
  totalCount: number;
  totalContactsInWorkspace: number;
  optedOutCount: number;
  marketingEligibleCount: number;
  page: number;
  pageSize: number;
  totalPages: number;
};

type SegmentSummary = {
  purpose: WhatsAppConsentPurpose;
  matchedAttributeCount: number;
  eligibleCount: number;
  excludedOptedOutCount: number;
  excludedMissingConsentCount: number;
};

function formatLabel(raw: string) {
  return raw.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
}

function consentTone(status: string) {
  if (status === "granted") return styles.pillSuccess;
  if (status === "revoked" || status === "denied") return styles.pillDanger;
  return styles.pill;
}

export function WhatsAppContactsClient({
  initialData,
  agencyName,
  canManageIntegration = false,
}: {
  initialData: InitialContactsPayload;
  agencyName: string;
  canManageIntegration?: boolean;
}) {
  const toast = useToast();
  const [data, setData] = useState<InitialContactsPayload>(initialData);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Search & audience segmentation filters
  const [search, setSearch] = useState("");
  const [customerType, setCustomerType] = useState("");
  const [optedOut, setOptedOut] = useState<"all" | "active" | "opted_out">("all");
  const [preferredLocation, setPreferredLocation] = useState("");
  const [budgetMin, setBudgetMin] = useState("");
  const [budgetMax, setBudgetMax] = useState("");
  const [propertyType, setPropertyType] = useState("");
  const [bedrooms, setBedrooms] = useState("");
  const [tag, setTag] = useState("");
  const [consentPurpose, setConsentPurpose] = useState<WhatsAppConsentPurpose | "">("");
  const [segmentPreview, setSegmentPreview] = useState<SegmentSummary | null>(null);

  // Selected contact for Edit / Consent Ledger drawer
  const [selectedContact, setSelectedContact] = useState<EnrichedWhatsAppContact | null>(
    initialData.contacts[0] ?? null,
  );
  const [showAddForm, setShowAddForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);

  // Contact form fields
  const [formName, setFormName] = useState("");
  const [formPhone, setFormPhone] = useState("");
  const [formCustomerType, setFormCustomerType] = useState<(typeof CUSTOMER_TYPES)[number]>("buyer");
  const [formTags, setFormTags] = useState("");
  const [formLocations, setFormLocations] = useState("");
  const [formBudgetMin, setFormBudgetMin] = useState("");
  const [formBudgetMax, setFormBudgetMax] = useState("");
  const [formPropertyType, setFormPropertyType] = useState("");
  const [formBedrooms, setFormBedrooms] = useState("");

  // Consent ledger form fields
  const [consentPurposeForm, setConsentPurposeForm] =
    useState<WhatsAppConsentPurpose>("property_marketing");
  const [consentSourceForm, setConsentSourceForm] =
    useState<(typeof CONSENT_SOURCES)[number]>("written_form");
  const [consentVersionForm, setConsentVersionForm] = useState("v1");
  const [consentEvidenceForm, setConsentEvidenceForm] = useState("");
  const [reoptInConfirmed, setReoptInConfirmed] = useState(false);

  // CSV Import drawer
  const [showCsvPanel, setShowCsvPanel] = useState(false);
  const [csvText, setCsvText] = useState(
    "name,phone,customer_type,preferred_locations,budget_min,budget_max,property_type,bedrooms,tags\n",
  );
  const [csvPreview, setCsvPreview] = useState<{
    rows: CsvImportPreviewRow[];
    summary: {
      totalRows: number;
      validCount: number;
      duplicateCount: number;
      invalidCount: number;
      consentGrantedCount: number;
    };
  } | null>(null);

  const buildFilterQuery = useCallback(
    (targetPage = 1) => {
      const params = new URLSearchParams();
      if (search.trim()) params.set("search", search.trim());
      if (customerType) params.set("customerType", customerType);
      if (optedOut !== "all") params.set("optedOut", optedOut);
      if (preferredLocation.trim()) params.set("preferredLocation", preferredLocation.trim());
      if (budgetMin.trim()) params.set("budgetMin", budgetMin.trim());
      if (budgetMax.trim()) params.set("budgetMax", budgetMax.trim());
      if (propertyType.trim()) params.set("propertyType", propertyType.trim());
      if (bedrooms.trim()) params.set("bedrooms", bedrooms.trim());
      if (tag.trim()) params.set("tag", tag.trim());
      if (consentPurpose) params.set("consentPurpose", consentPurpose);
      params.set("page", String(targetPage));
      params.set("pageSize", String(data.pageSize || 25));
      return params;
    },
    [
      bedrooms,
      budgetMax,
      budgetMin,
      consentPurpose,
      customerType,
      data.pageSize,
      optedOut,
      preferredLocation,
      propertyType,
      search,
      tag,
    ],
  );

  const reloadContacts = useCallback(
    async (targetPage = 1, keepSelectedId?: string) => {
      setLoading(true);
      setErrorMsg(null);
      try {
        const params = buildFilterQuery(targetPage);
        const res = await fetch(`/api/marketing/whatsapp/contacts?${params.toString()}`, {
          cache: "no-store",
        });
        const json = (await res.json()) as InitialContactsPayload & { error?: string };
        if (!res.ok) throw new Error(json.error || "Unable to load contacts.");
        setData(json);
        setSelectedContact((prevSelected) => {
          const targetId = keepSelectedId || prevSelected?.id;
          if (!targetId) return json.contacts[0] ?? null;
          return json.contacts.find((c) => c.id === targetId) ?? json.contacts[0] ?? null;
        });
      } catch (err) {
        const msg = err instanceof Error ? err.message : "Unable to load contacts.";
        setErrorMsg(msg);
      } finally {
        setLoading(false);
      }
    },
    [buildFilterQuery],
  );

  const runSegmentationPreview = async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const params = buildFilterQuery(1);
      params.set("segment", "1");
      if (!params.get("consentPurpose")) {
        params.set("consentPurpose", "property_marketing");
      }
      const res = await fetch(`/api/marketing/whatsapp/contacts?${params.toString()}`, {
        cache: "no-store",
      });
      const json = (await res.json()) as SegmentSummary & { error?: string };
      if (!res.ok) throw new Error(json.error || "Unable to evaluate audience segment.");
      setSegmentPreview(json);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Unable to preview segment.");
    } finally {
      setLoading(false);
    }
  };

  const openAddContact = () => {
    setEditingId(null);
    setFormName("");
    setFormPhone("");
    setFormCustomerType("buyer");
    setFormTags("");
    setFormLocations("");
    setFormBudgetMin("");
    setFormBudgetMax("");
    setFormPropertyType("");
    setFormBedrooms("");
    setShowAddForm(true);
  };

  const openEditContact = (contact: EnrichedWhatsAppContact) => {
    const prefs = contact.property_preferences || {};
    setEditingId(contact.id);
    setFormName(contact.name);
    setFormPhone(contact.phone_number);
    setFormCustomerType(contact.customer_type);
    setFormTags(contact.tags.join(", "));
    setFormLocations(contact.preferred_locations.join(", "));
    setFormBudgetMin(contact.budget_min !== null ? String(contact.budget_min) : "");
    setFormBudgetMax(contact.budget_max !== null ? String(contact.budget_max) : "");
    setFormPropertyType(typeof prefs.property_type === "string" ? prefs.property_type : "");
    setFormBedrooms(typeof prefs.bedrooms === "number" ? String(prefs.bedrooms) : "");
    setShowAddForm(true);
  };

  const handleSaveContact = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setErrorMsg(null);
    try {
      const body = {
        ...(editingId ? { id: editingId } : {}),
        name: formName,
        phone: formPhone,
        customer_type: formCustomerType,
        tags: formTags.split(",").map((v) => v.trim()).filter(Boolean),
        preferred_locations: formLocations.split(",").map((v) => v.trim()).filter(Boolean),
        budget_min: formBudgetMin.trim() ? Number(formBudgetMin) : null,
        budget_max: formBudgetMax.trim() ? Number(formBudgetMax) : null,
        property_type: formPropertyType.trim(),
        bedrooms: formBedrooms.trim() ? Number(formBedrooms) : null,
      };
      const res = await fetch("/api/marketing/whatsapp/contacts", {
        method: editingId ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const json = (await res.json()) as { contact?: { id: string }; error?: string };
      if (!res.ok) throw new Error(json.error || "Unable to save contact.");
      setShowAddForm(false);
      await reloadContacts(1, json.contact?.id);
      toast(editingId ? "Contact updated." : "WhatsApp contact saved.", "success");
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Unable to save contact.";
      setErrorMsg(msg);
      toast(msg, "error");
    } finally {
      setLoading(false);
    }
  };

  const handleSyncCrmLeads = async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await fetch("/api/marketing/whatsapp/contacts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "sync_crm_leads" }),
      });
      const json = (await res.json()) as {
        created?: number;
        linkedExisting?: number;
        error?: string;
      };
      if (!res.ok) throw new Error(json.error || "Unable to sync CRM leads.");
      await reloadContacts(1);
      toast(
        `CRM sync complete: ${json.created || 0} created, ${json.linkedExisting || 0} linked (no auto marketing consent).`,
        "success",
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Unable to sync CRM leads.";
      setErrorMsg(msg);
      toast(msg, "error");
    } finally {
      setLoading(false);
    }
  };

  const handleConsentAction = async (action: "grant" | "revoke", purposeOverride?: WhatsAppConsentPurpose) => {
    if (!selectedContact) return;
    setLoading(true);
    setErrorMsg(null);
    try {
      const purpose = purposeOverride || consentPurposeForm;
      const res = await fetch("/api/marketing/whatsapp/contacts/consent", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contactId: selectedContact.id,
          purpose,
          action,
          consentSource: action === "revoke" ? "admin_recorded" : consentSourceForm,
          consentTextVersion: consentVersionForm || "v1",
          evidenceReference:
            consentEvidenceForm.trim() ||
            (action === "revoke" ? `Revoked by agency user (${purpose})` : ""),
          reoptInConfirmed,
        }),
      });
      const json = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(json.error || "Unable to update consent.");
      setConsentEvidenceForm("");
      setReoptInConfirmed(false);
      await reloadContacts(data.page, selectedContact.id);
      toast(
        action === "grant"
          ? `Consent recorded for ${formatLabel(purpose)}.`
          : `Consent revoked & suppressed for ${formatLabel(purpose)}.`,
        action === "grant" ? "success" : "info",
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Unable to update consent.";
      setErrorMsg(msg);
      toast(msg, "error");
    } finally {
      setLoading(false);
    }
  };

  const handleCsvPreview = async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await fetch("/api/marketing/whatsapp/contacts/import", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode: "preview", csvText }),
      });
      const json = (await res.json()) as {
        rows?: CsvImportPreviewRow[];
        summary?: {
          totalRows: number;
          validCount: number;
          duplicateCount: number;
          invalidCount: number;
          consentGrantedCount: number;
        };
        error?: string;
      };
      if (!res.ok || !json.rows || !json.summary) {
        throw new Error(json.error || "Unable to validate CSV.");
      }
      setCsvPreview({ rows: json.rows, summary: json.summary });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Unable to preview CSV.");
    } finally {
      setLoading(false);
    }
  };

  const handleCsvCommit = async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await fetch("/api/marketing/whatsapp/contacts/import", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode: "commit", csvText }),
      });
      const json = (await res.json()) as {
        importedCount?: number;
        skippedDuplicates?: number;
        error?: string;
      };
      if (!res.ok) throw new Error(json.error || "Unable to commit CSV import.");
      setCsvPreview(null);
      setShowCsvPanel(false);
      await reloadContacts(1);
      toast(
        `Imported ${json.importedCount || 0} contacts without marketing consent (${json.skippedDuplicates || 0} duplicates skipped).`,
        "success",
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Unable to import CSV.";
      setErrorMsg(msg);
      toast(msg, "error");
    } finally {
      setLoading(false);
    }
  };

  const handleCsvFileUpload = async (file: File | undefined) => {
    if (!file) return;
    const text = await file.text();
    setCsvText(text);
    setCsvPreview(null);
  };

  const exportUrl = `/api/marketing/whatsapp/contacts/export?${buildFilterQuery(1).toString()}`;

  return (
    <div className={styles.page}>
      <section className={`panel ${styles.header}`}>
        <div>
          <p className="kicker">WHATSAPP WORKSPACE · CONTACTS &amp; CONSENT LEDGER</p>
          <h1 className={styles.title}>
            Contacts &amp; <em>opt-in ledger.</em>
          </h1>
          <p className="muted" style={{ margin: 0 }}>
            {agencyName} · Manage E.164 WhatsApp contacts, purpose-specific consent evidence, and audience segments.
          </p>
        </div>
        <div className={styles.actions}>
          <button type="button" className="btn small workspace-secondary" disabled={loading} onClick={() => void handleSyncCrmLeads()}>
            Sync CRM leads
          </button>
          <button
            type="button"
            className="btn small workspace-secondary"
            onClick={() => setShowCsvPanel((v) => !v)}
          >
            Import CSV
          </button>
          <a className="btn small workspace-secondary" href={exportUrl}>
            Export CSV
          </a>
          <button type="button" className="btn small" onClick={openAddContact}>
            + Add contact
          </button>
        </div>
      </section>

      <nav aria-label="WhatsApp Workspace Sections" className={styles.subnav}>
        <Link className={styles.subnavLink} href="/dashboard/marketing/whatsapp">
          Overview
        </Link>
        <Link className={`${styles.subnavLink} ${styles.subnavLinkActive}`} href="/dashboard/marketing/whatsapp/contacts">
          Contacts &amp; Consent
        </Link>
        <Link className={styles.subnavLink} href="/dashboard/marketing/whatsapp/templates">
          Meta Templates
        </Link>
        <Link className={styles.subnavLink} href="/dashboard/marketing/whatsapp/inbox">
          Agency Inbox
        </Link>
        {canManageIntegration && (
          <Link className={styles.subnavLink} href="/dashboard/settings/integrations/whatsapp">
            Meta Connection Settings
          </Link>
        )}
      </nav>

      {errorMsg && (
        <div className={styles.bannerError} role="alert">
          <span>{errorMsg}</span>
          <button type="button" className="btn small workspace-secondary" onClick={() => setErrorMsg(null)}>
            Dismiss
          </button>
        </div>
      )}

      <section className={styles.statsGrid} aria-label="Contact & Consent Summary">
        <article className={`panel ${styles.statCard}`}>
          <span>Workspace contacts</span>
          <strong>{data.totalContactsInWorkspace}</strong>
        </article>
        <article className={`panel ${styles.statCard}`}>
          <span>Property marketing eligible</span>
          <strong>{data.marketingEligibleCount}</strong>
        </article>
        <article className={`panel ${styles.statCard}`}>
          <span>Opted out / suppressed</span>
          <strong>{data.optedOutCount}</strong>
        </article>
        <article className={`panel ${styles.statCard}`}>
          <span>Matching current view</span>
          <strong>{data.totalCount}</strong>
        </article>
      </section>

      {showAddForm && (
        <section className="panel" style={{ padding: "20px" }}>
          <form onSubmit={handleSaveContact} className={styles.stackMd}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <h2 style={{ margin: 0 }}>{editingId ? "Edit WhatsApp contact" : "Add WhatsApp contact"}</h2>
              <button type="button" className="btn small workspace-secondary" onClick={() => setShowAddForm(false)}>
                Close
              </button>
            </div>
            <div className={styles.formGrid}>
              <label>
                Full name
                <input required value={formName} onChange={(e) => setFormName(e.target.value)} placeholder="Ananya Gowda" />
              </label>
              <label>
                WhatsApp phone (E.164 / IN mobile)
                <input required value={formPhone} onChange={(e) => setFormPhone(e.target.value)} placeholder="+91 98450 12345" />
              </label>
              <label>
                Customer category
                <select value={formCustomerType} onChange={(e) => setFormCustomerType(e.target.value as (typeof CUSTOMER_TYPES)[number])}>
                  {CUSTOMER_TYPES.map((type) => (
                    <option key={type} value={type}>{formatLabel(type)}</option>
                  ))}
                </select>
              </label>
              <label>
                Preferred locations (comma-separated)
                <input value={formLocations} onChange={(e) => setFormLocations(e.target.value)} placeholder="Whitefield, Indiranagar" />
              </label>
              <label>
                Min budget (INR)
                <input type="number" min="0" value={formBudgetMin} onChange={(e) => setFormBudgetMin(e.target.value)} />
              </label>
              <label>
                Max budget (INR)
                <input type="number" min="0" value={formBudgetMax} onChange={(e) => setFormBudgetMax(e.target.value)} />
              </label>
              <label>
                Preferred property type
                <input value={formPropertyType} onChange={(e) => setFormPropertyType(e.target.value)} placeholder="Apartment" />
              </label>
              <label>
                Bedrooms (BHK)
                <input type="number" min="0" max="20" value={formBedrooms} onChange={(e) => setFormBedrooms(e.target.value)} />
              </label>
              <label>
                Tags (comma-separated)
                <input value={formTags} onChange={(e) => setFormTags(e.target.value)} placeholder="vip, hot_lead" />
              </label>
            </div>
            <p className="muted" style={{ margin: 0, fontSize: "0.86rem" }}>
              Saving a contact does not grant marketing consent. Use the Consent Ledger panel to record explicit opt-in evidence.
            </p>
            <div style={{ display: "flex", justifyContent: "flex-end", gap: "10px" }}>
              <button type="submit" className="btn small" disabled={loading}>
                {editingId ? "Update contact" : "Save contact"}
              </button>
            </div>
          </form>
        </section>
      )}

      {showCsvPanel && (
        <section className="panel" style={{ padding: "20px", display: "grid", gap: "14px" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "10px" }}>
            <div>
              <p className="kicker">COMPLIANCE-SAFE CSV IMPORT</p>
              <h2 style={{ margin: "2px 0" }}>Preview &amp; import contacts</h2>
              <p className="muted" style={{ margin: 0 }}>
                Imported contacts start as <strong>marketing-ineligible</strong> (zero consent rows created automatically).
              </p>
            </div>
            <button type="button" className="btn small workspace-secondary" onClick={() => setShowCsvPanel(false)}>
              Close
            </button>
          </div>
          <label>
            Upload .csv file (max 1 MB, 2,000 rows) or paste CSV below
            <input type="file" accept=".csv,text/csv" onChange={(e) => void handleCsvFileUpload(e.target.files?.[0])} />
          </label>
          <textarea rows={6} value={csvText} onChange={(e) => setCsvText(e.target.value)} />
          <div style={{ display: "flex", gap: "10px", flexWrap: "wrap" }}>
            <button type="button" className="btn small workspace-secondary" disabled={loading} onClick={() => void handleCsvPreview()}>
              Validate &amp; preview CSV
            </button>
            {csvPreview && csvPreview.summary.validCount > 0 && (
              <button type="button" className="btn small" disabled={loading} onClick={() => void handleCsvCommit()}>
                Import {csvPreview.summary.validCount} valid contacts (0 auto-consents)
              </button>
            )}
          </div>
          {csvPreview && (
            <div className={styles.stackSm}>
              <p style={{ margin: 0 }}>
                Total: <strong>{csvPreview.summary.totalRows}</strong> · Valid:{" "}
                <strong>{csvPreview.summary.validCount}</strong> · Duplicates skipped:{" "}
                <strong>{csvPreview.summary.duplicateCount}</strong> · Invalid:{" "}
                <strong>{csvPreview.summary.invalidCount}</strong> · Marketing consent granted:{" "}
                <strong>{csvPreview.summary.consentGrantedCount}</strong>
              </p>
              <div className={styles.tableWrap}>
                <table className={styles.table}>
                  <thead>
                    <tr>
                      <th>Row</th>
                      <th>Name</th>
                      <th>Phone</th>
                      <th>Status</th>
                      <th>Details</th>
                    </tr>
                  </thead>
                  <tbody>
                    {csvPreview.rows.slice(0, 20).map((row) => (
                      <tr key={`${row.rowNumber}-${row.rawPhone}`}>
                        <td>{row.rowNumber}</td>
                        <td>{row.name}</td>
                        <td>{row.e164Phone || row.rawPhone}</td>
                        <td>
                          <span className={`${styles.pill} ${row.status === "valid" ? styles.pillSuccess : styles.pillWarn}`}>
                            {formatLabel(row.status)}
                          </span>
                        </td>
                        <td>{row.reason || (row.linkedLeadId ? "Links to existing CRM lead" : "Ready (no consent)")}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </section>
      )}

      <section className={`panel ${styles.filterPanel}`} aria-label="Search & Audience Segmentation">
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "10px" }}>
          <div>
            <p className="kicker">AUDIENCE SEGMENTATION &amp; FILTERS</p>
            <h2 style={{ margin: "2px 0" }}>Filter or preview eligible audience</h2>
          </div>
          <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
            <button type="button" className="btn small workspace-secondary" disabled={loading} onClick={() => void runSegmentationPreview()}>
              Evaluate eligible segment
            </button>
            <button type="button" className="btn small" disabled={loading} onClick={() => void reloadContacts(1)}>
              Apply filters
            </button>
          </div>
        </div>

        <div className={styles.filterGrid}>
          <label>
            Search name, phone, tag
            <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Whitefield, +91..." />
          </label>
          <label>
            Customer category
            <select value={customerType} onChange={(e) => setCustomerType(e.target.value)}>
              <option value="">All categories</option>
              {CUSTOMER_TYPES.map((type) => (
                <option key={type} value={type}>{formatLabel(type)}</option>
              ))}
            </select>
          </label>
          <label>
            Preferred location
            <input value={preferredLocation} onChange={(e) => setPreferredLocation(e.target.value)} placeholder="Bengaluru / Kolar" />
          </label>
          <label>
            Min budget
            <input type="number" min="0" value={budgetMin} onChange={(e) => setBudgetMin(e.target.value)} />
          </label>
          <label>
            Max budget
            <input type="number" min="0" value={budgetMax} onChange={(e) => setBudgetMax(e.target.value)} />
          </label>
          <label>
            Property type
            <input value={propertyType} onChange={(e) => setPropertyType(e.target.value)} placeholder="Apartment, Plot" />
          </label>
          <label>
            Bedrooms
            <input type="number" min="0" max="20" value={bedrooms} onChange={(e) => setBedrooms(e.target.value)} />
          </label>
          <label>
            Tag
            <input value={tag} onChange={(e) => setTag(e.target.value)} placeholder="vip" />
          </label>
          <label>
            Required consent purpose
            <select value={consentPurpose} onChange={(e) => setConsentPurpose(e.target.value as WhatsAppConsentPurpose | "")}>
              <option value="">Any consent state</option>
              {CONSENT_PURPOSES.map((p) => (
                <option key={p} value={p}>{formatLabel(p)}</option>
              ))}
            </select>
          </label>
          <label>
            Opt-out status
            <select value={optedOut} onChange={(e) => setOptedOut(e.target.value as "all" | "active" | "opted_out")}>
              <option value="all">All contacts</option>
              <option value="active">Not opted out</option>
              <option value="opted_out">Opted out only</option>
            </select>
          </label>
        </div>

        {segmentPreview && (
          <div className={styles.bannerWarn}>
            <strong>Audience segment preview ({formatLabel(segmentPreview.purpose)})</strong>
            <p style={{ margin: "4px 0 0" }}>
              Matching attributes: <strong>{segmentPreview.matchedAttributeCount}</strong> · Eligible &amp; opted-in:{" "}
              <strong>{segmentPreview.eligibleCount}</strong> · Excluded (opted-out):{" "}
              <strong>{segmentPreview.excludedOptedOutCount}</strong> · Excluded (missing consent):{" "}
              <strong>{segmentPreview.excludedMissingConsentCount}</strong>
            </p>
          </div>
        )}
      </section>

      <div className={styles.splitLayout}>
        <section className="panel" style={{ overflow: "hidden" }}>
          <div className={styles.tableWrap}>
            <table className={styles.table}>
              <thead>
                <tr>
                  <th>Contact</th>
                  <th>Category &amp; Preferences</th>
                  <th>Marketing Consent</th>
                  <th>Activity</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {data.contacts.length === 0 ? (
                  <tr>
                    <td colSpan={5} style={{ textAlign: "center", padding: "28px" }}>
                      No contacts match the selected criteria.
                    </td>
                  </tr>
                ) : (
                  data.contacts.map((contact) => {
                    const mktStatus = contact.consents.property_marketing.consent_status;
                    return (
                      <tr
                        key={contact.id}
                        className={styles.tableRowClickable}
                        onClick={() => setSelectedContact(contact)}
                      >
                        <td>
                          <strong>{contact.name}</strong>
                          <div className="muted" style={{ fontSize: "0.84rem" }}>
                            {contact.phone_number}
                          </div>
                          {contact.linkedLead && (
                            <span className={`${styles.pill} ${styles.pillInfo}`}>
                              CRM Lead: {contact.linkedLead.status}
                            </span>
                          )}
                        </td>
                        <td>
                          <div>{formatLabel(contact.customer_type)}</div>
                          {contact.preferred_locations.length > 0 && (
                            <div className="muted" style={{ fontSize: "0.82rem" }}>
                              {contact.preferred_locations.join(", ")}
                            </div>
                          )}
                        </td>
                        <td>
                          {contact.opted_out ? (
                            <span className={`${styles.pill} ${styles.pillDanger}`}>Opted Out</span>
                          ) : (
                            <span className={`${styles.pill} ${consentTone(mktStatus)}`}>
                              {mktStatus === "none" ? "No Consent" : formatLabel(mktStatus)}
                            </span>
                          )}
                        </td>
                        <td style={{ fontSize: "0.82rem" }}>
                          {contact.latestMessage ? (
                            <>
                              <div>{formatLabel(contact.latestMessage.direction)} ({formatLabel(contact.latestMessage.delivery_status)})</div>
                              <div className="muted">{new Date(contact.latestMessage.timestamp).toLocaleDateString("en-IN")}</div>
                            </>
                          ) : (
                            <span className="muted">No WhatsApp activity</span>
                          )}
                        </td>
                        <td>
                          <button
                            type="button"
                            className="btn small workspace-secondary"
                            onClick={(e) => {
                              e.stopPropagation();
                              openEditContact(contact);
                            }}
                          >
                            Edit
                          </button>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          <div className={styles.pagination}>
            <span className="muted" style={{ fontSize: "0.86rem" }}>
              Page {data.page} of {data.totalPages} ({data.totalCount} matching contacts)
            </span>
            <div style={{ display: "flex", gap: "8px" }}>
              <button
                type="button"
                className="btn small workspace-secondary"
                disabled={loading || data.page <= 1}
                onClick={() => void reloadContacts(data.page - 1)}
              >
                Previous
              </button>
              <button
                type="button"
                className="btn small workspace-secondary"
                disabled={loading || data.page >= data.totalPages}
                onClick={() => void reloadContacts(data.page + 1)}
              >
                Next
              </button>
            </div>
          </div>
        </section>

        <aside className={`panel ${styles.drawerCard}`} aria-label="Contact Consent Ledger">
          {!selectedContact ? (
            <p className="muted" style={{ margin: 0 }}>
              Select a contact to view and manage its WhatsApp consent ledger and opt-out history.
            </p>
          ) : (
            <>
              <div>
                <p className="kicker">AUTHORITATIVE CONSENT LEDGER</p>
                <h2 style={{ margin: "2px 0" }}>{selectedContact.name}</h2>
                <p className="muted" style={{ margin: 0 }}>
                  {selectedContact.phone_number} · Source: {formatLabel(selectedContact.source)}
                </p>
              </div>

              <div className={styles.stackSm}>
                {CONSENT_PURPOSES.map((purpose) => {
                  const row = selectedContact.consents[purpose];
                  return (
                    <div key={purpose} className={styles.messageItem}>
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "8px" }}>
                        <strong>{formatLabel(purpose)}</strong>
                        <span className={`${styles.pill} ${consentTone(row.consent_status)}`}>
                          {row.consent_status === "none" ? "Not recorded" : formatLabel(row.consent_status)}
                        </span>
                      </div>
                      {row.consent_timestamp && (
                        <div className="muted" style={{ fontSize: "0.8rem" }}>
                          {formatLabel(row.consent_source)} ({row.consent_text_version}) ·{" "}
                          {new Date(row.consent_timestamp).toLocaleString("en-IN")}
                        </div>
                      )}
                      {row.consent_status === "granted" && (
                        <div>
                          <button
                            type="button"
                            className="btn small workspace-secondary"
                            disabled={loading}
                            onClick={() => void handleConsentAction("revoke", purpose)}
                          >
                            Withdraw consent
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              <div className={styles.stackSm} style={{ borderTop: "1px solid var(--nb-border)", paddingTop: "12px" }}>
                <h3 style={{ margin: 0, fontSize: "0.96rem" }}>Record explicit opt-in consent</h3>
                <label>
                  Purpose
                  <select
                    value={consentPurposeForm}
                    onChange={(e) => setConsentPurposeForm(e.target.value as WhatsAppConsentPurpose)}
                  >
                    {CONSENT_PURPOSES.map((p) => (
                      <option key={p} value={p}>{formatLabel(p)}</option>
                    ))}
                  </select>
                </label>
                <label>
                  Consent source
                  <select
                    value={consentSourceForm}
                    onChange={(e) => setConsentSourceForm(e.target.value as (typeof CONSENT_SOURCES)[number])}
                  >
                    {CONSENT_SOURCES.map((s) => (
                      <option key={s} value={s}>{formatLabel(s)}</option>
                    ))}
                  </select>
                </label>
                <label>
                  Notice text version
                  <input value={consentVersionForm} onChange={(e) => setConsentVersionForm(e.target.value)} />
                </label>
                <label>
                  Evidence reference (required)
                  <input
                    value={consentEvidenceForm}
                    onChange={(e) => setConsentEvidenceForm(e.target.value)}
                    placeholder="Web enquiry #104 / signed site-visit card"
                  />
                </label>
                {selectedContact.opted_out && (
                  <label style={{ display: "flex", gap: "8px", alignItems: "center" }}>
                    <input
                      type="checkbox"
                      checked={reoptInConfirmed}
                      onChange={(e) => setReoptInConfirmed(e.target.checked)}
                    />
                    Confirm fresh customer re-opt-in after previous STOP
                  </label>
                )}
                <button
                  type="button"
                  className="btn small"
                  disabled={loading}
                  onClick={() => void handleConsentAction("grant")}
                >
                  Record opt-in consent
                </button>
              </div>

              {selectedContact.consentHistory.length > 0 && (
                <details>
                  <summary style={{ cursor: "pointer", fontWeight: 600 }}>
                    Opt-in / Opt-out history ({selectedContact.consentHistory.length})
                  </summary>
                  <div className={styles.stackSm} style={{ marginTop: "8px" }}>
                    {selectedContact.consentHistory.map((item) => (
                      <div key={item.id} style={{ fontSize: "0.8rem", padding: "6px 0", borderBottom: "1px solid var(--nb-border)" }}>
                        <strong>{formatLabel(item.purpose)}</strong> · {formatLabel(item.consent_status)} via{" "}
                        {formatLabel(item.consent_source)}
                        <div className="muted">
                          {new Date(item.consent_timestamp).toLocaleString("en-IN")}
                          {item.evidence_reference ? ` · ${item.evidence_reference}` : ""}
                        </div>
                      </div>
                    ))}
                  </div>
                </details>
              )}
            </>
          )}
        </aside>
      </div>
    </div>
  );
}
