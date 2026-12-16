import "server-only";
import { Readable } from "node:stream";
import ExcelJS from "exceljs";
import { extractText } from "unpdf";

const MAX_PDF_BYTES = 8 * 1024 * 1024;
const MAX_PDF_PAGES = 25;
const MAX_SPREADSHEET_BYTES = 5 * 1024 * 1024;
const MAX_EXTRACTED_CHARS = 35_000;

export class FileImportError extends Error {
  readonly status: number;
  constructor(message: string, status = 400) {
    super(message);
    this.name = "FileImportError";
    this.status = status;
  }
}

export async function extractTextFromPdfBuffer(
  buffer: Buffer,
  fileName: string,
): Promise<{ text: string; pageCount: number; processedPages: number }> {
  if (!/\.pdf$/i.test(fileName)) {
    throw new FileImportError("Please upload a valid .pdf file.");
  }
  if (buffer.byteLength === 0 || buffer.byteLength > MAX_PDF_BYTES) {
    throw new FileImportError("PDF files must be non-empty and up to 8 MB.");
  }
  const magic = buffer.subarray(0, 5).toString("ascii");
  if (magic !== "%PDF-") {
    throw new FileImportError("File contents do not match a valid PDF document.");
  }

  const parsed = await extractText(new Uint8Array(buffer), { mergePages: false });
  const pages = Array.isArray(parsed.text) ? parsed.text : [String(parsed.text || "")];
  const processedPages = Math.min(pages.length, MAX_PDF_PAGES);
  const merged = pages
    .slice(0, processedPages)
    .map((pageText, idx) => `--- Page ${idx + 1} ---\n${String(pageText || "").trim()}`)
    .join("\n\n")
    .trim()
    .slice(0, MAX_EXTRACTED_CHARS);

  if (merged.replace(/--- Page \d+ ---/g, "").trim().length < 15) {
    throw new FileImportError(
      "This PDF appears to be a scanned image with no selectable text. Try pasting text on a website or uploading an Excel/CSV file.",
    );
  }

  return {
    text: merged,
    pageCount: parsed.totalPages || pages.length,
    processedPages,
  };
}

function formatWorksheetCellValue(val: unknown): string {
  if (val === null || val === undefined) return "";
  if (val instanceof Date) return val.toISOString().slice(0, 10);
  if (typeof val === "object") {
    const obj = val as Record<string, unknown>;
    if ("formula" in obj || "sharedFormula" in obj) {
      return "result" in obj ? String(obj.result ?? "").trim() : "";
    }
    if ("text" in obj) return String(obj.text ?? "").trim();
    if ("result" in obj) return String(obj.result ?? "").trim();
    return "";
  }
  return String(val).trim();
}

function worksheetToStructuredText(sheet: ExcelJS.Worksheet): string {
  const lines: string[] = [];
  let headerCells: string[] = [];

  sheet.eachRow({ includeEmpty: false }, (row, rowIdx) => {
    if (lines.length >= 250) return;
    const values: string[] = [];
    row.eachCell({ includeEmpty: false }, (cell, colNumber) => {
      values[colNumber - 1] = formatWorksheetCellValue(cell.value);
    });
    const cleanRow = values.map((v) => (v || "").trim());
    if (cleanRow.every((v) => !v)) return;

    if (rowIdx === 1) {
      headerCells = cleanRow;
      return;
    }

    if (headerCells.length > 0 && headerCells.some(Boolean)) {
      const pairs = cleanRow
        .map((v, i) => (v ? `${headerCells[i] || `Column ${i + 1}`}: ${v}` : ""))
        .filter(Boolean);
      if (pairs.length > 0) lines.push(pairs.join(" | "));
    } else {
      lines.push(cleanRow.filter(Boolean).join(" | "));
    }
  });

  return lines.join("\n").slice(0, MAX_EXTRACTED_CHARS);
}

function extractLegacyBiffXlsStrings(buffer: Buffer): string {
  // Verify OLE2 Compound Binary File signature (D0 CF 11 E0)
  const isOle2 =
    buffer.byteLength >= 8 &&
    buffer[0] === 0xd0 &&
    buffer[1] === 0xcf &&
    buffer[2] === 0x11 &&
    buffer[3] === 0xe0;
  if (!isOle2) {
    throw new FileImportError("File does not match a valid .xls Excel workbook.");
  }

  // Extract printable ASCII and UTF-16LE sequences without executing macros
  const asciiMatches = buffer.toString("latin1").match(/[A-Za-z0-9@+.,:/()\- ]{4,}/g) || [];
  const filtered = asciiMatches
    .map((s) => s.trim())
    .filter((s) => /[A-Za-z0-9]/.test(s) && !/^(Root Entry|Workbook|SummaryInformation)$/i.test(s));

  const joined = Array.from(new Set(filtered)).join("\n").slice(0, MAX_EXTRACTED_CHARS);
  if (joined.trim().length < 15) {
    throw new FileImportError(
      "Could not read text from this legacy .xls file. Save it as .xlsx or .csv and re-upload.",
    );
  }
  return joined;
}

export async function extractSpreadsheetFromBuffer(options: {
  buffer: Buffer;
  fileName: string;
  selectedSheet?: string;
}): Promise<{
  sheetNames: string[];
  activeSheet: string;
  text: string;
}> {
  const { buffer, fileName, selectedSheet } = options;
  if (!/\.(xlsx|xls|csv)$/i.test(fileName)) {
    throw new FileImportError("Please upload a .xlsx, .xls, or .csv file.");
  }
  if (buffer.byteLength === 0 || buffer.byteLength > MAX_SPREADSHEET_BYTES) {
    throw new FileImportError("Spreadsheets must be non-empty and up to 5 MB.");
  }

  if (/\.xls$/i.test(fileName)) {
    const text = extractLegacyBiffXlsStrings(buffer);
    return {
      sheetNames: ["Sheet1"],
      activeSheet: "Sheet1",
      text,
    };
  }

  const workbook = new ExcelJS.Workbook();
  if (/\.csv$/i.test(fileName)) {
    await workbook.csv.read(Readable.from(buffer));
  } else {
    // OOXML .xlsx must start with PK\x03\x04 ZIP header
    if (buffer.byteLength < 4 || buffer[0] !== 0x50 || buffer[1] !== 0x4b) {
      throw new FileImportError("File contents do not match a valid .xlsx Excel workbook.");
    }
    const arrayBuffer = buffer.buffer.slice(
      buffer.byteOffset,
      buffer.byteOffset + buffer.byteLength,
    ) as ArrayBuffer;
    await workbook.xlsx.load(arrayBuffer);
  }

  const sheetNames = workbook.worksheets.map((ws) => ws.name);
  if (sheetNames.length === 0) {
    throw new FileImportError("The spreadsheet does not contain any worksheets.");
  }

  const targetName =
    selectedSheet && sheetNames.includes(selectedSheet) ? selectedSheet : sheetNames[0];
  const sheet = workbook.getWorksheet(targetName) || workbook.worksheets[0];
  const text = worksheetToStructuredText(sheet);
  if (!text.trim()) {
    throw new FileImportError(`Worksheet "${targetName}" does not contain extractable data.`);
  }

  return {
    sheetNames,
    activeSheet: sheet.name,
    text,
  };
}
