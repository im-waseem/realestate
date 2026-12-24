import Link from "next/link";
import { notFound } from "next/navigation";
import { DashboardRouteShell } from "@/components/dashboard/dashboard-route-shell";
import { WorkbookImport } from "@/components/dashboard/workbook-import";
import { requireUser } from "@/lib/auth";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { supabaseData } from "@/lib/supabase/results";
import type { Metadata } from "next";

export const metadata: Metadata = { title: "Import records", robots: { index: false, follow: false } };

export default async function ImportRecords({ searchParams }: { searchParams: Promise<{ kind?: string }> }) {
  const user = await requireUser();
  const query = await searchParams;
  const superAdmin = user.role === "super_admin";
  if (!superAdmin && !user.agency_id) notFound();

  const supabase = await createSupabaseServerClient();
  let agencies: { id: string; name: string; status: string }[] = [];
  if (superAdmin) {
    const result = await supabase.from("agencies").select("id,name,status").order("name");
    agencies = supabaseData(result.data, result.error, "Unable to load agencies");
  }

  const initialKind =
    query.kind === "leads"
      ? "leads"
      : query.kind === "service_providers"
        ? "service_providers"
        : "properties";
  const backHref =
    initialKind === "leads"
      ? "/dashboard#leads"
      : initialKind === "service_providers"
        ? "/dashboard#services"
        : "/dashboard/properties";
  const backLabel =
    initialKind === "leads"
      ? "enquiries"
      : initialKind === "service_providers"
        ? "service providers"
        : "properties";

  return (
    <DashboardRouteShell user={user} title="Import data" currentPath="/dashboard/import">
      <div className={`workspace editor data-import-page ${superAdmin ? "platform-workspace" : "agency-workspace"}`}>
        <p className="kicker">AGENCY DATA</p>
        <div className="workspace-title">
          <div>
            <h1>Import agency records</h1>
            <p className="muted">Upload an Excel workbook or CSV, filter rows and columns you need, and add properties, customer enquiries, or channel partners directly to your dashboard.</p>
          </div>
          <Link className="btn workspace-secondary" href={backHref}>← Back to {backLabel}</Link>
        </div>
        <WorkbookImport agencies={agencies} superAdmin={superAdmin} initialKind={initialKind} />
      </div>
    </DashboardRouteShell>
  );
}
