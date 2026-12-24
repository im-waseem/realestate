import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { createLead } from "@/app/actions";
import { Notice } from "@/components/platform";
import { DashboardRouteShell } from "@/components/dashboard/dashboard-route-shell";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { supabaseData } from "@/lib/supabase/results";
import type { Metadata } from "next";

export const metadata: Metadata = { title: "Add enquiry" };

const sources = [
  ["walk_in", "Walk-in"],
  ["phone", "Phone call"],
  ["website", "Website"],
  ["referral", "Referral"],
  ["other", "Other"],
];

export default async function NewLead({ searchParams }: { searchParams: Promise<{ message?: string; agency_id?: string }> }) {
  const user = await requireUser();
  const query = await searchParams;
  const supabase = await createSupabaseServerClient();
  let agencies: { id: string; name: string }[] = [];
  const propertyQuery = supabase.from("properties").select("id,title,agency_id").order("title");
  const propertyResult = user.role === "super_admin" ? await propertyQuery : await propertyQuery.eq("agency_id", user.agency_id || "");
  const properties = supabaseData(propertyResult.data, propertyResult.error, "Unable to load properties");
  if (user.role === "super_admin") {
    const result = await supabase.from("agencies").select("id,name").order("name");
    agencies = supabaseData(result.data, result.error, "Unable to load agencies");
  }
  const selectedAgencyId = agencies.some((agency) => agency.id === query.agency_id) ? query.agency_id! : "";
  if (user.role !== "super_admin" && !user.agency_id) notFound();

  return (
    <DashboardRouteShell user={user} title="Add enquiry" currentPath="/dashboard/leads/new">
      <div className="workspace editor lead-create-page">
        <p className="kicker">CUSTOMER RELATIONSHIPS</p>
        <div className="workspace-title">
          <div>
            <h1>Add customer enquiry</h1>
            <p className="muted">Record a client’s needs whether they visit the office, call, or find you online.</p>
          </div>
          <Link className="btn workspace-secondary" href="/dashboard#leads">Back to enquiries</Link>
        </div>
        <Notice message={query.message} />
        <form action={createLead} className="panel stack">
          {user.role === "super_admin" && (
            <label>Agency<select name="agency_id" required defaultValue={selectedAgencyId}>
              <option value="" disabled>Select agency</option>
              {agencies.map((agency) => <option key={agency.id} value={agency.id}>{agency.name}</option>)}
            </select></label>
          )}
          <div className="form-grid">
            <label>Customer name<input name="name" required maxLength={100} /></label>
            <label>Mobile number<input name="phone" type="tel" required maxLength={25} /></label>
            <label>Email (optional)<input name="email" type="email" maxLength={254} /></label>
            <label>Client area or address (optional)<input name="client_address" maxLength={500} placeholder="Locality or address" /></label>
            <label>Enquiry source<select name="source" defaultValue="walk_in">{sources.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
            <label>Looking to<select name="intent">{["buy", "sell", "rent", "lease"].map((intent) => <option key={intent}>{intent}</option>)}</select></label>
            <label>Property (optional)<select name="property_id" defaultValue=""><option value="">No property selected</option>{properties.map((property) => <option key={property.id} value={property.id}>{property.title}</option>)}</select></label>
          </div>
          <label>Requirements<textarea name="requirements" required maxLength={2000} placeholder="Property type, preferred locality, budget, move-in date, and any other requirements." /></label>
          <button className="btn">Save customer requirement →</button>
        </form>
      </div>
    </DashboardRouteShell>
  );
}
