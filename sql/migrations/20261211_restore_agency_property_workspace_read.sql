-- Existing projects: apply after 20261210_real_estate_guide_feature.sql.
-- Restore agency-owned property reads for authenticated workspace members.
-- RLS continues to prevent access to properties owned by another agency.
BEGIN;

GRANT SELECT ON TABLE public.properties TO authenticated;

DROP POLICY IF EXISTS properties_read_workspace ON public.properties;
CREATE POLICY properties_read_workspace ON public.properties
FOR SELECT TO authenticated
USING (
  public.realty_is_super_admin()
  OR (
    agency_id = (SELECT public.realty_current_agency_id())
    AND public.realty_current_role() IN ('agency_admin', 'agent')
    AND public.realty_agency_is_active(agency_id)
  )
);

NOTIFY pgrst, 'reload schema';
COMMIT;
