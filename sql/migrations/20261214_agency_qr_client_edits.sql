-- Existing projects: apply after 20261213_restore_upload_metadata_rls.sql.
-- Adds a 1/2-day QR-enquiry edit window and hashed manual six-digit edit codes.
BEGIN;

CREATE TABLE IF NOT EXISTS public.agency_qr_edit_settings (
  agency_id TEXT PRIMARY KEY REFERENCES public.agencies(id) ON DELETE CASCADE,
  edit_window_days SMALLINT NOT NULL DEFAULT 1 CHECK (edit_window_days IN (1, 2)),
  enabled BOOLEAN NOT NULL DEFAULT TRUE,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS public.agency_enquiry_edit_access (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  agency_id TEXT NOT NULL REFERENCES public.agencies(id) ON DELETE CASCADE,
  lead_id TEXT NOT NULL UNIQUE REFERENCES public.leads(id) ON DELETE CASCADE,
  code_hash TEXT NOT NULL CHECK (code_hash ~ '^[a-f0-9]{64}$'),
  expires_at TIMESTAMPTZ NOT NULL,
  created_by UUID NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT agency_enquiry_edit_access_expiry CHECK (expires_at > created_at)
);

CREATE INDEX IF NOT EXISTS agency_enquiry_edit_access_lookup
  ON public.agency_enquiry_edit_access (agency_id, code_hash, expires_at);

ALTER TABLE public.agency_qr_edit_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.agency_enquiry_edit_access ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS agency_qr_edit_settings_read ON public.agency_qr_edit_settings;
CREATE POLICY agency_qr_edit_settings_read ON public.agency_qr_edit_settings
FOR SELECT TO authenticated
USING (public.realty_is_super_admin() OR agency_id = (SELECT public.realty_current_agency_id()));

DROP POLICY IF EXISTS agency_qr_edit_settings_write ON public.agency_qr_edit_settings;
CREATE POLICY agency_qr_edit_settings_write ON public.agency_qr_edit_settings
FOR ALL TO authenticated
USING (public.realty_is_super_admin() OR (agency_id = (SELECT public.realty_current_agency_id()) AND public.realty_current_role() = 'agency_admin'))
WITH CHECK (public.realty_is_super_admin() OR (agency_id = (SELECT public.realty_current_agency_id()) AND public.realty_current_role() = 'agency_admin'));

DROP POLICY IF EXISTS agency_enquiry_edit_access_read ON public.agency_enquiry_edit_access;
CREATE POLICY agency_enquiry_edit_access_read ON public.agency_enquiry_edit_access
FOR SELECT TO authenticated
USING (public.realty_is_super_admin() OR (agency_id = (SELECT public.realty_current_agency_id()) AND public.realty_current_role() = 'agency_admin'));

REVOKE ALL ON public.agency_qr_edit_settings, public.agency_enquiry_edit_access FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON public.agency_qr_edit_settings TO authenticated;
GRANT SELECT ON public.agency_enquiry_edit_access TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.agency_qr_edit_settings, public.agency_enquiry_edit_access TO service_role;

NOTIFY pgrst, 'reload schema';
COMMIT;
