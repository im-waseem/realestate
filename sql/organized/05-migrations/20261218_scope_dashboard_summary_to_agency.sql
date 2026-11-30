-- Existing projects: apply after 20261217_scope_agency_directory.sql.
-- Make dashboard counts explicitly agency-scoped instead of relying only on RLS.
BEGIN;

CREATE OR REPLACE FUNCTION public.realty_dashboard_summary()
RETURNS TABLE (
  property_total BIGINT, published BIGINT, pending BIGINT,
  sold BIGINT, rented BIGINT, withdrawn BIGINT, rejected BIGINT,
  open_leads BIGINT, team_count BIGINT, agency_total BIGINT, pending_agencies BIGINT
)
LANGUAGE sql STABLE SECURITY INVOKER
SET search_path = ''
AS $$
  SELECT
    (SELECT count(*) FROM public.properties AS p
      WHERE public.realty_is_super_admin() OR p.agency_id = (SELECT public.realty_current_agency_id())),
    (SELECT count(*) FROM public.properties AS p
      WHERE p.status = 'published' AND (public.realty_is_super_admin() OR p.agency_id = (SELECT public.realty_current_agency_id()))),
    (SELECT count(*) FROM public.properties AS p
      WHERE p.status = 'pending' AND (public.realty_is_super_admin() OR p.agency_id = (SELECT public.realty_current_agency_id()))),
    (SELECT count(*) FROM public.properties AS p
      WHERE p.status = 'sold' AND (public.realty_is_super_admin() OR p.agency_id = (SELECT public.realty_current_agency_id()))),
    (SELECT count(*) FROM public.properties AS p
      WHERE p.status = 'rented' AND (public.realty_is_super_admin() OR p.agency_id = (SELECT public.realty_current_agency_id()))),
    (SELECT count(*) FROM public.properties AS p
      WHERE p.status = 'withdrawn' AND (public.realty_is_super_admin() OR p.agency_id = (SELECT public.realty_current_agency_id()))),
    (SELECT count(*) FROM public.properties AS p
      WHERE p.status = 'rejected' AND (public.realty_is_super_admin() OR p.agency_id = (SELECT public.realty_current_agency_id()))),
    (SELECT count(*) FROM public.leads AS l
      WHERE l.status NOT IN ('closed', 'lost') AND (public.realty_is_super_admin() OR l.agency_id = (SELECT public.realty_current_agency_id()))),
    (SELECT count(*) FROM public.profiles AS p
      WHERE p.role <> 'super_admin' AND (public.realty_is_super_admin() OR p.agency_id = (SELECT public.realty_current_agency_id()))),
    (SELECT count(*) FROM public.agencies AS a
      WHERE public.realty_is_super_admin() OR a.id = (SELECT public.realty_current_agency_id())),
    (SELECT count(*) FROM public.agencies AS a
      WHERE a.status = 'pending' AND public.realty_is_super_admin());
$$;

REVOKE ALL ON FUNCTION public.realty_dashboard_summary() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.realty_dashboard_summary() TO authenticated;

NOTIFY pgrst, 'reload schema';
COMMIT;
