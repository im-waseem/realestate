import ExcelJS from "exceljs";
import { describe, expect, it } from "vitest";
import {
  isValidPhone,
  parseWorksheetPreview,
  resolveMappedValue,
  suggestFieldMapping,
  suggestImportKind,
} from "@/lib/import/spreadsheet";

describe("Smart Excel Workbook Parser, Auto-Mapper & Filtering", () => {
  it("parses channel partner workbooks, auto-detects service_providers, and flags footer note rows", async () => {
    const workbook = new ExcelJS.Workbook();
    const sheet = workbook.addWorksheet("Channel Partners");
    sheet.addRow(["Area", "Firm", "Phone", "Address", "RERA No.", "Status / Remarks"]);
    sheet.addRow([
      "East",
      "Valuepersqft",
      "+91 63662 29758",
      "Tapaswiji Info Park, Whitefield 560066",
      "",
      "",
    ]);
    sheet.addRow([
      "North",
      "Dhani Properties",
      "+91 96864 04647",
      "Yelahanka New Town 560064",
      "PRM/KA/RERA/TEST",
      "Verified",
    ]);
    sheet.addRow([
      "Source: Google Places listings, 24 Dec 2026. Fill in RERA No. and Status after checking rera.karnataka.gov.in.",
    ]);

    const preview = parseWorksheetPreview(workbook, 0);
    expect(preview.sheetNames).toEqual(["Channel Partners"]);
    expect(preview.columns).toEqual([
      "Area",
      "Firm",
      "Phone",
      "Address",
      "RERA No.",
      "Status / Remarks",
    ]);
    expect(preview.totalRows).toBe(3);
    expect(preview.suggestedKind).toBe("service_providers");

    expect(preview.suggestedMapping.name).toBe("Firm");
    expect(preview.suggestedMapping.phone).toBe("Phone");
    expect(preview.suggestedMapping.service_area).toBe("Area");
    expect(preview.suggestedMapping.address).toBe("Address");

    expect(preview.rows[0].isLikelyNoteRow).toBe(false);
    expect(preview.rows[1].isLikelyNoteRow).toBe(false);
    expect(preview.rows[2].isLikelyNoteRow).toBe(true);

    const mappedRow = {
      name: resolveMappedValue({
        cells: preview.rows[1].cells,
        fieldKey: "name",
        mapping: preview.suggestedMapping,
      }),
      phone: resolveMappedValue({
        cells: preview.rows[1].cells,
        fieldKey: "phone",
        mapping: preview.suggestedMapping,
      }),
      category: resolveMappedValue({
        cells: preview.rows[1].cells,
        fieldKey: "category",
        mapping: preview.suggestedMapping,
        defaults: { category: "Channel partner" },
      }),
      notes: resolveMappedValue({
        cells: preview.rows[1].cells,
        fieldKey: "notes",
        mapping: preview.suggestedMapping,
        extraNoteColumns: preview.suggestedExtraNoteColumns,
      }),
    };

    expect(mappedRow.name).toBe("Dhani Properties");
    expect(isValidPhone(mappedRow.phone)).toBe(true);
    expect(mappedRow.category).toBe("Channel partner");
    expect(mappedRow.notes).toContain("PRM/KA/RERA/TEST");
    expect(mappedRow.notes).toContain("Verified");
  });

  it("correctly suggests properties or leads when matching headers exist", () => {
    expect(
      suggestImportKind(["Title", "Intent", "Type", "Price", "Beds", "Locality", "City"]),
    ).toBe("properties");
    expect(
      suggestImportKind(["Customer Name", "Phone", "Intent", "Requirements", "Budget"]),
    ).toBe("leads");

    const propMap = suggestFieldMapping(
      ["Project Name", "Locality", "City", "Asking Price", "Sqft", "BHK"],
      "properties",
    );
    expect(propMap.mapping.title).toBe("Project Name");
    expect(propMap.mapping.price).toBe("Asking Price");
    expect(propMap.mapping.beds).toBe("BHK");
  });

  it("handles switching to leads with default buy intent and maps phone/name/area cleanly", () => {
    const columns = ["Area", "Firm", "Phone", "Address", "RERA No.", "Status / Remarks"];
    const { mapping, extraNoteColumns } = suggestFieldMapping(columns, "leads");

    expect(mapping.name).toBe("Firm");
    expect(mapping.phone).toBe("Phone");
    expect(mapping.client_address).toBe("Address");

    const sampleCells = {
      Area: "East",
      Firm: "Valuepersqft",
      Phone: "+91 63662 29758",
      Address: "Tapaswiji Info Park, Whitefield 560066",
      "RERA No.": "",
      "Status / Remarks": "",
    };

    expect(
      resolveMappedValue({
        cells: sampleCells,
        fieldKey: "intent",
        mapping,
        defaults: { intent: "buy" },
        extraNoteColumns,
      }),
    ).toBe("buy");
  });
});
