-- Existing projects: apply after 20261207_agency_private_property_catalog.sql.
-- Keep application data agency-scoped while allowing platform-admin deletion.
BEGIN;

DROP POLICY IF EXISTS loan_leads_delete_admin ON public.loan_leads;
CREATE POLICY loan_leads_delete_admin ON public.loan_leads
  FOR DELETE TO authenticated
  USING (public.realty_is_super_admin());

GRANT DELETE ON TABLE public.loan_leads TO authenticated;

NOTIFY pgrst, 'reload schema';
COMMIT;
