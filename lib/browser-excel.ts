export type ExcelSheetData = { name: string; rows: Record<string, unknown>[] };

export async function downloadExcelWorkbook(filename: string, sheets: ExcelSheetData[]) {
  const ExcelJS = await import("exceljs");
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "Waseem Realty";
  workbook.created = new Date();
  for (const item of sheets) {
    const sheet = workbook.addWorksheet(item.name.slice(0, 31));
    if (!item.rows.length) {
      sheet.addRow(["No records"]);
      continue;
    }
    const keys = [...new Set(item.rows.flatMap((row) => Object.keys(row)))];
    sheet.columns = keys.map((key) => ({ header: key.replace(/_/g, " ").replace(/\b\w/g, (letter) => letter.toUpperCase()), key, width: Math.min(34, Math.max(14, key.length + 3)) }));
    for (const row of item.rows) sheet.addRow(Object.fromEntries(keys.map((key) => {
      const value = row[key];
      const safeValue = typeof value === "string" && /^[=+@\-]/.test(value) ? `'${value}` : value;
      return [key, safeValue === null || safeValue === undefined ? "" : typeof safeValue === "object" ? JSON.stringify(safeValue) : safeValue];
    })));
    sheet.views = [{ state: "frozen", ySplit: 1 }];
    sheet.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: keys.length } };
    sheet.getRow(1).height = 26;
    sheet.getRow(1).font = { bold: true, color: { argb: "FFFFFFFF" } };
    sheet.getRow(1).fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF315E4B" } };
  }
  const buffer = await workbook.xlsx.writeBuffer();
  const blob = new Blob([buffer as BlobPart], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1200);
}
