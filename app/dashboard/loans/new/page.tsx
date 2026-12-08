import Link from "next/link";
import { LoanLeadActionForm } from "@/components/dashboard/loan-lead-action-form";
import { DashboardRouteShell } from "@/components/dashboard/dashboard-route-shell";
import { requireAgencyFeature } from "@/lib/auth";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { supabaseData } from "@/lib/supabase/results";
import { notFound } from "next/navigation";
import { PincodeAddressFields } from "@/components/dashboard/pincode-address-fields";

export default async function NewLoanPage({ searchParams }: { searchParams: Promise<{ property_id?: string; source_lead_id?: string }> }) {
  const user = await requireAgencyFeature("loans");
  if (!user.agency_id || user.role === "super_admin") notFound();
  const params = await searchParams;
  const db = await createSupabaseServerClient();
  const [typesResult,lendersResult,propertiesResult,leadsResult,fieldSettingsResult] = await Promise.all([
    db.from("loan_types").select("code,name").eq("is_active",true).order("sort_order"),
    db.from("lenders").select("id,name").eq("is_active",true).order("name"),
    db.from("properties").select("id,title").eq("agency_id",user.agency_id).order("title"),
    db.from("leads").select("id,name,phone,email,property_id").eq("agency_id",user.agency_id).order("created_at",{ascending:false}).limit(200),
    db.from("agency_loan_field_settings").select("enabled_fields").eq("agency_id", user.agency_id).maybeSingle(),
  ]);
  const types=supabaseData(typesResult.data,typesResult.error,"Unable to load loan types");
  const lenders=supabaseData(lendersResult.data,lendersResult.error,"Unable to load lenders");
  const properties=supabaseData(propertiesResult.data,propertiesResult.error,"Unable to load properties");
  const enquiries=supabaseData(leadsResult.data,leadsResult.error,"Unable to load enquiries");
  const fieldSettings=supabaseData(fieldSettingsResult.data,fieldSettingsResult.error,"Unable to load loan field settings");
  const enabledFields=new Set<string>(fieldSettings?.enabled_fields||["first_name","middle_name","mother_name","father_name","date_of_birth","pincode","applicant_address"]);
  const enquiry=enquiries.find(x=>x.id===params.source_lead_id);
  if(params.source_lead_id&&!enquiry) notFound();
  const propertyId=params.property_id||enquiry?.property_id||"";
  return <DashboardRouteShell user={user} title="Loans"><main className="workspace editor loan-request-page"><p className="kicker">CUSTOMER FINANCING</p><h1>New loan <em>request.</em></h1><p className="muted">Complete the applicant details and send the request directly to the platform admin for review.</p>
    <LoanLeadActionForm type="send" className="panel dashboard-section form-grid loan-request-form">
      <label>Loan type<select name="loan_type" required>{types.map(x=><option key={x.code} value={x.code}>{x.name}</option>)}</select></label>
      <input type="hidden" name="customer_name" value="Applicant"/>
      {enabledFields.has("first_name")&&<label>First name<input name="first_name" defaultValue={enquiry?.name.split(/\s+/)[0]||""} maxLength={80} required/></label>}
      {enabledFields.has("middle_name")&&<label>Middle name<input name="middle_name" maxLength={80} required/></label>}
      {enabledFields.has("mother_name")&&<label>Mother&apos;s name<input name="mother_name" maxLength={150} required/></label>}
      {enabledFields.has("father_name")&&<label>Father&apos;s name<input name="father_name" maxLength={150} required/></label>}
      {enabledFields.has("date_of_birth")&&<label>Date of birth<input name="date_of_birth" type="date" required/></label>}
      <label>Phone<input name="phone" defaultValue={enquiry?.phone||""} required/></label><label>Email<input name="email" type="email" defaultValue={enquiry?.email||""} required/></label>
      <PincodeAddressFields enabledPincode={enabledFields.has("pincode")} enabledAddress={enabledFields.has("applicant_address")} initialCity=""/>
      <label>Employment type<select name="employment_type"><option value="salaried">Salaried</option><option value="self_employed">Self-employed</option><option value="business_owner">Business owner</option><option value="other">Other</option></select></label>
      <label>Monthly income (₹)<input name="monthly_income" type="number" min="1" step="0.01" required/></label><label>Loan amount requested (₹)<input name="loan_amount" type="number" min="1" step="0.01" required/></label>
      <label>Tenure (months)<input name="tenure_months" type="number" min="1" max="600" required/></label>
      <label>Linked property<select name="property_id" defaultValue={propertyId}><option value="">None</option>{properties.map(x=><option key={x.id} value={x.id}>{x.title}</option>)}</select></label>
      <label>Linked enquiry<select name="source_lead_id" defaultValue={enquiry?.id||""}><option value="">None</option>{enquiries.map(x=><option key={x.id} value={x.id}>{x.name} · {x.phone}</option>)}</select></label>
      <label>Preferred lender<select name="preferred_lender_id"><option value="">No preference</option>{lenders.map(x=><option key={x.id} value={x.id}>{x.name}</option>)}</select></label>
      <label>Notes<textarea name="notes" maxLength={4000}/></label><p className="muted">No identity or other documents are requested. Only the fields enabled for your agency are collected and shared with the platform admin after you submit.</p><label className="checkbox-inline" style={{ gridColumn: "1 / -1" }}><input type="checkbox" name="consent" value="true"/> Customer consent received</label>
      <div className="property-page-actions" style={{ gridColumn: "1 / -1" }}><button className="btn">Send to admin</button><Link className="btn workspace-secondary" href="/dashboard/loans">Cancel</Link></div>
    </LoanLeadActionForm>
    </main></DashboardRouteShell>;
}
