-- Keep agency directory reads limited to the caller's own agency.
-- Super admins retain platform-wide access. This migration changes policies,
-- not agency records.
BEGIN;

ALTER TABLE public.agencies ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS agencies_read_workspace ON public.agencies;
CREATE POLICY agencies_read_workspace ON public.agencies
  FOR SELECT TO authenticated
  USING (
    public.realty_is_super_admin()
    OR id = (SELECT public.realty_current_agency_id())
  );

GRANT SELECT ON TABLE public.agencies TO authenticated;

NOTIFY pgrst, 'reload schema';
COMMIT;
