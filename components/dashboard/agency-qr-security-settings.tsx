import { updateAgencyQrEditWindow } from "@/app/actions";
import { requireUser } from "@/lib/auth";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

export async function AgencyQrSecuritySettings({ agencyId }: { agencyId: string }) {
  const user = await requireUser();
  if (user.role !== "agency_admin" || user.agency_id !== agencyId) return null;
  const admin = createSupabaseAdminClient();
  const { data, error } = await admin.from("agency_qr_edit_settings").select("edit_window_days,enabled").eq("agency_id", agencyId).maybeSingle();
  if (error && /agency_qr_edit_settings.*(schema cache|does not exist|could not find the table)/i.test(error.message)) {
    return <section className="panel agency-qr-security-card" aria-labelledby="agency-qr-security-title">
      <div><p className="kicker">CLIENT SELF-SERVICE</p><h3 id="agency-qr-security-title">QR enquiry security</h3><p className="muted">Apply the Supabase migration to enable six-digit customer edit codes and the 1- or 2-day edit window.</p></div>
      <p className="agency-qr-migration-notice" role="status">Run <code>sql/migrations/20261214_agency_qr_client_edits.sql</code> in the Supabase SQL Editor as <code>postgres</code>, then refresh this dashboard.</p>
    </section>;
  }
  if (error) throw new Error(`Unable to load QR security settings: ${error.message}`);
  return <section className="panel agency-qr-security-card" aria-labelledby="agency-qr-security-title">
    <div><p className="kicker">CLIENT SELF-SERVICE</p><h3 id="agency-qr-security-title">QR enquiry security</h3><p className="muted">Customers can update a QR enquiry with a six-digit code you share from its enquiry details. The edit window starts when the enquiry is received.</p></div>
    <form action={updateAgencyQrEditWindow} className="agency-qr-security-form">
      <input type="hidden" name="agency_id" value={agencyId} />
      <label>Edit window<select name="edit_window_days" defaultValue={String(data?.edit_window_days || 1)}><option value="1">1 day after enquiry</option><option value="2">2 days after enquiry</option></select></label>
      <label className="agency-qr-security-toggle"><input type="checkbox" name="enabled" defaultChecked={data?.enabled ?? true} /> Allow customers to update QR enquiries</label>
      <button className="btn small" type="submit">Save Security settings</button>
    </form>
  </section>;
}
