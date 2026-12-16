"use client";

import { useEffect, useState, type DragEvent } from "react";
import { useRouter } from "next/navigation";
import type {
  AgencyImportFieldKey,
  ExtractedFieldCandidate,
  MergedFieldProposal,
} from "@/lib/ai/agency-import/extractor";
import styles from "@/components/dashboard/ai/ai-studio.module.css";

type SourceTab = "pdf" | "spreadsheet" | "website";

type DiscoveredLink = {
  url: string;
  label: string;
};

type SavedProfileSubset = Partial<Record<AgencyImportFieldKey, string | null>>;

const PROGRESS_MESSAGES = [
  "Reading your document...",
  "Finding agency information...",
  "Organizing your details...",
  "Preparing your review...",
];

const CONFIDENCE_LABEL: Record<"high" | "medium" | "needs_review", string> = {
  high: "High confidence",
  medium: "Medium confidence",
  needs_review: "Needs review",
};

export function AgencyProfileImportModal({
  open,
  onClose,
  onSaved,
}: {
  open: boolean;
  onClose: () => void;
  onSaved: (updatedProfile: SavedProfileSubset, updatedKeys: AgencyImportFieldKey[]) => void;
}) {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<SourceTab>("pdf");
  const [step, setStep] = useState<"source" | "review">("source");
  const [dragActive, setDragActive] = useState(false);

  const [pendingFile, setPendingFile] = useState<File | null>(null);
  const [sheetNames, setSheetNames] = useState<string[]>([]);
  const [selectedSheet, setSelectedSheet] = useState("");

  const [websiteUrl, setWebsiteUrl] = useState("");
  const [discoveredLinks, setDiscoveredLinks] = useState<DiscoveredLink[]>([]);
  const [selectedPageUrls, setSelectedPageUrls] = useState<string[]>([]);
  const [websiteTitle, setWebsiteTitle] = useState("");

  const [accumulatedSources, setAccumulatedSources] = useState<ExtractedFieldCandidate[][]>([]);
  const [sourceLabels, setSourceLabels] = useState<string[]>([]);
  const [proposals, setProposals] = useState<MergedFieldProposal[]>([]);
  const [editedValues, setEditedValues] = useState<Record<string, string>>({});
  const [selectedFields, setSelectedFields] = useState<Record<string, boolean>>({});

  const [busy, setBusy] = useState(false);
  const [progressIndex, setProgressIndex] = useState(0);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!busy) return;
    const timer = setInterval(() => {
      setProgressIndex((prev) => (prev + 1) % PROGRESS_MESSAGES.length);
    }, 1100);
    return () => clearInterval(timer);
  }, [busy]);

  if (!open) return null;

  function applyMergedProposals(nextProposals: MergedFieldProposal[]) {
    setProposals(nextProposals);
    const nextValues: Record<string, string> = {};
    const nextSelected: Record<string, boolean> = {};
    for (const p of nextProposals) {
      nextValues[p.field] = p.value || p.existingValue || "";
      // Select automatically only when new info was found AND it does not silently overwrite existing data
      nextSelected[p.field] = Boolean(p.value) && !p.differsFromExisting && !p.hasConflict;
    }
    setEditedValues(nextValues);
    setSelectedFields(nextSelected);
    setStep("review");
  }

  async function processFileUpload(file: File, mode: "pdf" | "spreadsheet", sheetOverride?: string) {
    setError("");
    setProgressIndex(0);
    setBusy(true);
    setPendingFile(file);
    try {
      const formData = new FormData();
      formData.append("mode", mode);
      formData.append("file", file);
      if (sheetOverride) formData.append("selectedSheet", sheetOverride);
      if (accumulatedSources.length > 0) {
        formData.append("accumulatedSources", JSON.stringify(accumulatedSources));
      }

      const res = await fetch("/api/agency/profile-import/extract", {
        method: "POST",
        body: formData,
      });
      const json = (await res.json()) as {
        error?: string;
        sourceLabel?: string;
        sheetNames?: string[];
        activeSheet?: string;
        newSources?: ExtractedFieldCandidate[][];
        proposals?: MergedFieldProposal[];
      };

      if (!res.ok) {
        throw new Error(json.error || "Unable to read the uploaded file.");
      }

      if (mode === "spreadsheet" && Array.isArray(json.sheetNames)) {
        setSheetNames(json.sheetNames);
        setSelectedSheet(json.activeSheet || json.sheetNames[0] || "");
      }

      const added = json.newSources || [];
      if (added.length > 0) {
        setAccumulatedSources((prev) => [...prev, ...added]);
        if (json.sourceLabel) {
          setSourceLabels((prev) => [...prev, json.sourceLabel as string]);
        }
      }
      if (json.proposals) {
        applyMergedProposals(json.proposals);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not process document.");
    } finally {
      setBusy(false);
    }
  }

  async function discoverWebsitePages() {
    setError("");
    const trimmed = websiteUrl.trim();
    if (!trimmed) {
      setError("Enter your agency website URL (for example, https://www.exampleproperties.in).");
      return;
    }
    setProgressIndex(0);
    setBusy(true);
    try {
      const res = await fetch("/api/agency/profile-import/extract", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode: "website_discover", url: trimmed }),
      });
      const json = (await res.json()) as {
        error?: string;
        finalUrl?: string;
        title?: string;
        discoveredLinks?: DiscoveredLink[];
      };
      if (!res.ok) {
        throw new Error(json.error || "Unable to inspect that website.");
      }
      if (json.finalUrl) setWebsiteUrl(json.finalUrl);
      setWebsiteTitle(json.title || "");
      const links = json.discoveredLinks || [];
      setDiscoveredLinks(links);
      setSelectedPageUrls(links.slice(0, 4).map((l) => l.url));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not read website.");
    } finally {
      setBusy(false);
    }
  }

  async function extractWebsiteDetails() {
    setError("");
    const trimmed = websiteUrl.trim();
    if (!trimmed) {
      setError("Enter your agency website URL first.");
      return;
    }
    setProgressIndex(0);
    setBusy(true);
    try {
      const res = await fetch("/api/agency/profile-import/extract", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: "website_extract",
          url: trimmed,
          pageUrls: selectedPageUrls,
          accumulatedSources,
        }),
      });
      const json = (await res.json()) as {
        error?: string;
        sourceLabel?: string;
        newSources?: ExtractedFieldCandidate[][];
        proposals?: MergedFieldProposal[];
        discoveredLinks?: DiscoveredLink[];
      };
      if (!res.ok) {
        throw new Error(json.error || "Unable to extract details from website.");
      }

      const added = json.newSources || [];
      if (added.length > 0) {
        setAccumulatedSources((prev) => [...prev, ...added]);
        if (json.sourceLabel) {
          setSourceLabels((prev) => [...prev, json.sourceLabel as string]);
        }
      }
      if (json.discoveredLinks && discoveredLinks.length === 0) {
        setDiscoveredLinks(json.discoveredLinks);
      }
      if (json.proposals) {
        applyMergedProposals(json.proposals);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not extract website details.");
    } finally {
      setBusy(false);
    }
  }

  async function saveApprovedFields() {
    setError("");
    const approvedFields: Record<string, string> = {};
    for (const p of proposals) {
      if (!selectedFields[p.field]) continue;
      const val = (editedValues[p.field] || "").trim();
      if (val) {
        approvedFields[p.field] = val;
      }
    }

    if (Object.keys(approvedFields).length === 0) {
      setError("Select at least one field with a value before saving.");
      return;
    }

    setSaving(true);
    try {
      const res = await fetch("/api/agency/profile-import/save", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ approvedFields }),
      });
      const json = (await res.json()) as {
        error?: string;
        updatedFields?: AgencyImportFieldKey[];
        profile?: SavedProfileSubset;
      };
      if (!res.ok) {
        throw new Error(json.error || "Unable to save agency details.");
      }

      if (json.profile && json.updatedFields) {
        onSaved(json.profile, json.updatedFields);
      }
      router.refresh();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save agency details.");
    } finally {
      setSaving(false);
    }
  }

  function handleDrop(event: DragEvent<HTMLDivElement>, mode: "pdf" | "spreadsheet") {
    event.preventDefault();
    setDragActive(false);
    const file = event.dataTransfer.files?.[0];
    if (file) {
      void processFileUpload(file, mode);
    }
  }

  return (
    <div
      className={styles.modalBackdrop}
      role="dialog"
      aria-modal="true"
      aria-label="Fill Agency Details with AI"
    >
      <div className={styles.modalDialog}>
        <div className={styles.sectionHeader}>
          <div>
            <h2 className={styles.title} style={{ fontSize: "1.35rem" }}>
              {step === "review" ? "We've found your agency information" : "Fill Agency Details with AI"}
            </h2>
            <p className={styles.subtitle}>
              {step === "review"
                ? "Review, edit, or uncheck any field below before saving to your agency profile."
                : "Upload a brochure, spreadsheet, or scan your public website. Nothing is saved until you approve it."}
            </p>
          </div>
          <button type="button" className={styles.btn} onClick={onClose} disabled={busy || saving}>
            Close
          </button>
        </div>

        {sourceLabels.length > 0 && (
          <div className={styles.cardMeta} style={{ marginTop: "0.75rem" }}>
            <span className={`${styles.badge} ${styles.badgeSuccess}`}>
              Sources ready: {sourceLabels.join(" · ")}
            </span>
          </div>
        )}

        {error && <div className={styles.alert} role="alert" style={{ marginTop: "0.85rem" }}>{error}</div>}

        {busy && (
          <div className={styles.panel} style={{ marginTop: "0.85rem" }} role="status">
            <p className={styles.cardTitle}>{PROGRESS_MESSAGES[progressIndex]}</p>
            <div className={styles.progressTrack} style={{ marginTop: "0.5rem" }}>
              <div
                className={styles.progressFill}
                style={{ width: `${Math.min(95, (progressIndex + 1) * 24)}%` }}
              />
            </div>
          </div>
        )}

        {step === "source" ? (
          <div style={{ marginTop: "1rem" }}>
            <div className={styles.tabBar} role="tablist" aria-label="Import source options">
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === "pdf"}
                className={`${styles.tabButton} ${activeTab === "pdf" ? styles.tabButtonActive : ""}`}
                onClick={() => {
                  setActiveTab("pdf");
                  setError("");
                }}
              >
                Upload PDF
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === "spreadsheet"}
                className={`${styles.tabButton} ${activeTab === "spreadsheet" ? styles.tabButtonActive : ""}`}
                onClick={() => {
                  setActiveTab("spreadsheet");
                  setError("");
                }}
              >
                Upload Excel / CSV
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === "website"}
                className={`${styles.tabButton} ${activeTab === "website" ? styles.tabButtonActive : ""}`}
                onClick={() => {
                  setActiveTab("website");
                  setError("");
                }}
              >
                Import from Website
              </button>
            </div>

            {activeTab === "pdf" && (
              <div
                className={`${styles.dropzone} ${dragActive ? styles.dropzoneActive : ""}`}
                style={{ marginTop: "0.9rem" }}
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragActive(true);
                }}
                onDragLeave={() => setDragActive(false)}
                onDrop={(e) => handleDrop(e, "pdf")}
              >
                <p className={styles.cardTitle}>Upload company profile or brochure (PDF)</p>
                <p className={styles.cardBody} style={{ marginTop: "0.3rem" }}>
                  Supports multi-page PDFs up to 8 MB (up to 25 pages). Files are processed securely in memory and never published.
                </p>
                <label className={`${styles.btn} ${styles.btnPrimary}`} style={{ marginTop: "0.85rem" }}>
                  {busy ? "Processing..." : "Choose PDF File"}
                  <input
                    type="file"
                    accept="application/pdf,.pdf"
                    style={{ display: "none" }}
                    disabled={busy}
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) void processFileUpload(f, "pdf");
                      e.currentTarget.value = "";
                    }}
                  />
                </label>
              </div>
            )}

            {activeTab === "spreadsheet" && (
              <div
                className={`${styles.dropzone} ${dragActive ? styles.dropzoneActive : ""}`}
                style={{ marginTop: "0.9rem" }}
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragActive(true);
                }}
                onDragLeave={() => setDragActive(false)}
                onDrop={(e) => handleDrop(e, "spreadsheet")}
              >
                <p className={styles.cardTitle}>Upload Excel or CSV spreadsheet</p>
                <p className={styles.cardBody} style={{ marginTop: "0.3rem" }}>
                  Accepts .xlsx, .xls, and .csv files up to 5 MB. Macros are never executed.
                </p>
                <label className={`${styles.btn} ${styles.btnPrimary}`} style={{ marginTop: "0.85rem" }}>
                  {busy ? "Processing..." : "Choose Excel / CSV File"}
                  <input
                    type="file"
                    accept=".xlsx,.xls,.csv,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel"
                    style={{ display: "none" }}
                    disabled={busy}
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) void processFileUpload(f, "spreadsheet");
                      e.currentTarget.value = "";
                    }}
                  />
                </label>

                {sheetNames.length > 1 && pendingFile && (
                  <div className={styles.formField} style={{ marginTop: "1rem", textAlign: "left" }}>
                    <span className={styles.formLabel}>Multiple worksheets found — select the relevant sheet</span>
                    <div className={styles.actionsRow}>
                      <select
                        className={styles.select}
                        value={selectedSheet}
                        onChange={(e) => setSelectedSheet(e.target.value)}
                      >
                        {sheetNames.map((name) => (
                          <option key={name} value={name}>
                            {name}
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        className={styles.btn}
                        disabled={busy}
                        onClick={() => void processFileUpload(pendingFile, "spreadsheet", selectedSheet)}
                      >
                        Read Selected Sheet
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}

            {activeTab === "website" && (
              <div className={styles.panel} style={{ marginTop: "0.9rem" }}>
                <label className={styles.formField}>
                  <span className={styles.formLabel}>Agency website URL</span>
                  <input
                    type="url"
                    className={styles.input}
                    placeholder="https://www.exampleproperties.in"
                    value={websiteUrl}
                    onChange={(e) => setWebsiteUrl(e.target.value)}
                    disabled={busy}
                  />
                  <span className={styles.helperText}>
                    Only publicly accessible HTTPS or HTTP websites are read. Login-gated or internal addresses are blocked.
                  </span>
                </label>

                <div className={styles.actionsRow} style={{ marginTop: "0.75rem" }}>
                  <button
                    type="button"
                    className={styles.btn}
                    disabled={busy || !websiteUrl.trim()}
                    onClick={() => void discoverWebsitePages()}
                  >
                    Scan Website Pages
                  </button>
                  <button
                    type="button"
                    className={`${styles.btn} ${styles.btnPrimary}`}
                    disabled={busy || !websiteUrl.trim()}
                    onClick={() => void extractWebsiteDetails()}
                  >
                    Extract from Website
                  </button>
                </div>

                {discoveredLinks.length > 0 && (
                  <div style={{ marginTop: "1rem" }}>
                    <p className={styles.formLabel}>
                      {websiteTitle ? `${websiteTitle} — confirm which pages to include:` : "Confirm website pages to include:"}
                    </p>
                    <div className={styles.grid2} style={{ marginTop: "0.45rem" }}>
                      {discoveredLinks.slice(0, 8).map((link) => {
                        const checked = selectedPageUrls.includes(link.url);
                        return (
                          <label key={link.url} className={styles.toggleRow}>
                            <span className={styles.cardBody} style={{ fontSize: "0.86rem" }}>
                              <strong>{link.label}</strong>
                            </span>
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={(e) => {
                                if (e.target.checked) {
                                  setSelectedPageUrls((prev) => Array.from(new Set([...prev, link.url])).slice(0, 4));
                                } else {
                                  setSelectedPageUrls((prev) => prev.filter((u) => u !== link.url));
                                }
                              }}
                            />
                          </label>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            )}

            {proposals.length > 0 && (
              <div className={styles.actionsRow} style={{ marginTop: "1rem" }}>
                <button type="button" className={`${styles.btn} ${styles.btnPrimary}`} onClick={() => setStep("review")}>
                  Back to Review ({sourceLabels.length} source{sourceLabels.length === 1 ? "" : "s"})
                </button>
              </div>
            )}
          </div>
        ) : (
          <div style={{ marginTop: "1rem" }}>
            <div className={styles.actionsRow} style={{ marginBottom: "0.9rem" }}>
              <button
                type="button"
                className={styles.btn}
                onClick={() => {
                  setStep("source");
                  setError("");
                }}
              >
                + Add Another Source (PDF / Excel / Website)
              </button>
              <button
                type="button"
                className={styles.btn}
                onClick={() => {
                  setAccumulatedSources([]);
                  setSourceLabels([]);
                  setProposals([]);
                  setStep("source");
                  setError("");
                }}
              >
                Review Again
              </button>
            </div>

            <div className={styles.grid2}>
              {proposals.map((proposal) => {
                const isSelected = Boolean(selectedFields[proposal.field]);
                const val = editedValues[proposal.field] ?? "";
                const confidenceClass =
                  proposal.confidence === "high"
                    ? styles.badgeSuccess
                    : proposal.confidence === "medium"
                      ? styles.badgeWarn
                      : styles.badgeNeutral;

                return (
                  <div key={proposal.field} className={styles.card} style={{ padding: "0.9rem" }}>
                    <div className={styles.sectionHeader}>
                      <label className={styles.actionsRow} style={{ gap: "0.45rem" }}>
                        <input
                          type="checkbox"
                          checked={isSelected}
                          onChange={(e) =>
                            setSelectedFields((prev) => ({
                              ...prev,
                              [proposal.field]: e.target.checked,
                            }))
                          }
                        />
                        <span className={styles.cardTitle}>{proposal.label}</span>
                      </label>
                      <span className={`${styles.badge} ${confidenceClass}`}>
                        {proposal.value ? CONFIDENCE_LABEL[proposal.confidence] : "Requires manual input"}
                      </span>
                    </div>

                    {proposal.field === "description" || proposal.field === "service_areas" ? (
                      <textarea
                        rows={proposal.field === "description" ? 3 : 2}
                        className={styles.textarea}
                        style={{ marginTop: "0.55rem" }}
                        value={val}
                        placeholder="Not found — leave blank or type manually"
                        onChange={(e) => {
                          const nextVal = e.target.value;
                          setEditedValues((prev) => ({ ...prev, [proposal.field]: nextVal }));
                          if (nextVal.trim()) {
                            setSelectedFields((prev) => ({ ...prev, [proposal.field]: true }));
                          }
                        }}
                      />
                    ) : (
                      <input
                        type="text"
                        className={styles.input}
                        style={{ marginTop: "0.55rem" }}
                        value={val}
                        placeholder="Not found — leave blank or type manually"
                        onChange={(e) => {
                          const nextVal = e.target.value;
                          setEditedValues((prev) => ({ ...prev, [proposal.field]: nextVal }));
                          if (nextVal.trim()) {
                            setSelectedFields((prev) => ({ ...prev, [proposal.field]: true }));
                          }
                        }}
                      />
                    )}

                    <div className={styles.cardMeta} style={{ marginTop: "0.45rem" }}>
                      {proposal.sourceLabel && (
                        <span className={`${styles.badge} ${styles.badgeNeutral}`}>
                          Source: {proposal.sourceLabel}
                        </span>
                      )}
                      {proposal.differsFromExisting && proposal.existingValue && (
                        <span className={`${styles.badge} ${styles.badgeWarn}`}>
                          Current saved: {proposal.existingValue.slice(0, 60)}
                        </span>
                      )}
                      {proposal.hasConflict && (
                        <span className={`${styles.badge} ${styles.badgeDanger}`}>
                          Multiple values found — pick one
                        </span>
                      )}
                    </div>

                    {proposal.hasConflict && proposal.alternatives.length > 1 && (
                      <div className={styles.actionsRow} style={{ marginTop: "0.45rem" }}>
                        {proposal.alternatives.map((alt, idx) => (
                          <button
                            key={`${proposal.field}-alt-${idx}`}
                            type="button"
                            className={styles.btn}
                            style={{ fontSize: "0.78rem", padding: "0.3rem 0.6rem" }}
                            onClick={() => {
                              setEditedValues((prev) => ({ ...prev, [proposal.field]: alt.value }));
                              setSelectedFields((prev) => ({ ...prev, [proposal.field]: true }));
                            }}
                          >
                            Use “{alt.value.slice(0, 32)}” ({alt.sourceLabel})
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            <div className={styles.actionsRow} style={{ marginTop: "1.1rem", justifyContent: "flex-end" }}>
              <button
                type="button"
                className={styles.btn}
                disabled={saving}
                onClick={() => {
                  setStep("source");
                  setError("");
                }}
              >
                Review Again
              </button>
              <button
                type="button"
                className={`${styles.btn} ${styles.btnPrimary}`}
                disabled={saving}
                onClick={() => void saveApprovedFields()}
              >
                {saving ? "Saving..." : "Save Agency Details"}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
