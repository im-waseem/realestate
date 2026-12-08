import { saveCommissionRule, saveLender, saveLoanType } from "@/app/actions";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { supabaseData } from "@/lib/supabase/results";
import type { CommissionRule, Lender, LoanType } from "@/lib/supabase/database.types";

type AgencyOption = { id: string; name: string };

function RuleFields({ rule, loanTypes, lenders, agencies }: { rule?: CommissionRule; loanTypes: LoanType[]; lenders: Lender[]; agencies: AgencyOption[] }) {
  return <>
    {rule && <input type="hidden" name="id" value={rule.id} />}
    <input type="hidden" name="return_to" value="dashboard" />
    <label>Loan type<select name="loan_type_id" required defaultValue={rule?.loan_type_id || loanTypes[0]?.id}>{loanTypes.filter(item => item.is_active || item.id === rule?.loan_type_id).map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
    <label>Lender (optional)<select name="lender_id" defaultValue={rule?.lender_id || ""}><option value="">Any lender</option>{lenders.filter(item => item.is_active || item.id === rule?.lender_id).map(item => <option key={item.id} value={item.id}>{item.name} ({item.lender_type.toUpperCase()})</option>)}</select></label>
    <label>Agency override (optional)<select name="agency_id" defaultValue={rule?.agency_id || ""}><option value="">All agencies</option>{agencies.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
    <label>Basis<select name="basis" defaultValue={rule?.basis || "percent"}><option value="percent">Percent of loan amount</option><option value="flat">Flat amount</option></select></label>
    <label>Percent<input name="percent" type="number" min="0" max="100" step="0.0001" defaultValue={rule?.percent ?? ""} /></label>
    <label>Flat amount<input name="flat_amount" type="number" min="0" step="0.01" defaultValue={rule?.flat_amount ?? ""} /></label>
    <label>Minimum commission<input name="minimum_commission" type="number" min="0" step="0.01" defaultValue={rule?.minimum_commission ?? ""} /></label>
    <label>Maximum commission<input name="maximum_commission" type="number" min="0" step="0.01" defaultValue={rule?.maximum_commission ?? ""} /></label>
    <label>Agency share (%)<input name="agency_share_percent" type="number" min="0" max="100" step="0.0001" defaultValue={rule?.agency_share_percent ?? 0} required /></label>
    <label>Effective from<input name="effective_from" type="date" defaultValue={rule?.effective_from || new Date().toISOString().slice(0, 10)} required /></label>
    <label>Effective to<input name="effective_to" type="date" defaultValue={rule?.effective_to || ""} /></label>
    <label>Status<select name="is_active" defaultValue={rule?.is_active === false ? "false" : "true"}><option value="true">Active</option><option value="false">Disabled</option></select></label>
  </>;
}

export async function AdminLoanSettingsPanel() {
  const db = await createSupabaseServerClient();
  const [typesResult, lendersResult, rulesResult, agenciesResult] = await Promise.all([
    db.from("loan_types").select("*").order("sort_order").order("name"),
    db.from("lenders").select("*").order("name"),
    db.from("commission_rules").select("*").order("created_at", { ascending: false }),
    db.from("agencies").select("id,name").order("name"),
  ]);
  const loanTypes = supabaseData(typesResult.data, typesResult.error, "Unable to load loan types") as LoanType[];
  const lenders = supabaseData(lendersResult.data, lendersResult.error, "Unable to load lenders") as Lender[];
  const rules = supabaseData(rulesResult.data, rulesResult.error, "Unable to load commission rules") as CommissionRule[];
  const agencies = supabaseData(agenciesResult.data, agenciesResult.error, "Unable to load agencies") as AgencyOption[];
  const typeNames = new Map(loanTypes.map(item => [item.id, item.name]));
  const lenderNames = new Map(lenders.map(item => [item.id, item.name]));
  const agencyNames = new Map(agencies.map(item => [item.id, item.name]));

  return <div className="stack">
    <details className="panel dashboard-section admin-loan-settings-group" open>
      <summary><strong>Loan types</strong><span className="muted">Manage the loan products agencies can offer.</span></summary>
      <div className="admin-loan-settings-body">
        <form action={saveLoanType} className="form-grid"><input type="hidden" name="return_to" value="dashboard" /><label>Code<input name="code" placeholder="vehicle_loan" pattern="[a-z][a-z0-9_]{1,49}" required /></label><label>Name<input name="name" maxLength={100} required /></label><label>Sort order<input name="sort_order" type="number" min="0" defaultValue="100" required /></label><input type="hidden" name="is_active" value="true" /><button className="btn">Add type</button></form>
        <div className="stack">{loanTypes.map(item => <article className="panel" key={item.id}><form action={saveLoanType} className="form-grid"><input type="hidden" name="id" value={item.id} /><input type="hidden" name="return_to" value="dashboard" /><label>Code<input name="code" defaultValue={item.code} pattern="[a-z][a-z0-9_]{1,49}" required /></label><label>Name<input name="name" defaultValue={item.name} maxLength={100} required /></label><label>Sort order<input name="sort_order" type="number" min="0" defaultValue={item.sort_order} required /></label><label>Status<select name="is_active" defaultValue={item.is_active ? "true" : "false"}><option value="true">Active</option><option value="false">Disabled</option></select></label><button className="btn small workspace-secondary">Save</button></form></article>)}</div>
      </div>
    </details>
    <details className="panel dashboard-section admin-loan-settings-group">
      <summary><strong>Lenders</strong><span className="muted">Maintain banks, NBFCs, and housing finance companies.</span></summary>
      <div className="admin-loan-settings-body">
        <form action={saveLender} className="form-grid"><input type="hidden" name="return_to" value="dashboard" /><label>Name<input name="name" maxLength={150} required /></label><label>Type<select name="lender_type"><option value="bank">Bank</option><option value="nbfc">NBFC</option><option value="hfc">HFC</option></select></label><input type="hidden" name="is_active" value="true" /><button className="btn">Add lender</button></form>
        <div className="stack">{lenders.map(item => <article className="panel" key={item.id}><form action={saveLender} className="form-grid"><input type="hidden" name="id" value={item.id} /><input type="hidden" name="return_to" value="dashboard" /><label>Name<input name="name" defaultValue={item.name} maxLength={150} required /></label><label>Type<select name="lender_type" defaultValue={item.lender_type}><option value="bank">Bank</option><option value="nbfc">NBFC</option><option value="hfc">HFC</option></select></label><label>Status<select name="is_active" defaultValue={item.is_active ? "true" : "false"}><option value="true">Active</option><option value="false">Disabled</option></select></label><button className="btn small workspace-secondary">Save</button></form></article>)}</div>
      </div>
    </details>
    <details className="panel dashboard-section admin-loan-settings-group">
      <summary><strong>Commission rules</strong><span className="muted">Set commissions and agency shares by loan, lender, and agency.</span></summary>
      <div className="admin-loan-settings-body">
        <form action={saveCommissionRule} className="form-grid"><RuleFields loanTypes={loanTypes} lenders={lenders} agencies={agencies} /><button className="btn">Add rule</button></form>
        <div className="stack">{rules.map(rule => <article className="panel" key={rule.id}><p><strong>{typeNames.get(rule.loan_type_id) || "Loan type"}</strong> · {rule.lender_id ? lenderNames.get(rule.lender_id) : "Any lender"} · {rule.agency_id ? agencyNames.get(rule.agency_id) : "All agencies"} · <span className={`badge ${rule.is_active ? "active" : "suspended"}`}>{rule.is_active ? "Active" : "Disabled"}</span></p><p className="muted">{rule.basis === "percent" ? `${rule.percent}%` : `₹${Number(rule.flat_amount).toLocaleString("en-IN")}`} · agency share {rule.agency_share_percent}% · effective {rule.effective_from}{rule.effective_to ? ` to ${rule.effective_to}` : " onward"}</p><details className="admin-rule-details"><summary>Edit rule</summary><form action={saveCommissionRule} className="form-grid"><RuleFields rule={rule} loanTypes={loanTypes} lenders={lenders} agencies={agencies} /><button className="btn small workspace-secondary">Save rule</button></form></details></article>)}</div>
      </div>
    </details>
  </div>;
}
