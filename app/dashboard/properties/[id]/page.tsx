import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { DashboardRouteShell } from "@/components/dashboard/dashboard-route-shell";
import { PropertyEditorForm } from "@/components/dashboard/property-editor-form";
import { UiIcon } from "@/components/ui-icon";
import { requireUser } from "@/lib/auth";
import type { Agency, Property } from "@/lib/db";
import { supabaseData } from "@/lib/supabase/results";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Add Property", robots: { index: false, follow: false } };

export default async function Editor({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ agency_id?: string }>;
}) {
  const user = await requireUser();
  const { id } = await params;
  const query = await searchParams;
  const isAdmin = user.role === "super_admin";
  const supabase = await createSupabaseServerClient();
  let property: Property | undefined;
  if (id !== "new") {
    const result = await supabase.from("properties").select("*").eq("id", id).maybeSingle();
    property = supabaseData(result.data, result.error, "Unable to load property") ?? undefined;
  }
  if (id !== "new" && (!property || (!isAdmin && property.agency_id !== user.agency_id))) notFound();

  let agencies: Pick<Agency, "id" | "name" | "status">[] = [];
  if (isAdmin) {
    const result = await supabase.from("agencies").select("id,name,status").order("name");
    agencies = supabaseData(result.data, result.error, "Unable to load agencies");
  }
  const agencyId = property?.agency_id || (isAdmin ? query.agency_id : user.agency_id) || "";
  const returnPath = isAdmin ? "/dashboard#inventory" : "/dashboard/properties";

  return (
    <DashboardRouteShell
      user={user}
      title={property ? "Edit Property" : "Add Property"}
      currentPath="/dashboard/properties"
    >
      <div
        className={`workspace editor property-editor-page ${isAdmin ? "platform-workspace" : "agency-workspace"}`}
        style={{ maxWidth: 1260, width: "100%", margin: "0 auto", gap: 16 }}
      >
        <div
          style={{
            display: "flex",
            flexWrap: "wrap",
            alignItems: "flex-end",
            justifyContent: "space-between",
            gap: "12px 18px",
          }}
        >
          <div style={{ display: "grid", gap: 4 }}>
            <nav
              aria-label="Breadcrumb"
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: 7,
                fontSize: 12.5,
                color: "var(--db-text-secondary)",
              }}
            >
              <Link href="/dashboard" style={{ color: "inherit", textDecoration: "none" }}>
                Dashboard
              </Link>
              <span aria-hidden="true">/</span>
              <Link href={returnPath} style={{ color: "inherit", textDecoration: "none" }}>
                Properties
              </Link>
              <span aria-hidden="true">/</span>
              <span style={{ color: "var(--db-text)", fontWeight: 600 }}>
                {property ? "Edit Property" : "Add Property"}
              </span>
            </nav>

            <h1 style={{ fontSize: "clamp(24px, 2.3vw, 30px)", margin: "2px 0 0", lineHeight: 1.15 }}>
              {property ? "Edit Property" : "Add New Property"}
            </h1>
            <p className="muted" style={{ margin: 0, fontSize: 13.5 }}>
              {isAdmin
                ? "Create or update a property listing across any agency workspace."
                : "Create and manage a property listing for your agency."}
            </p>
          </div>

          <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 10 }}>
            {!property && (
              <Link className="btn small workspace-secondary" href="/dashboard/import?kind=properties">
                <UiIcon name="upload" size={14} />
                <span>Import from Excel</span>
              </Link>
            )}
            <Link className="btn small workspace-secondary" href={returnPath}>
              ← Back to Properties
            </Link>
          </div>
        </div>

        <PropertyEditorForm
          property={property}
          agencies={agencies}
          isAdmin={isAdmin}
          agencyId={agencyId}
          returnPath={returnPath}
        />
      </div>
    </DashboardRouteShell>
  );
}
