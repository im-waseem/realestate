import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { Readable } from "node:stream";
import ExcelJS from "exceljs";
import { currentUser } from "@/lib/auth";
import { hasAgencyFeature } from "@/lib/features";
import {
  isValidEmail,
  isValidPhone,
  LEAD_SOURCES,
  LEAD_STATUSES,
  normalizeHeaderKey,
  parseWorksheetPreview,
  PROPERTY_TYPES,
  resolveMappedValue,
  type ImportRecordKind,
} from "@/lib/import/spreadsheet";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export const runtime = "nodejs";

class ImportInputError extends Error {}

function cellText(cell: ExcelJS.Cell) {
  const raw = cell.value as unknown;
  if (raw === null || raw === undefined) return "";
  if (raw instanceof Date) return raw.toISOString();
  if (typeof raw === "object") {
    if ("formula" in raw || "sharedFormula" in raw) {
      const value = raw as Record<string, unknown>;
      if ("result" in value && value.result !== undefined && value.result !== null && typeof value.result !== "object") {
        return String(value.result).trim();
      }
      throw new Error("Formula cells aren’t supported. Paste values into the template first.");
    }
    const value = raw as Record<string, unknown>;
    if ("text" in value) return String(value.text ?? "").trim();
    if ("result" in value) return String(value.result ?? "").trim();
    return "";
  }
  return String(raw).trim();
}

function parseNumber(value: string, label: string, min: number, max: number, integer = false) {
  const cleaned = value.replace(/[₹,\s]/g, "");
  const number = Number(cleaned);
  if (!cleaned || !Number.isFinite(number) || number < min || number > max || (integer && !Number.isInteger(number))) {
    throw new Error(`${label} must be ${integer ? "a whole number" : "a number"} between ${min} and ${max}.`);
  }
  return number;
}

function optionalNumber(value: string, label: string, min: number, max: number, integer = false) {
  return value.trim() ? parseNumber(value, label, min, max, integer) : null;
}

function worksheetRows(worksheet: ExcelJS.Worksheet) {
  const headers = new Map<string, number>();
  worksheet.getRow(1).eachCell({ includeEmpty: false }, (cell, column) => {
    const header = normalizeHeaderKey(cellText(cell));
    if (header) headers.set(header, column);
  });
  const rows: { rowNumber: number; values: (header: string) => string }[] = [];
  worksheet.eachRow({ includeEmpty: false }, (row, rowNumber) => {
    if (rowNumber === 1 || row.actualCellCount === 0) return;
    rows.push({
      rowNumber,
      values: (header) => {
        const column = headers.get(header);
        return column ? cellText(row.getCell(column)) : "";
      },
    });
  });
  return { headers, rows };
}

function requireColumns(headers: Map<string, number>, required: string[]) {
  const missing = required.filter((header) => !headers.has(header));
  if (missing.length) {
    throw new ImportInputError(`Missing columns: ${missing.join(", ")}. Download and use the matching template or use Smart Filter & Map.`);
  }
}

function buildPropertyRecord(values: (header: string) => string, agencyId: string) {
  const title = values("title");
  const intent = values("intent").toLowerCase();
  const type = values("type");
  const matchedType =
    PROPERTY_TYPES.find((t) => t.toLowerCase() === type.toLowerCase()) || type;
  const propertyCategory =
    values("property_category").toLowerCase() ||
    (matchedType === "Plot"
      ? "land"
      : ["Office", "Shop", "Showroom", "Warehouse"].includes(matchedType)
        ? "commercial"
        : "residential");
  const transactionType =
    values("transaction_type").toLowerCase() || (intent === "sale" ? "resale" : "");
  const city = values("city");
  const locality = values("locality");
  const address = values("address") || locality;
  const description = values("description") || `${title}${locality ? ` in ${locality}` : ""}`;
  const ownerName = values("owner_name");
  const phone = values("owner_phone");
  const email = values("owner_email").toLowerCase();
  const amenities = values("amenities");
  const floorNumber = optionalNumber(values("floor_number"), "floor_number", 0, 200, true) ?? 0;
  const totalFloors = optionalNumber(values("total_floors"), "total_floors", 1, 200, true);

  if (title.length < 2 || title.length > 150) {
    throw new Error("Property title must be between 2 and 150 characters.");
  }
  if (!["sale", "rent", "lease"].includes(intent)) {
    throw new Error("Intent must be sale, rent, or lease.");
  }
  if (!PROPERTY_TYPES.includes(matchedType as (typeof PROPERTY_TYPES)[number])) {
    throw new Error(`Type must match one of: ${PROPERTY_TYPES.join(", ")}.`);
  }
  if (city.length < 1 || city.length > 100 || locality.length < 1 || locality.length > 150) {
    throw new Error("City or locality is missing or too long.");
  }
  if (address.length < 1 || address.length > 500) {
    throw new Error("Address must be between 1 and 500 characters.");
  }
  if (description.length < 1 || description.length > 5000) {
    throw new Error("Description is required and must be under 5000 characters.");
  }
  if (ownerName.length > 100 || amenities.length > 1000) {
    throw new Error("Owner name or amenities is too long.");
  }
  if (totalFloors !== null && floorNumber > totalFloors) {
    throw new Error("Floor number cannot be higher than total floors.");
  }
  if (phone && !isValidPhone(phone)) {
    throw new Error("Owner phone must be a valid phone number.");
  }
  if (!isValidEmail(email)) {
    throw new Error("Owner email must be a valid email address.");
  }

  return {
    id: randomUUID(),
    agency_id: agencyId,
    title,
    intent,
    property_category: propertyCategory,
    transaction_type: transactionType,
    type: matchedType,
    price: parseNumber(values("price"), "price", 1, 1e12),
    area: parseNumber(values("area") || "1000", "area", 1, 1e8),
    beds: optionalNumber(values("beds"), "beds", 0, 50, true) ?? 0,
    baths: optionalNumber(values("baths"), "baths", 0, 50, true) ?? 0,
    locality,
    city,
    address,
    lat: optionalNumber(values("lat"), "lat", -90, 90) ?? 12.9716,
    lng: optionalNumber(values("lng"), "lng", -180, 180) ?? 77.5946,
    description,
    amenities,
    owner_name: ownerName,
    owner_phone: phone,
    owner_email: email,
    images: "[]",
    status: "pending",
    floor_number: floorNumber,
    total_floors: totalFloors,
    car_parking: optionalNumber(values("car_parking"), "car_parking", 0, 100, true) ?? 0,
    two_wheeler_parking:
      optionalNumber(values("two_wheeler_parking"), "two_wheeler_parking", 0, 100, true) ?? 0,
    furnishing: ["furnished", "semi_furnished", "unfurnished", "not_applicable"].includes(
      values("furnishing"),
    )
      ? values("furnishing")
      : "unfurnished",
    age_years: optionalNumber(values("age_years"), "age_years", 0, 200, true),
    khata_status: values("khata_status") || "not_checked",
    title_document_status: values("title_document_status") || "not_provided",
    encumbrance_status: values("encumbrance_status") || "not_provided",
    rera_status: values("rera_status") || "not_checked",
    rera_project_number: values("rera_project_number"),
    rera_exemption_reason: values("rera_exemption_reason"),
    building_approval_status: values("building_approval_status") || "not_checked",
    survey_number: values("survey_number"),
    land_use: values("land_use") || "unknown",
    land_conversion_status: values("land_conversion_status") || "not_checked",
    permitted_use: values("permitted_use"),
  };
}

function buildLeadRecord(values: (header: string) => string, agencyId: string) {
  const name = values("name");
  const phone = values("phone");
  const email = values("email").toLowerCase();
  const intent = values("intent").toLowerCase() || "buy";
  const requirements = values("requirements") || values("notes") || "Imported spreadsheet contact";
  const clientAddress = values("client_address");
  const notes = values("notes");
  const source = values("source").toLowerCase() || "other";
  const status = values("status").toLowerCase() || "new";

  if (name.length < 1 || name.length > 100) {
    throw new Error("Customer name must be between 1 and 100 characters.");
  }
  if (!isValidPhone(phone)) {
    throw new Error("Phone must be valid (7–25 digits).");
  }
  if (!isValidEmail(email)) {
    throw new Error("Email must be valid when provided.");
  }
  if (!["buy", "sell", "rent", "lease"].includes(intent)) {
    throw new Error("Intent must be buy, sell, rent, or lease.");
  }
  if (requirements.length < 1 || requirements.length > 2000) {
    throw new Error("Requirements must be between 1 and 2000 characters.");
  }
  if (clientAddress.length > 500) {
    throw new Error("Client address must be under 500 characters.");
  }
  if (notes.length > 4000) {
    throw new Error("Notes must be under 4000 characters.");
  }
  if (!LEAD_SOURCES.includes(source as (typeof LEAD_SOURCES)[number])) {
    throw new Error(`Source must be one of: ${LEAD_SOURCES.join(", ")}.`);
  }
  if (!LEAD_STATUSES.includes(status as (typeof LEAD_STATUSES)[number])) {
    throw new Error(`Status must be one of: ${LEAD_STATUSES.join(", ")}.`);
  }

  return {
    id: randomUUID(),
    agency_id: agencyId,
    property_id: null,
    name,
    phone,
    email,
    client_address: clientAddress,
    source,
    intent,
    requirements,
    status,
    notes,
  };
}

function buildServiceProviderRecord(values: (header: string) => string, agencyId: string) {
  const name = values("name").trim();
  const category = (values("category").trim() || "Channel partner").slice(0, 60);
  const phone = values("phone").trim();
  const serviceArea = (values("service_area").trim() || "Bengaluru").slice(0, 200);
  const address = values("address").trim().slice(0, 500);
  const email = values("email").trim().toLowerCase();
  const notes = values("notes").trim().slice(0, 2000);

  if (name.length < 2 || name.length > 100) {
    throw new Error("Partner / firm name must be between 2 and 100 characters.");
  }
  if (category.length < 2 || category.length > 60) {
    throw new Error("Category must be between 2 and 60 characters.");
  }
  if (!isValidPhone(phone)) {
    throw new Error("Phone must be valid (7–25 characters).");
  }
  if (serviceArea.length < 2 || serviceArea.length > 200) {
    throw new Error("Service area must be between 2 and 200 characters.");
  }
  if (!isValidEmail(email)) {
    throw new Error("Email must be valid when provided.");
  }

  return {
    id: randomUUID(),
    agency_id: agencyId,
    name,
    category,
    phone,
    email,
    service_area: serviceArea,
    address,
    notes,
    is_active: true,
  };
}

async function checkAgencyQuota(
  supabase: Awaited<ReturnType<typeof createSupabaseServerClient>>,
  kind: ImportRecordKind,
  agencyId: string,
  incomingCount: number,
) {
  const tableName =
    kind === "properties"
      ? "properties"
      : kind === "leads"
        ? "leads"
        : "service_providers";

  const { count } = await supabase
    .from(tableName)
    .select("id", { count: "exact", head: true })
    .eq("agency_id", agencyId);

  const existing = count || 0;
  const maxAllowed = 30;
  if (existing + incomingCount > maxAllowed) {
    const remaining = Math.max(0, maxAllowed - existing);
    const label =
      kind === "properties"
        ? "properties"
        : kind === "leads"
          ? "customer enquiries"
          : "partners / service providers";
    throw new ImportInputError(
      `This agency currently has ${existing} ${label} (limit ${maxAllowed}). You selected ${incomingCount}; filter to ${remaining} rows or fewer to import.`,
    );
  }
}

export async function POST(request: Request) {
  const user = await currentUser();
  if (!user || (user.role !== "super_admin" && (!user.agency_id || user.agency_status !== "approved"))) {
    return Response.json({ error: "Sign in to an approved agency or admin account first." }, { status: 401 });
  }
  if (request.headers.get("origin") !== new URL(request.url).origin) {
    return Response.json({ error: "Invalid request origin." }, { status: 403 });
  }

  const contentType = request.headers.get("content-type") || "";

  // JSON commit flow from Smart Filter & Map UI
  if (contentType.includes("application/json")) {
    try {
      const body = (await request.json()) as {
        kind?: string;
        agency_id?: string;
        mapping?: Record<string, string>;
        defaults?: Record<string, string>;
        extraNoteColumns?: string[];
        selectedRows?: Array<{ rowNumber: number; cells: Record<string, string> }>;
      };

      const kind = body.kind as ImportRecordKind;
      if (kind !== "properties" && kind !== "leads" && kind !== "service_providers") {
        return Response.json({ error: "Choose properties, enquiries, or partners / service providers." }, { status: 400 });
      }
      if (kind === "service_providers" && !hasAgencyFeature(user, "tools")) {
        return Response.json({ error: "The tools & service provider directory feature is not enabled for your agency." }, { status: 403 });
      }

      const selectedRows = Array.isArray(body.selectedRows) ? body.selectedRows : [];
      if (selectedRows.length === 0) {
        return Response.json({ error: "Select at least one row to import." }, { status: 400 });
      }
      if (selectedRows.length > 500) {
        return Response.json({ error: "Import up to 500 rows at a time." }, { status: 413 });
      }

      const agencyId = user.role === "super_admin" ? String(body.agency_id || "") : user.agency_id || "";
      if (!agencyId) {
        return Response.json({ error: "Select an agency for these records." }, { status: 400 });
      }

      const supabase = await createSupabaseServerClient();
      const { data: agency, error: agencyError } = await supabase
        .from("agencies")
        .select("id,status")
        .eq("id", agencyId)
        .maybeSingle();
      if (agencyError) throw new Error(`Unable to verify agency: ${agencyError.message}`);
      if (!agency || (user.role !== "super_admin" && agency.status !== "approved")) {
        return Response.json({ error: "Select a valid approved agency." }, { status: 400 });
      }

      const mapping = body.mapping && typeof body.mapping === "object" ? body.mapping : {};
      const defaults = body.defaults && typeof body.defaults === "object" ? body.defaults : {};
      const extraNoteColumns = Array.isArray(body.extraNoteColumns) ? body.extraNoteColumns : [];

      const errors: string[] = [];
      const propertyRecords: ReturnType<typeof buildPropertyRecord>[] = [];
      const leadRecords: ReturnType<typeof buildLeadRecord>[] = [];
      const providerRecords: ReturnType<typeof buildServiceProviderRecord>[] = [];

      for (const row of selectedRows) {
        const resolver = (fieldKey: string) =>
          resolveMappedValue({
            cells: row.cells || {},
            fieldKey,
            mapping,
            defaults,
            extraNoteColumns,
          });
        try {
          if (kind === "properties") propertyRecords.push(buildPropertyRecord(resolver, agencyId));
          else if (kind === "leads") leadRecords.push(buildLeadRecord(resolver, agencyId));
          else providerRecords.push(buildServiceProviderRecord(resolver, agencyId));
        } catch (error) {
          errors.push(`Row ${row.rowNumber}: ${error instanceof Error ? error.message : "invalid data"}`);
        }
      }

      if (errors.length) {
        return Response.json(
          {
            error: "Some selected rows need adjustment or should be unchecked before importing.",
            rows: errors.slice(0, 30),
            omittedErrors: Math.max(0, errors.length - 30),
          },
          { status: 400 },
        );
      }

      await checkAgencyQuota(supabase, kind, agencyId, selectedRows.length);

      const insertResult =
        kind === "properties"
          ? await supabase.from("properties").insert(propertyRecords)
          : kind === "leads"
            ? await supabase.from("leads").insert(leadRecords)
            : await supabase.from("service_providers").insert(providerRecords);

      if (insertResult.error) {
        throw new Error(`Import was not saved: ${insertResult.error.message}`);
      }

      const labelMap: Record<ImportRecordKind, string> = {
        properties: "properties",
        leads: "enquiries",
        service_providers: "service providers",
      };

      await supabase.from("activity").insert({
        id: randomUUID(),
        agency_id: agencyId,
        actor: user.name,
        action: `Imported ${selectedRows.length} filtered ${labelMap[kind]} from a workbook`,
      });

      revalidatePath("/dashboard");
      revalidatePath("/dashboard/properties");
      revalidatePath("/dashboard/services");
      revalidatePath("/dashboard/import");

      return Response.json({ imported: selectedRows.length, kind }, { status: 201 });
    } catch (error) {
      if (error instanceof ImportInputError) {
        return Response.json({ error: error.message }, { status: 400 });
      }
      console.error("Filtered spreadsheet import failed:", error);
      return Response.json(
        { error: error instanceof Error ? error.message : "Spreadsheet import failed." },
        { status: 500 },
      );
    }
  }

  // FormData flow: supports mode=preview OR legacy strict template import
  if (Number(request.headers.get("content-length") || 0) > 5 * 1024 * 1024 + 20_000) {
    return Response.json({ error: "Maximum spreadsheet size is 5 MB." }, { status: 413 });
  }

  try {
    const form = await request.formData();
    const file = form.get("file");
    const mode = String(form.get("mode") || "");
    if (!(file instanceof File) || file.size < 1 || file.size > 5 * 1024 * 1024) {
      return Response.json({ error: "Choose a workbook under 5 MB." }, { status: 413 });
    }

    const extension = file.name.toLowerCase().split(".").pop();
    const bytes = Buffer.from(await file.arrayBuffer());
    const workbook = new ExcelJS.Workbook();
    if (extension === "csv") {
      await workbook.csv.read(Readable.from([bytes]));
    } else if (extension === "xlsx") {
      await workbook.xlsx.load(bytes as unknown as Parameters<typeof workbook.xlsx.load>[0]);
    } else {
      return Response.json({ error: "Use an .xlsx workbook or a .csv file saved from Excel." }, { status: 400 });
    }

    if (mode === "preview") {
      const sheetIdx = Number(form.get("worksheetIndex") || 0);
      const preview = parseWorksheetPreview(workbook, Number.isFinite(sheetIdx) ? sheetIdx : 0);
      if (!preview.columns.length || !preview.rows.length) {
        return Response.json({ error: "The selected worksheet has no header columns or data rows." }, { status: 400 });
      }
      if (preview.rows.length > 500) {
        return Response.json({ error: "Import up to 500 rows at a time." }, { status: 413 });
      }
      return Response.json({ preview }, { status: 200 });
    }

    // Legacy strict template upload
    const kind = String(form.get("kind") || "") as ImportRecordKind;
    if (kind !== "properties" && kind !== "leads" && kind !== "service_providers") {
      return Response.json({ error: "Choose properties, enquiries, or partners / service providers to import." }, { status: 400 });
    }
    if (kind === "service_providers" && !hasAgencyFeature(user, "tools")) {
      return Response.json({ error: "The tools feature is not enabled for your agency." }, { status: 403 });
    }

    const worksheet = workbook.worksheets[0];
    if (!worksheet) return Response.json({ error: "The workbook has no worksheets." }, { status: 400 });
    const { headers, rows } = worksheetRows(worksheet);
    if (!rows.length) return Response.json({ error: "The first worksheet has no data rows." }, { status: 400 });
    if (rows.length > 500) return Response.json({ error: "Import up to 500 rows at a time." }, { status: 413 });

    const agencyId = user.role === "super_admin" ? String(form.get("agency_id") || "") : user.agency_id || "";
    if (!agencyId) return Response.json({ error: "Select an agency for these records." }, { status: 400 });
    const supabase = await createSupabaseServerClient();
    const { data: agency, error: agencyError } = await supabase.from("agencies").select("id,status").eq("id", agencyId).maybeSingle();
    if (agencyError) throw new Error(`Unable to verify agency: ${agencyError.message}`);
    if (!agency || (user.role !== "super_admin" && agency.status !== "approved")) {
      return Response.json({ error: "Select a valid approved agency." }, { status: 400 });
    }

    const required =
      kind === "properties"
        ? ["title", "intent", "type", "price", "area", "locality", "city", "address", "lat", "lng", "description"]
        : kind === "leads"
          ? ["name", "phone", "intent", "requirements"]
          : ["name", "phone", "service_area"];
    requireColumns(headers, required);

    await checkAgencyQuota(supabase, kind, agencyId, rows.length);

    const errors: string[] = [];
    const propertyRecords: ReturnType<typeof buildPropertyRecord>[] = [];
    const leadRecords: ReturnType<typeof buildLeadRecord>[] = [];
    const providerRecords: ReturnType<typeof buildServiceProviderRecord>[] = [];

    for (const row of rows) {
      try {
        if (kind === "properties") propertyRecords.push(buildPropertyRecord(row.values, agencyId));
        else if (kind === "leads") leadRecords.push(buildLeadRecord(row.values, agencyId));
        else providerRecords.push(buildServiceProviderRecord(row.values, agencyId));
      } catch (error) {
        errors.push(`Row ${row.rowNumber}: ${error instanceof Error ? error.message : "invalid data"}`);
      }
    }
    if (errors.length) {
      return Response.json(
        {
          error: "Fix the listed rows and import again.",
          rows: errors.slice(0, 30),
          omittedErrors: Math.max(0, errors.length - 30),
        },
        { status: 400 },
      );
    }

    const insertResult =
      kind === "properties"
        ? await supabase.from("properties").insert(propertyRecords)
        : kind === "leads"
          ? await supabase.from("leads").insert(leadRecords)
          : await supabase.from("service_providers").insert(providerRecords);
    if (insertResult.error) throw new Error(`Import was not saved: ${insertResult.error.message}`);
    const imported = rows.length;
    await supabase.from("activity").insert({ id: randomUUID(), agency_id: agencyId, actor: user.name, action: `Imported ${imported} ${kind} from a workbook` });
    revalidatePath("/dashboard");
    revalidatePath("/dashboard/properties");
    revalidatePath("/dashboard/services");
    return Response.json({ imported }, { status: 201 });
  } catch (error) {
    if (error instanceof ImportInputError) return Response.json({ error: error.message }, { status: 400 });
    console.error("Spreadsheet import failed:", error);
    return Response.json({ error: "Spreadsheet import failed. Check the workbook and try again." }, { status: 500 });
  }
}
