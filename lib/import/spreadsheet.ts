import type ExcelJS from "exceljs";

export type ImportRecordKind = "properties" | "leads" | "service_providers";

export interface TargetFieldSpec {
  key: string;
  label: string;
  required: boolean;
  defaultPlaceholder?: string;
  synonyms: string[];
}

export interface ParsedSpreadsheetRow {
  rowNumber: number;
  cells: Record<string, string>;
  filledCount: number;
  isLikelyNoteRow: boolean;
}

export interface ParsedSpreadsheetPreview {
  sheetNames: string[];
  activeSheetIndex: number;
  columns: string[];
  rows: ParsedSpreadsheetRow[];
  totalRows: number;
  suggestedKind: ImportRecordKind;
  suggestedMapping: Record<string, string>;
  suggestedExtraNoteColumns: string[];
}

export const PROPERTY_TYPES = [
  "Apartment",
  "Villa",
  "Independent house",
  "Builder floor",
  "Penthouse",
  "Studio",
  "Plot",
  "Farm house",
  "Office",
  "Shop",
  "Showroom",
  "Warehouse",
] as const;

export const LEAD_SOURCES = ["walk_in", "phone", "website", "referral", "other"] as const;
export const LEAD_STATUSES = [
  "new",
  "contacted",
  "visit scheduled",
  "negotiating",
  "closed",
  "lost",
] as const;

export const TARGET_FIELDS: Record<ImportRecordKind, TargetFieldSpec[]> = {
  properties: [
    { key: "title", label: "Property Title", required: true, synonyms: ["title", "property_name", "project", "project_name", "listing", "name"] },
    { key: "intent", label: "Intent (sale / rent / lease)", required: true, defaultPlaceholder: "sale", synonyms: ["intent", "listing_type", "transaction", "purpose", "for"] },
    { key: "type", label: "Property Type", required: true, defaultPlaceholder: "Apartment", synonyms: ["type", "property_type", "category", "unit_type"] },
    { key: "price", label: "Price (₹)", required: true, defaultPlaceholder: "", synonyms: ["price", "amount", "cost", "budget", "asking_price", "rent"] },
    { key: "area", label: "Area (sq ft)", required: true, defaultPlaceholder: "1200", synonyms: ["area", "sqft", "sq_ft", "built_up_area", "super_area", "size"] },
    { key: "beds", label: "Bedrooms (BHK)", required: false, defaultPlaceholder: "0", synonyms: ["beds", "bhk", "bedrooms", "rooms"] },
    { key: "baths", label: "Bathrooms", required: false, defaultPlaceholder: "0", synonyms: ["baths", "bathrooms", "toilets"] },
    { key: "locality", label: "Locality", required: true, synonyms: ["locality", "micro_market", "neighborhood", "neighbourhood", "zone", "area_name"] },
    { key: "city", label: "City", required: true, defaultPlaceholder: "Bengaluru", synonyms: ["city", "town", "district"] },
    { key: "address", label: "Address", required: true, synonyms: ["address", "location", "street", "full_address"] },
    { key: "description", label: "Description", required: true, synonyms: ["description", "details", "remarks", "notes", "summary"] },
    { key: "lat", label: "Latitude", required: false, defaultPlaceholder: "12.9716", synonyms: ["lat", "latitude"] },
    { key: "lng", label: "Longitude", required: false, defaultPlaceholder: "77.5946", synonyms: ["lng", "lon", "longitude"] },
    { key: "owner_name", label: "Owner Name", required: false, synonyms: ["owner_name", "owner", "seller", "contact_name"] },
    { key: "owner_phone", label: "Owner Phone", required: false, synonyms: ["owner_phone", "owner_mobile", "phone", "mobile"] },
    { key: "owner_email", label: "Owner Email", required: false, synonyms: ["owner_email", "email"] },
    { key: "amenities", label: "Amenities", required: false, synonyms: ["amenities", "features", "highlights"] },
    { key: "furnishing", label: "Furnishing", required: false, defaultPlaceholder: "unfurnished", synonyms: ["furnishing", "furnished"] },
  ],
  leads: [
    { key: "name", label: "Customer Name", required: true, synonyms: ["name", "customer_name", "client_name", "lead_name", "full_name", "contact", "firm"] },
    { key: "phone", label: "Phone", required: true, synonyms: ["phone", "mobile", "contact_no", "phone_number", "whatsapp", "tel", "telephone"] },
    { key: "email", label: "Email", required: false, synonyms: ["email", "email_id", "mail"] },
    { key: "intent", label: "Intent (buy / sell / rent / lease)", required: true, defaultPlaceholder: "buy", synonyms: ["intent", "looking_for", "requirement_type", "interest"] },
    { key: "requirements", label: "Requirements", required: true, synonyms: ["requirements", "requirement", "notes", "remarks", "status_remarks", "message", "details"] },
    { key: "client_address", label: "Preferred Area / Address", required: false, synonyms: ["client_address", "address", "area", "locality", "location", "city"] },
    { key: "source", label: "Source", required: false, defaultPlaceholder: "other", synonyms: ["source", "lead_source", "channel"] },
    { key: "status", label: "Status", required: false, defaultPlaceholder: "new", synonyms: ["status", "stage"] },
    { key: "notes", label: "Internal Notes", required: false, synonyms: ["notes", "remarks", "comments", "rera_no", "rera"] },
  ],
  service_providers: [
    { key: "name", label: "Partner / Firm Name", required: true, synonyms: ["firm", "name", "company", "partner", "partner_name", "vendor", "agency", "contact_person", "broker"] },
    { key: "category", label: "Category / Role", required: true, defaultPlaceholder: "Channel partner", synonyms: ["category", "role", "trade", "service_type", "type", "specialty"] },
    { key: "phone", label: "Phone Number", required: true, synonyms: ["phone", "mobile", "contact_no", "phone_number", "whatsapp", "contact", "telephone"] },
    { key: "service_area", label: "Area / Zone", required: true, defaultPlaceholder: "Bengaluru", synonyms: ["area", "service_area", "zone", "locality", "region", "city", "location"] },
    { key: "address", label: "Office Address", required: false, synonyms: ["address", "office_address", "street", "location_address"] },
    { key: "email", label: "Email", required: false, synonyms: ["email", "email_id", "mail"] },
    { key: "notes", label: "Notes / RERA / Remarks", required: false, synonyms: ["notes", "remarks", "status_remarks", "rera_no", "rera", "comments", "status"] },
  ],
};

export function normalizeHeaderKey(value: string): string {
  return value.trim().toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "");
}

export function extractCellText(cell: ExcelJS.Cell): string {
  const raw = cell.value as unknown;
  if (raw === null || raw === undefined) return "";
  if (raw instanceof Date) return raw.toISOString();
  if (typeof raw === "object") {
    const value = raw as Record<string, unknown>;
    if ("error" in value) return "";
    if ("result" in value && value.result !== undefined && value.result !== null) {
      return typeof value.result === "object" ? "" : String(value.result).trim();
    }
    if ("text" in value) return String(value.text ?? "").trim();
    if ("richText" in value && Array.isArray(value.richText)) {
      return value.richText
        .map((chunk) => (chunk && typeof chunk === "object" && "text" in chunk ? String((chunk as { text?: unknown }).text ?? "") : ""))
        .join("")
        .trim();
    }
    return "";
  }
  return String(raw).trim();
}

export function isValidPhone(phone: string): boolean {
  return /^[+\d ()-]{7,25}$/.test(phone.trim());
}

export function isValidEmail(email: string): boolean {
  return !email || (email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email));
}

export function suggestImportKind(columns: string[]): ImportRecordKind {
  const norm = columns.map(normalizeHeaderKey);
  const scores: Record<ImportRecordKind, number> = {
    properties: 0,
    leads: 0,
    service_providers: 0,
  };

  for (const col of norm) {
    if (/^(firm|company|partner|vendor|broker|rera|rera_no|service_area|trade)/.test(col)) {
      scores.service_providers += 3;
    }
    if (/^(area|zone)$/.test(col)) scores.service_providers += 2;
    if (/^(status_remarks|remarks)$/.test(col)) scores.service_providers += 1;

    if (/^(title|price|beds|baths|bhk|sqft|lat|lng|property_type|furnishing|locality)$/.test(col)) {
      scores.properties += 3;
    }
    if (/^(owner_name|owner_phone|owner_email)$/.test(col)) scores.properties += 2;

    if (/^(requirements|customer|client|lead|budget|client_address)$/.test(col)) {
      scores.leads += 3;
    }
    if (col === "intent" || col === "source") scores.leads += 1;
  }

  if (scores.service_providers >= scores.properties && scores.service_providers >= scores.leads && scores.service_providers > 0) {
    return "service_providers";
  }
  if (scores.leads > scores.properties && scores.leads > 0) {
    return "leads";
  }
  return "properties";
}

export function suggestFieldMapping(
  columns: string[],
  kind: ImportRecordKind,
): { mapping: Record<string, string>; extraNoteColumns: string[] } {
  const normalizedPairs = columns.map((col) => ({ raw: col, key: normalizeHeaderKey(col) }));
  const fields = TARGET_FIELDS[kind];
  const mapping: Record<string, string> = {};
  const usedColumns = new Set<string>();

  for (const field of fields) {
    let matched: string | null = null;
    // Exact key or exact synonym match first
    for (const syn of field.synonyms) {
      const exact = normalizedPairs.find((p) => !usedColumns.has(p.raw) && (p.key === syn || p.key.includes(syn)));
      if (exact) {
        matched = exact.raw;
        break;
      }
    }
    if (matched) {
      mapping[field.key] = matched;
      usedColumns.add(matched);
    }
  }

  // Remaining unmapped metadata/remark columns useful to preserve in notes
  const extraNoteColumns = normalizedPairs
    .filter(
      (p) =>
        !usedColumns.has(p.raw) &&
        /(rera|remark|note|status|comment|source|tag|category)/.test(p.key),
    )
    .map((p) => p.raw);

  return { mapping, extraNoteColumns };
}

export function parseWorksheetPreview(
  workbook: ExcelJS.Workbook,
  requestedSheetIndex = 0,
): ParsedSpreadsheetPreview {
  const sheetNames = workbook.worksheets.map((ws) => ws.name || "Sheet");
  const activeSheetIndex =
    requestedSheetIndex >= 0 && requestedSheetIndex < workbook.worksheets.length
      ? requestedSheetIndex
      : 0;
  const worksheet = workbook.worksheets[activeSheetIndex];
  if (!worksheet) {
    return {
      sheetNames,
      activeSheetIndex: 0,
      columns: [],
      rows: [],
      totalRows: 0,
      suggestedKind: "properties",
      suggestedMapping: {},
      suggestedExtraNoteColumns: [],
    };
  }

  // Locate header row cleanly (first row in top 5 with >= 2 non-empty cells)
  let headerRowNumber = 1;
  let foundHeader = false;
  worksheet.eachRow({ includeEmpty: false }, (row, rowNum) => {
    if (foundHeader || rowNum > 5) return;
    let nonEmpty = 0;
    row.eachCell({ includeEmpty: false }, (cell) => {
      if (extractCellText(cell)) nonEmpty += 1;
    });
    if (nonEmpty >= 2) {
      headerRowNumber = rowNum;
      foundHeader = true;
    }
  });

  const colIndexToName = new Map<number, string>();
  const columns: string[] = [];
  const seenNames = new Map<string, number>();

  worksheet.getRow(headerRowNumber).eachCell({ includeEmpty: false }, (cell, colIdx) => {
    const rawTitle = extractCellText(cell);
    if (!rawTitle) return;
    const count = seenNames.get(rawTitle) ?? 0;
    seenNames.set(rawTitle, count + 1);
    const uniqueName = count === 0 ? rawTitle : `${rawTitle} (${count + 1})`;
    colIndexToName.set(colIdx, uniqueName);
    columns.push(uniqueName);
  });

  const rows: ParsedSpreadsheetRow[] = [];
  worksheet.eachRow({ includeEmpty: false }, (row, rowNum) => {
    if (rowNum <= headerRowNumber) return;
    const cells: Record<string, string> = {};
    let filledCount = 0;
    for (const [colIdx, colName] of colIndexToName.entries()) {
      const val = extractCellText(row.getCell(colIdx));
      cells[colName] = val;
      if (val) filledCount += 1;
    }
    // Also detect orphan cells outside named columns in note rows
    let rawNonEmpty = 0;
    let firstRawText = "";
    row.eachCell({ includeEmpty: false }, (cell) => {
      const txt = extractCellText(cell);
      if (txt) {
        rawNonEmpty += 1;
        if (!firstRawText) firstRawText = txt;
      }
    });
    if (filledCount === 0 && rawNonEmpty === 0) return;

    const isLikelyNoteRow =
      (columns.length >= 3 && filledCount <= 1) ||
      /^(source|note|notes|total|summary|disclaimer|footer)\s*:/i.test(firstRawText);

    rows.push({
      rowNumber: rowNum,
      cells,
      filledCount,
      isLikelyNoteRow,
    });
  });

  const suggestedKind = suggestImportKind(columns);
  const { mapping, extraNoteColumns } = suggestFieldMapping(columns, suggestedKind);

  return {
    sheetNames,
    activeSheetIndex,
    columns,
    rows,
    totalRows: rows.length,
    suggestedKind,
    suggestedMapping: mapping,
    suggestedExtraNoteColumns: extraNoteColumns,
  };
}

export function resolveMappedValue(options: {
  cells: Record<string, string>;
  fieldKey: string;
  mapping: Record<string, string>;
  defaults?: Record<string, string>;
  extraNoteColumns?: string[];
}): string {
  const mappedCol = options.mapping[options.fieldKey];
  const raw = mappedCol && mappedCol in options.cells ? options.cells[mappedCol].trim() : "";
  const fallback = options.defaults?.[options.fieldKey]?.trim() || "";

  if (options.fieldKey === "notes") {
    const parts: string[] = [];
    if (raw) parts.push(raw);
    for (const extraCol of options.extraNoteColumns || []) {
      if (extraCol === mappedCol) continue;
      const extraVal = options.cells[extraCol]?.trim();
      if (extraVal) parts.push(`${extraCol}: ${extraVal}`);
    }
    if (parts.length > 0) return parts.join(" | ");
    return fallback;
  }

  return raw || fallback;
}
