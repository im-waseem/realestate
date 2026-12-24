"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState, type ChangeEvent } from "react";
import {
  isValidEmail,
  isValidPhone,
  resolveMappedValue,
  suggestFieldMapping,
  TARGET_FIELDS,
  type ImportRecordKind,
  type ParsedSpreadsheetPreview,
} from "@/lib/import/spreadsheet";

type AgencyOption = { id: string; name: string; status?: string };

const TEMPLATES: Record<
  ImportRecordKind,
  { href: string; label: string; destinationHref: string; destinationLabel: string; hint: string }
> = {
  properties: {
    href: "/templates/property-import.csv",
    label: "Download property template",
    destinationHref: "/dashboard/properties",
    destinationLabel: "View Properties in Dashboard →",
    hint: "Imported properties start in Pending review until approved.",
  },
  leads: {
    href: "/templates/enquiry-import.csv",
    label: "Download enquiry template",
    destinationHref: "/dashboard#leads",
    destinationLabel: "View Enquiries in Dashboard →",
    hint: "Imported enquiries enter your 6-stage CRM pipeline cleanly.",
  },
  service_providers: {
    href: "/templates/service-provider-import.csv",
    label: "Download partner / provider template",
    destinationHref: "/dashboard#services",
    destinationLabel: "View Service Providers & Partners in Dashboard →",
    hint: "Great for channel partners, brokers, lawyers, inspectors, and contractors.",
  },
};

function validateRowForKind(
  kind: ImportRecordKind,
  resolver: (key: string) => string,
): string | null {
  if (kind === "service_providers") {
    const name = resolver("name");
    const phone = resolver("phone");
    const area = resolver("service_area");
    const email = resolver("email");
    if (name.length < 2) return "Missing firm/partner name";
    if (!isValidPhone(phone)) return "Invalid or missing phone";
    if (area.length < 2) return "Missing area";
    if (!isValidEmail(email)) return "Invalid email";
    return null;
  }
  if (kind === "leads") {
    const name = resolver("name");
    const phone = resolver("phone");
    const intent = resolver("intent").toLowerCase();
    const email = resolver("email");
    if (!name) return "Missing customer name";
    if (!isValidPhone(phone)) return "Invalid or missing phone";
    if (!["buy", "sell", "rent", "lease"].includes(intent)) return "Invalid intent";
    if (!isValidEmail(email)) return "Invalid email";
    return null;
  }
  const title = resolver("title");
  const price = Number(resolver("price").replace(/[₹,\s]/g, ""));
  const locality = resolver("locality");
  const city = resolver("city");
  if (title.length < 2) return "Missing title";
  if (!Number.isFinite(price) || price <= 0) return "Invalid/missing price";
  if (!locality || !city) return "Missing locality or city";
  return null;
}

export function WorkbookImport({
  agencies,
  superAdmin,
  initialKind = "properties",
}: {
  agencies: AgencyOption[];
  superAdmin: boolean;
  initialKind?: ImportRecordKind;
}) {
  const router = useRouter();
  const [kind, setKind] = useState<ImportRecordKind>(initialKind);
  const [agencyId, setAgencyId] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<ParsedSpreadsheetPreview | null>(null);
  const [mapping, setMapping] = useState<Record<string, string>>({});
  const [defaults, setDefaults] = useState<Record<string, string>>({
    category: "Channel partner",
    intent: initialKind === "leads" ? "buy" : "sale",
    type: "Apartment",
    area: "1200",
    city: "Bengaluru",
    source: "other",
    status: "new",
  });
  const [extraNoteColumns, setExtraNoteColumns] = useState<string[]>([]);
  const [selectedRows, setSelectedRows] = useState<Set<number>>(new Set());

  // Filtering state
  const [filterColumn, setFilterColumn] = useState<string>("");
  const [filterValue, setFilterValue] = useState<string>("");
  const [searchText, setSearchText] = useState<string>("");
  const [onlyValid, setOnlyValid] = useState<boolean>(false);

  const [parsing, setParsing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [importedKind, setImportedKind] = useState<ImportRecordKind | null>(null);
  const [isError, setIsError] = useState(false);

  const current = TEMPLATES[kind];
  const fields = TARGET_FIELDS[kind];

  async function inspectSpreadsheet(selectedFile: File, sheetIdx = 0) {
    setParsing(true);
    setMessage("");
    setIsError(false);
    setImportedKind(null);
    try {
      const form = new FormData();
      form.set("file", selectedFile);
      form.set("mode", "preview");
      form.set("worksheetIndex", String(sheetIdx));

      const res = await fetch("/api/import", { method: "POST", body: form });
      const data = (await res.json()) as {
        preview?: ParsedSpreadsheetPreview;
        error?: string;
      };
      if (!res.ok || !data.preview) {
        throw new Error(data.error || "Unable to read spreadsheet.");
      }

      const nextPreview = data.preview;
      const detectedKind = nextPreview.suggestedKind;
      const nextDefaults: Record<string, string> = {
        ...defaults,
        category: defaults.category || "Channel partner",
        intent: detectedKind === "leads" ? "buy" : "sale",
        type: defaults.type || "Apartment",
        area: defaults.area || "1200",
        city: defaults.city || "Bengaluru",
        source: defaults.source || "other",
        status: defaults.status || "new",
      };
      setPreview(nextPreview);
      setKind(detectedKind);
      setDefaults(nextDefaults);
      setMapping(nextPreview.suggestedMapping);
      setExtraNoteColumns(nextPreview.suggestedExtraNoteColumns);

      // Default filter column to Area / Zone / Locality / Category if present
      const defaultFilterCol =
        nextPreview.columns.find((c) => /^(area|zone|locality|city|category|type)$/i.test(c.trim())) || "";
      setFilterColumn(defaultFilterCol);
      setFilterValue("");
      setSearchText("");

      // Pre-select all valid non-note rows cleanly
      const validSet = new Set<number>();
      for (const row of nextPreview.rows) {
        if (row.isLikelyNoteRow) continue;
        const reason = validateRowForKind(detectedKind, (k) =>
          resolveMappedValue({
            cells: row.cells,
            fieldKey: k,
            mapping: nextPreview.suggestedMapping,
            defaults: nextDefaults,
            extraNoteColumns: nextPreview.suggestedExtraNoteColumns,
          }),
        );
        if (!reason) validSet.add(row.rowNumber);
      }
      setSelectedRows(validSet);
    } catch (err) {
      setPreview(null);
      setMessage(err instanceof Error ? err.message : "Could not inspect workbook.");
      setIsError(true);
    } finally {
      setParsing(false);
    }
  }

  function onFileSelected(event: ChangeEvent<HTMLInputElement>) {
    const picked = event.target.files?.[0] || null;
    setFile(picked);
    if (picked) {
      void inspectSpreadsheet(picked, 0);
    } else {
      setPreview(null);
    }
  }

  function handleKindSwitch(nextKind: ImportRecordKind) {
    const nextDefaults: Record<string, string> = {
      ...defaults,
      intent: nextKind === "leads" ? "buy" : "sale",
    };
    setKind(nextKind);
    setDefaults(nextDefaults);
    setImportedKind(null);
    setMessage("");
    setIsError(false);
    if (preview) {
      const next = suggestFieldMapping(preview.columns, nextKind);
      setMapping(next.mapping);
      setExtraNoteColumns(next.extraNoteColumns);
      const validSet = new Set<number>();
      for (const row of preview.rows) {
        if (row.isLikelyNoteRow) continue;
        const reason = validateRowForKind(nextKind, (k) =>
          resolveMappedValue({
            cells: row.cells,
            fieldKey: k,
            mapping: next.mapping,
            defaults: nextDefaults,
            extraNoteColumns: next.extraNoteColumns,
          }),
        );
        if (!reason) validSet.add(row.rowNumber);
      }
      setSelectedRows(validSet);
    }
  }

  const filterValues = useMemo(() => {
    if (!preview || !filterColumn) return [];
    const set = new Set<string>();
    for (const row of preview.rows) {
      if (row.isLikelyNoteRow) continue;
      const v = (row.cells[filterColumn] || "").trim();
      if (v) set.add(v);
    }
    return Array.from(set).sort();
  }, [preview, filterColumn]);

  const evaluatedRows = useMemo(() => {
    if (!preview) return [];
    return preview.rows.map((row) => {
      const resolve = (fieldKey: string) =>
        resolveMappedValue({
          cells: row.cells,
          fieldKey,
          mapping,
          defaults,
          extraNoteColumns,
        });
      const validationError = row.isLikelyNoteRow
        ? "Footer / note row"
        : validateRowForKind(kind, resolve);
      return {
        ...row,
        mapped: Object.fromEntries(fields.map((f) => [f.key, resolve(f.key)])),
        validationError,
      };
    });
  }, [preview, kind, mapping, defaults, extraNoteColumns, fields]);

  const filteredRows = useMemo(() => {
    const q = searchText.trim().toLowerCase();
    return evaluatedRows.filter((row) => {
      if (onlyValid && row.validationError) return false;
      if (filterColumn && filterValue) {
        if ((row.cells[filterColumn] || "").trim() !== filterValue) return false;
      }
      if (q) {
        const hay = Object.values(row.cells).join(" ").toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [evaluatedRows, onlyValid, filterColumn, filterValue, searchText]);

  const activeSelectedInView = useMemo(
    () => filteredRows.filter((r) => selectedRows.has(r.rowNumber)),
    [filteredRows, selectedRows],
  );

  function selectAllFiltered(checked: boolean) {
    setSelectedRows((prev) => {
      const next = new Set(prev);
      for (const r of filteredRows) {
        if (checked && !r.validationError) next.add(r.rowNumber);
        else if (!checked) next.delete(r.rowNumber);
      }
      return next;
    });
  }

  async function commitFilteredImport() {
    if (!preview) return;
    if (superAdmin && !agencyId) {
      setMessage("Select the agency that owns these records.");
      setIsError(true);
      return;
    }

    const chosen = activeSelectedInView;
    if (chosen.length === 0) {
      setMessage("Select at least one valid row in view to import.");
      setIsError(true);
      return;
    }

    setBusy(true);
    setMessage("");
    setIsError(false);
    setImportedKind(null);

    try {
      const response = await fetch("/api/import", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          kind,
          agency_id: agencyId || undefined,
          mapping,
          defaults,
          extraNoteColumns,
          selectedRows: chosen.map((r) => ({ rowNumber: r.rowNumber, cells: r.cells })),
        }),
      });
      const result = (await response.json()) as {
        imported?: number;
        error?: string;
        rows?: string[];
        omittedErrors?: number;
      };
      if (!response.ok) {
        const rowErrors = result.rows?.length
          ? ` ${result.rows.slice(0, 5).join(" ")}${result.omittedErrors ? ` (+${result.omittedErrors} more)` : ""}`
          : "";
        throw new Error(`${result.error || "Import failed."}${rowErrors}`);
      }

      const kindLabel =
        kind === "properties"
          ? "properties"
          : kind === "leads"
            ? "customer enquiries"
            : "partners & service providers";

      setMessage(`Successfully added ${result.imported || 0} filtered ${kindLabel} to your dashboard!`);
      setImportedKind(kind);
      router.refresh();
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "Import failed.");
      setIsError(true);
    } finally {
      setBusy(false);
    }
  }

  const previewSummaryCols = fields.slice(0, 6);

  return (
    <div className="workbook-import-stack">
      <div className="workbook-import-layout">
        <section className="panel workbook-import-card">
          <p className="kicker">SMART EXCEL &amp; CSV IMPORT</p>
          <h2>Upload, filter &amp; map your spreadsheet</h2>
          <p className="muted">
            Upload any <strong>.xlsx</strong> workbook or <strong>.csv</strong> file—map only the columns you want, filter rows by zone or keyword, and add clean records straight into your dashboard.
          </p>

          <div className="stack workbook-import-form">
            <div className="workbook-top-controls">
              <label>
                Dashboard Destination
                <select
                  value={kind}
                  onChange={(e) => handleKindSwitch(e.target.value as ImportRecordKind)}
                >
                  <option value="properties">Property listings</option>
                  <option value="leads">Customer enquiries</option>
                  <option value="service_providers">Partners &amp; Service providers</option>
                </select>
              </label>

              {superAdmin && (
                <label>
                  Target Agency
                  <select value={agencyId} onChange={(e) => setAgencyId(e.target.value)} required>
                    <option value="">Select agency</option>
                    {agencies.map((agency) => (
                      <option key={agency.id} value={agency.id}>
                        {agency.name}
                        {agency.status ? ` · ${agency.status}` : ""}
                      </option>
                    ))}
                  </select>
                </label>
              )}
            </div>

            <div className="workbook-template-note">
              <a className="workbook-template-link" href={current.href} download>
                {current.label}
              </a>
              <p style={{ margin: "6px 0 0", fontSize: 13 }}>{current.hint}</p>
            </div>

            <label>
              Choose Excel (.xlsx) or CSV file
              <input
                type="file"
                accept=".xlsx,.csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv"
                onChange={onFileSelected}
              />
              <small>Up to 5 MB and 500 rows. Any column names are supported.</small>
            </label>

            {parsing && <p className="muted">Reading spreadsheet columns and rows…</p>}

            {message && (
              <div
                role="status"
                className={isError ? "workbook-import-error" : "workbook-import-success"}
              >
                <p style={{ margin: 0, fontWeight: 600 }}>{message}</p>
                {importedKind && (
                  <p style={{ margin: "8px 0 0" }}>
                    <Link
                      href={TEMPLATES[importedKind].destinationHref}
                      className="workbook-template-link"
                    >
                      {TEMPLATES[importedKind].destinationLabel}
                    </Link>
                  </p>
                )}
              </div>
            )}
          </div>
        </section>

        <aside className="panel workbook-import-guidance">
          <p className="kicker">HOW SMART FILTERING WORKS</p>
          <h3>Only keep what your team needs</h3>
          <ul>
            <li>Upload any real-world spreadsheet (listings, customer lists, or channel partner sheets).</li>
            <li>Map matching columns to dashboard fields and skip unwanted columns.</li>
            <li>Filter by Area, Category, or search keyword before importing.</li>
            <li>Footer notes and incomplete rows are flagged automatically and unchecked by default.</li>
            <li>Import up to 500 clean rows per batch after filtering and mapping.</li>
          </ul>
        </aside>
      </div>

      {preview && (
        <section className="panel workbook-preview-panel">
          <div className="workbook-preview-head">
            <div>
              <p className="kicker">STEP 2 · MAP &amp; FILTER</p>
              <h3>
                {file?.name} — {preview.totalRows} rows found ({activeSelectedInView.length} selected in view)
              </h3>
            </div>

            {preview.sheetNames.length > 1 && file && (
              <label style={{ fontSize: 13 }}>
                Worksheet
                <select
                  value={preview.activeSheetIndex}
                  onChange={(e) => void inspectSpreadsheet(file, Number(e.target.value))}
                >
                  {preview.sheetNames.map((name, idx) => (
                    <option key={name} value={idx}>
                      {name}
                    </option>
                  ))}
                </select>
              </label>
            )}
          </div>

          {/* COLUMN MAPPING GRID */}
          <div className="workbook-map-section">
            <h4 className="workbook-subhead">1. Map Excel columns to {kind === "service_providers" ? "Partner / Service Provider" : kind === "leads" ? "Customer Enquiry" : "Property"} fields</h4>
            <div className="workbook-map-grid">
              {fields.map((field) => (
                <div key={field.key} className="workbook-map-card">
                  <label>
                    <span className="workbook-map-label">
                      {field.label}
                      {field.required && <em style={{ color: "var(--nb-accent)", fontStyle: "normal" }}> *</em>}
                    </span>
                    <select
                      value={mapping[field.key] || ""}
                      onChange={(e) =>
                        setMapping((prev) => ({
                          ...prev,
                          [field.key]: e.target.value,
                        }))
                      }
                    >
                      <option value="">
                        {field.defaultPlaceholder
                          ? `Use default (${defaults[field.key] || field.defaultPlaceholder})`
                          : "— Skip / None —"}
                      </option>
                      {preview.columns.map((col) => (
                        <option key={col} value={col}>
                          Excel: {col}
                        </option>
                      ))}
                    </select>
                  </label>

                  {!mapping[field.key] && field.defaultPlaceholder !== undefined && (
                    <input
                      type="text"
                      aria-label={`Default ${field.label}`}
                      value={defaults[field.key] ?? field.defaultPlaceholder}
                      placeholder={field.defaultPlaceholder}
                      onChange={(e) =>
                        setDefaults((prev) => ({ ...prev, [field.key]: e.target.value }))
                      }
                      className="workbook-default-input"
                    />
                  )}
                </div>
              ))}
            </div>

            {(kind === "service_providers" || kind === "leads") && preview.columns.length > 0 && (
              <div className="workbook-extra-notes">
                <span className="workbook-subhead" style={{ display: "block", marginBottom: 6 }}>
                  Combine extra remark / RERA columns into Notes:
                </span>
                <div className="workbook-pill-checks">
                  {preview.columns
                    .filter((col) => col !== mapping.notes)
                    .map((col) => {
                      const active = extraNoteColumns.includes(col);
                      return (
                        <label key={col} className="workbook-pill-check">
                          <input
                            type="checkbox"
                            checked={active}
                            onChange={(e) =>
                              setExtraNoteColumns((prev) =>
                                e.target.checked ? [...prev, col] : prev.filter((c) => c !== col),
                              )
                            }
                          />
                          <span>{col}</span>
                        </label>
                      );
                    })}
                </div>
              </div>
            )}
          </div>

          {/* ROW FILTERS */}
          <div className="workbook-filter-bar">
            <label>
              Filter column
              <select
                value={filterColumn}
                onChange={(e) => {
                  setFilterColumn(e.target.value);
                  setFilterValue("");
                }}
              >
                <option value="">All columns</option>
                {preview.columns.map((col) => (
                  <option key={col} value={col}>
                    {col}
                  </option>
                ))}
              </select>
            </label>

            <label>
              Filter value
              <select
                value={filterValue}
                disabled={!filterColumn}
                onChange={(e) => setFilterValue(e.target.value)}
              >
                <option value="">All ({preview.rows.length})</option>
                {filterValues.map((val) => (
                  <option key={val} value={val}>
                    {val}
                  </option>
                ))}
              </select>
            </label>

            <label>
              Search keyword
              <input
                type="search"
                value={searchText}
                placeholder="Search firm, phone, locality…"
                onChange={(e) => setSearchText(e.target.value)}
              />
            </label>

            <label className="workbook-valid-toggle">
              <input
                type="checkbox"
                checked={onlyValid}
                onChange={(e) => setOnlyValid(e.target.checked)}
              />
              <span>Hide invalid / note rows</span>
            </label>
          </div>

          {/* SELECTION ACTIONS */}
          <div className="workbook-action-strip">
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              <button
                type="button"
                className="btn ghost"
                onClick={() => selectAllFiltered(true)}
              >
                Select all valid in view ({filteredRows.filter((r) => !r.validationError).length})
              </button>
              <button
                type="button"
                className="btn ghost"
                onClick={() => selectAllFiltered(false)}
              >
                Unselect view
              </button>
            </div>

            <button
              type="button"
              className="btn"
              disabled={busy || activeSelectedInView.length === 0}
              onClick={() => void commitFilteredImport()}
            >
              {busy
                ? "Importing…"
                : `Add ${activeSelectedInView.length} filtered ${
                    kind === "properties"
                      ? "properties"
                      : kind === "leads"
                        ? "enquiries"
                        : "partners"
                  } to dashboard`}
            </button>
          </div>

          {message && (
            <div
              role="status"
              className={isError ? "workbook-import-error" : "workbook-import-success"}
            >
              <p style={{ margin: 0, fontWeight: 600 }}>{message}</p>
              {importedKind && (
                <p style={{ margin: "8px 0 0" }}>
                  <Link
                    href={TEMPLATES[importedKind].destinationHref}
                    className="workbook-template-link"
                  >
                    {TEMPLATES[importedKind].destinationLabel}
                  </Link>
                </p>
              )}
            </div>
          )}

          {/* FILTERED PREVIEW TABLE */}
          <div className="workbook-table-wrap">
            <table className="workbook-preview-table">
              <thead>
                <tr>
                  <th>Import</th>
                  <th>Row</th>
                  <th>Status</th>
                  {previewSummaryCols.map((f) => (
                    <th key={f.key}>{f.label}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {filteredRows.map((row) => {
                  const checked = selectedRows.has(row.rowNumber);
                  return (
                    <tr
                      key={row.rowNumber}
                      className={row.validationError ? "workbook-row-warn" : ""}
                    >
                      <td>
                        <input
                          type="checkbox"
                          checked={checked}
                          aria-label={`Select row ${row.rowNumber}`}
                          onChange={(e) => {
                            setSelectedRows((prev) => {
                              const next = new Set(prev);
                              if (e.target.checked) next.add(row.rowNumber);
                              else next.delete(row.rowNumber);
                              return next;
                            });
                          }}
                        />
                      </td>
                      <td>{row.rowNumber}</td>
                      <td>
                        {row.validationError ? (
                          <span className="workbook-status-skip">{row.validationError}</span>
                        ) : (
                          <span className="workbook-status-ok">Ready</span>
                        )}
                      </td>
                      {previewSummaryCols.map((f) => (
                        <td key={f.key}>{row.mapped[f.key] || "—"}</td>
                      ))}
                    </tr>
                  );
                })}
                {filteredRows.length === 0 && (
                  <tr>
                    <td colSpan={3 + previewSummaryCols.length} style={{ textAlign: "center", padding: 24 }}>
                      No rows match the active filter.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}
