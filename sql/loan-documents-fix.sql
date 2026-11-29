-- Fix loan_documents permissions so agencies can submit documents and admin can review them

-- Grant insert permission back to authenticated users
GRANT INSERT (lead_id, agency_id, doc_type, file_path, file_name, content_type, file_size)
  ON public.loan_documents TO authenticated;
GRANT SELECT ON public.loan_documents TO authenticated;
GRANT UPDATE (verified, verified_by, verified_at) ON public.loan_documents TO authenticated;

-- Enable RLS
ALTER TABLE public.loan_documents ENABLE ROW LEVEL SECURITY;

-- Agencies can insert their own documents
DROP POLICY IF EXISTS loan_documents_insert_workspace ON public.loan_documents;
CREATE POLICY loan_documents_insert_workspace ON public.loan_documents
  FOR INSERT TO authenticated
  WITH CHECK (
    public.realty_is_super_admin()
    OR (
      agency_id = (SELECT public.realty_current_agency_id())
      AND public.realty_current_role() IN ('agency_admin', 'agent')
      AND public.realty_agency_is_active(agency_id)
      AND EXISTS (
        SELECT 1 FROM public.loan_leads AS l
        WHERE l.id = lead_id AND l.agency_id = loan_documents.agency_id
        AND l.status IN ('draft', 'info_requested', 'submitted_to_admin')
      )
    )
  );

-- Agencies can read their own documents
DROP POLICY IF EXISTS loan_documents_read_workspace ON public.loan_documents;
CREATE POLICY loan_documents_read_workspace ON public.loan_documents
  FOR SELECT TO authenticated
  USING (
    public.realty_is_super_admin()
    OR (
      agency_id = (SELECT public.realty_current_agency_id())
      AND public.realty_current_role() IN ('agency_admin', 'agent')
      AND public.realty_agency_is_active(agency_id)
    )
  );

-- Admin can verify documents
DROP POLICY IF EXISTS loan_documents_verify_admin ON public.loan_documents;
CREATE POLICY loan_documents_verify_admin ON public.loan_documents
  FOR UPDATE TO authenticated
  USING (public.realty_is_super_admin())
  WITH CHECK (
    public.realty_is_super_admin()
    AND (
      (verified = FALSE AND verified_by IS NULL AND verified_at IS NULL)
      OR (verified = TRUE AND verified_by = (SELECT auth.uid()) AND verified_at IS NOT NULL)
    )
  );