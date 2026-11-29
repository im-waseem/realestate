-- Existing projects: apply after 20261212_sumaira_property_workspace.sql.
-- Restore agency-scoped metadata inserts used after property-photo uploads.
BEGIN;

CREATE OR REPLACE FUNCTION public.realty_agency_is_active(target_agency_id TEXT)
RETURNS BOOLEAN
LANGUAGE SQL
STABLE
SECURITY DEFINER
SET search_path = ''
AS $function$
  SELECT EXISTS (
    SELECT 1 FROM public.agencies AS a
    WHERE a.id = target_agency_id AND a.status = 'approved'
  )
$function$;

GRANT SELECT, INSERT ON TABLE public.uploads TO authenticated;

DROP POLICY IF EXISTS uploads_read_workspace ON public.uploads;
CREATE POLICY uploads_read_workspace ON public.uploads
FOR SELECT TO authenticated
USING (
  public.realty_is_super_admin()
  OR (
    agency_id = (SELECT public.realty_current_agency_id())
    AND public.realty_current_role() IN ('agency_admin', 'agent')
    AND public.realty_agency_is_active(agency_id)
  )
);

DROP POLICY IF EXISTS uploads_insert_workspace ON public.uploads;
CREATE POLICY uploads_insert_workspace ON public.uploads
FOR INSERT TO authenticated
WITH CHECK (
  public.realty_is_super_admin()
  OR (
    agency_id = (SELECT public.realty_current_agency_id())
    AND public.realty_current_role() IN ('agency_admin', 'agent')
    AND public.realty_agency_is_active(agency_id)
  )
);

NOTIFY pgrst, 'reload schema';
COMMIT;
