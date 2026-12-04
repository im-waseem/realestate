import ExcelJS from "exceljs";
import { currentUser } from "@/lib/auth";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { hasAgencyFeature } from "@/lib/features";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

async function collectRows<T>(queryPage: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: { message: string } | null }>) {
  const result: T[] = [];
  const pageSize = 500;
  for (let from = 0; ; from += pageSize) {
    const { data, error } = await queryPage(from, from + pageSize - 1);
    if (error) throw new Error(error.message);
    const rows = data || [];
    result.push(...rows);
    if (rows.length < pageSize) return result;
  }
}

function safeCell(value: unknown) {
  if (value === null || value === undefined) return "";
  if (typeof value === "object") return JSON.stringify(value);
  if (typeof value === "string" && /^[=+@\-]/.test(value)) return `'${value}`;
  return value;
}

function addDataSheet(workbook: ExcelJS.Workbook, name: string, rows: Record<string, unknown>[]) {
  const sheet = workbook.addWorksheet(name.slice(0, 31));
  if (!rows.length) {
    sheet.addRow(["No records"]);
    sheet.getRow(1).font = { italic: true, color: { argb: "FF718076" } };
    return;
  }
  const keys = [...new Set(rows.flatMap((row) => Object.keys(row)))];
  sheet.columns = keys.map((key) => ({ header: key.replace(/_/g, " ").replace(/\b\w/g, (letter) => letter.toUpperCase()), key, width: Math.min(36, Math.max(14, key.length + 3)) }));
  for (const row of rows) sheet.addRow(Object.fromEntries(keys.map((key) => [key, safeCell(row[key])])));
  sheet.views = [{ state: "frozen", ySplit: 1 }];
  sheet.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: keys.length } };
  sheet.getRow(1).height = 28;
  sheet.getRow(1).font = { bold: true, color: { argb: "FFFFFFFF" } };
  sheet.getRow(1).fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF315E4B" } };
}

export async function GET() {
  const user = await currentUser();
  if (!user) return Response.json({ error: "Sign in to export workspace data." }, { status: 401 });
  const isAdmin = user.role === "super_admin";
  if (!isAdmin && !user.agency_id) return Response.json({ error: "No agency workspace is connected to this account." }, { status: 403 });

  try {
    const supabase = await createSupabaseServerClient();
    const agencyId = user.agency_id || "";
    const properties = await collectRows((from, to) => {
      let query = supabase.from("properties").select("*").order("created_at", { ascending: false });
      if (!isAdmin) query = query.eq("agency_id", agencyId);
      return query.range(from, to);
    });
    const leads = await collectRows((from, to) => {
      let query = supabase.from("leads").select("*").order("created_at", { ascending: false });
      if (!isAdmin) query = query.eq("agency_id", agencyId);
      return query.range(from, to);
    });
    const deals = await collectRows((from, to) => {
      let query = supabase.from("property_deals").select("*").order("deal_date", { ascending: false });
      if (!isAdmin) query = query.eq("agency_id", agencyId);
      return query.range(from, to);
    });
    const team = await collectRows((from, to) => {
      let query = supabase.from("profiles").select("id,name,email,role,agency_id,is_active,created_at").neq("role", "super_admin").order("name");
      if (!isAdmin) query = query.eq("agency_id", agencyId);
      return query.range(from, to);
    });
    const agencies = await collectRows((from, to) => {
      let query = supabase.from("agencies").select("*").order("name");
      if (!isAdmin) query = query.eq("id", agencyId);
      return query.range(from, to);
    });

    const providers = isAdmin || hasAgencyFeature(user, "tools")
      ? await collectRows((from, to) => {
          let query = supabase.from("service_providers").select("*").order("name");
          if (!isAdmin) query = query.eq("agency_id", agencyId);
          return query.range(from, to);
        })
      : [];
    const homeLoans = isAdmin || hasAgencyFeature(user, "home_loans")
      ? await collectRows((from, to) => {
          let query = supabase.from("loan_leads").select("*").order("created_at", { ascending: false });
          if (!isAdmin) query = query.eq("agency_id", agencyId);
          return query.range(from, to);
        })
      : [];
    const activity = isAdmin
      ? await collectRows((from, to) => supabase.from("activity").select("*").order("created_at", { ascending: false }).range(from, to))
      : [];

    const workbook = new ExcelJS.Workbook();
    workbook.creator = "Waseem Realty";
    workbook.created = new Date();
    const overview = workbook.addWorksheet("Overview");
    overview.addRows([
      ["Waseem Realty workspace export", ""],
      ["Scope", isAdmin ? "All agencies" : agencies[0]?.name || "Agency workspace"],
      ["Exported at", new Date().toISOString()],
      ["Properties", properties.length], ["Enquiries", leads.length], ["Orders and deals", deals.length],
      ["Team members", team.length], ["Service providers", providers.length], ["Home-loan requests", homeLoans.length],
      ...(isAdmin ? [["Agencies", agencies.length], ["Activity records", activity.length]] : []),
    ]);
    overview.getColumn(1).width = 30;
    overview.getColumn(2).width = 42;
    overview.getRow(1).font = { bold: true, size: 16, color: { argb: "FF315E4B" } };

    addDataSheet(workbook, "Agencies", agencies as unknown as Record<string, unknown>[]);
    addDataSheet(workbook, "Properties", properties as unknown as Record<string, unknown>[]);
    addDataSheet(workbook, "Enquiries", leads as unknown as Record<string, unknown>[]);
    addDataSheet(workbook, "Orders and deals", deals as unknown as Record<string, unknown>[]);
    addDataSheet(workbook, "Team", team as unknown as Record<string, unknown>[]);
    if (isAdmin || hasAgencyFeature(user, "tools")) addDataSheet(workbook, "Service providers", providers as unknown as Record<string, unknown>[]);
    if (isAdmin || hasAgencyFeature(user, "home_loans")) addDataSheet(workbook, "Home-loan requests", homeLoans as unknown as Record<string, unknown>[]);
    if (isAdmin) addDataSheet(workbook, "Activity", activity as unknown as Record<string, unknown>[]);

    const bytes = await workbook.xlsx.writeBuffer();
    const filename = `waseem-realty-workspace-${new Date().toISOString().slice(0, 10)}.xlsx`;
    return new Response(bytes, { headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "private, no-store",
    } });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unable to export workspace data.";
    return Response.json({ error: message }, { status: 500 });
  }
}
