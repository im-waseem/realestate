-- Idempotent repair script for Supabase projects where core/property/deal tables
-- exist but loan and enquiry-assignment migrations (20261122, 20261126-20261208)
-- were skipped or rolled back. Run in Supabase SQL Editor as postgres.
BEGIN;

-- 1. Enquiry assignment (from 20261122_enquiry_assignment.sql)
ALTER TABLE public.leads
  ADD COLUMN IF NOT EXISTS assigned_to UUID REFERENCES public.profiles(id) ON DELETE SET NULL;

ALTER TABLE public.leads DROP CONSTRAINT IF EXISTS leads_status_check;
ALTER TABLE public.leads
  ADD CONSTRAINT leads_status_check
  CHECK (status IN ('new', 'contacted', 'visit', 'visit scheduled', 'negotiating', 'closed', 'lost'));

CREATE INDEX IF NOT EXISTS leads_assigned_to_idx
  ON public.leads (assigned_to) WHERE assigned_to IS NOT NULL;

-- 2. Base loan tables & storage bucket (from 20261126_home_loans.sql)
CREATE TABLE IF NOT EXISTS public.loan_leads (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  agency_id TEXT NOT NULL REFERENCES public.agencies(id) ON DELETE CASCADE,
  source_lead_id TEXT REFERENCES public.leads(id) ON DELETE SET NULL,
  property_id TEXT REFERENCES public.properties(id) ON DELETE SET NULL,
  customer_name TEXT NOT NULL CHECK (length(btrim(customer_name)) BETWEEN 1 AND 100),
  phone TEXT NOT NULL CHECK (phone ~ '^[+0-9 ()-]{7,25}$'),
  email TEXT NOT NULL DEFAULT '' CHECK (email = '' OR (length(email) <= 254 AND email ~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$')),
  loan_amount NUMERIC(14, 2) NOT NULL CHECK (loan_amount > 0),
  monthly_income NUMERIC(14, 2) NOT NULL CHECK (monthly_income > 0),
  employment_type TEXT NOT NULL CHECK (employment_type IN ('salaried', 'self_employed', 'business_owner', 'other')),
  city TEXT NOT NULL CHECK (length(btrim(city)) BETWEEN 1 AND 100),
  preferred_bank TEXT NOT NULL DEFAULT '' CHECK (length(preferred_bank) <= 150),
  status TEXT NOT NULL DEFAULT 'draft',
  assigned_to UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  notes TEXT NOT NULL DEFAULT '' CHECK (length(notes) <= 4000),
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT loan_leads_id_agency_unique UNIQUE (id, agency_id)
);

CREATE TABLE IF NOT EXISTS public.loan_documents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  lead_id UUID NOT NULL,
  agency_id TEXT NOT NULL,
  doc_type TEXT NOT NULL CHECK (length(btrim(doc_type)) BETWEEN 1 AND 80),
  file_path TEXT NOT NULL UNIQUE CHECK (length(file_path) BETWEEN 1 AND 500),
  file_name TEXT NOT NULL CHECK (length(file_name) BETWEEN 1 AND 150),
  content_type TEXT NOT NULL CHECK (content_type IN ('application/pdf', 'image/jpeg', 'image/png', 'image/webp')),
  file_size INTEGER NOT NULL CHECK (file_size BETWEEN 1 AND 10485760),
  verified BOOLEAN NOT NULL DEFAULT FALSE,
  verified_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  verified_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT loan_documents_lead_agency_fk
    FOREIGN KEY (lead_id, agency_id)
    REFERENCES public.loan_leads(id, agency_id)
    ON DELETE CASCADE,
  CONSTRAINT loan_documents_verification_state CHECK (
    (verified = FALSE AND verified_by IS NULL AND verified_at IS NULL)
    OR (verified = TRUE AND verified_at IS NOT NULL)
  )
);

ALTER TABLE public.loan_documents DROP CONSTRAINT IF EXISTS loan_documents_doc_type_check;
ALTER TABLE public.loan_documents
  ADD CONSTRAINT loan_documents_doc_type_check
  CHECK (length(btrim(doc_type)) BETWEEN 1 AND 80);

CREATE INDEX IF NOT EXISTS loan_leads_agency_status_created_idx
  ON public.loan_leads (agency_id, status, created_at DESC);
CREATE INDEX IF NOT EXISTS loan_leads_agency_assignee_status_idx
  ON public.loan_leads (agency_id, assigned_to, status);
CREATE INDEX IF NOT EXISTS loan_documents_lead_created_idx
  ON public.loan_documents (lead_id, created_at DESC);

CREATE OR REPLACE FUNCTION public.realty_stamp_loan_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = ''
AS $function$
BEGIN
  NEW.updated_at := pg_catalog.now();
  RETURN NEW;
END
$function$;

DROP TRIGGER IF EXISTS loan_leads_updated_at ON public.loan_leads;
CREATE TRIGGER loan_leads_updated_at
BEFORE UPDATE ON public.loan_leads
FOR EACH ROW EXECUTE FUNCTION public.realty_stamp_loan_updated_at();

DROP TRIGGER IF EXISTS loan_documents_updated_at ON public.loan_documents;
CREATE TRIGGER loan_documents_updated_at
BEFORE UPDATE ON public.loan_documents
FOR EACH ROW EXECUTE FUNCTION public.realty_stamp_loan_updated_at();

ALTER TABLE public.loan_leads ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.loan_documents ENABLE ROW LEVEL SECURITY;

INSERT INTO storage.buckets (id, name, public)
VALUES ('loan-documents', 'loan-documents', FALSE)
ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, public = FALSE;

-- 3. Loan masters & agency loan product switches (20261130 + 20261202)
CREATE TABLE IF NOT EXISTS public.loan_types (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code TEXT NOT NULL UNIQUE CHECK (code ~ '^[a-z][a-z0-9_]{1,49}$'),
  name TEXT NOT NULL CHECK (length(btrim(name)) BETWEEN 2 AND 100),
  sort_order INTEGER NOT NULL DEFAULT 0,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

INSERT INTO public.loan_types (code, name, sort_order)
VALUES
  ('personal_loan', 'Personal Loan', 10),
  ('business_loan', 'Business Loan', 20),
  ('home_loan', 'Home Loan', 30),
  ('lap', 'Loan Against Property (LAP)', 40),
  ('education_loan', 'Education Loan', 50)
ON CONFLICT (code) DO NOTHING;

CREATE TABLE IF NOT EXISTS public.lenders (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL CHECK (length(btrim(name)) BETWEEN 2 AND 150),
  lender_type TEXT NOT NULL CHECK (lender_type IN ('bank', 'nbfc', 'hfc')),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE UNIQUE INDEX IF NOT EXISTS lenders_name_type_unique ON public.lenders (lower(name), lender_type);

ALTER TABLE public.loan_leads
  ADD COLUMN IF NOT EXISTS loan_type TEXT NOT NULL DEFAULT 'home_loan';

CREATE TABLE IF NOT EXISTS public.agency_loan_products (
  agency_id TEXT NOT NULL REFERENCES public.agencies(id) ON DELETE CASCADE,
  loan_type TEXT NOT NULL,
  enabled BOOLEAN NOT NULL DEFAULT FALSE,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (agency_id, loan_type)
);

INSERT INTO public.agency_loan_products (agency_id, loan_type, enabled)
SELECT a.id, lt.code, (lt.code = 'home_loan' AND COALESCE((a.features->>'home_loans')::boolean, FALSE))
FROM public.agencies AS a
CROSS JOIN public.loan_types AS lt
ON CONFLICT (agency_id, loan_type) DO NOTHING;

ALTER TABLE public.agency_loan_products DROP CONSTRAINT IF EXISTS agency_loan_products_loan_type_check;
ALTER TABLE public.loan_leads DROP CONSTRAINT IF EXISTS loan_leads_loan_type_check;

DO $loan_type_fks$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = 'public.agency_loan_products'::regclass AND conname = 'agency_loan_products_loan_type_fkey') THEN
    ALTER TABLE public.agency_loan_products ADD CONSTRAINT agency_loan_products_loan_type_fkey
      FOREIGN KEY (loan_type) REFERENCES public.loan_types(code) ON UPDATE CASCADE ON DELETE RESTRICT;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = 'public.loan_leads'::regclass AND conname = 'loan_leads_loan_type_fkey') THEN
    ALTER TABLE public.loan_leads ADD CONSTRAINT loan_leads_loan_type_fkey
      FOREIGN KEY (loan_type) REFERENCES public.loan_types(code) ON UPDATE CASCADE ON DELETE RESTRICT;
  END IF;
END
$loan_type_fks$;

CREATE TABLE IF NOT EXISTS public.commission_rules (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  loan_type_id UUID NOT NULL REFERENCES public.loan_types(id) ON DELETE RESTRICT,
  lender_id UUID REFERENCES public.lenders(id) ON DELETE RESTRICT,
  agency_id TEXT REFERENCES public.agencies(id) ON DELETE CASCADE,
  basis TEXT NOT NULL CHECK (basis IN ('percent', 'flat')),
  percent NUMERIC(7,4),
  flat_amount NUMERIC(14,2),
  minimum_commission NUMERIC(14,2),
  maximum_commission NUMERIC(14,2),
  agency_share_percent NUMERIC(7,4) NOT NULL DEFAULT 0 CHECK (agency_share_percent BETWEEN 0 AND 100),
  effective_from DATE NOT NULL DEFAULT CURRENT_DATE,
  effective_to DATE,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT commission_rules_basis_values CHECK (
    (basis = 'percent' AND percent IS NOT NULL AND percent BETWEEN 0 AND 100 AND flat_amount IS NULL)
    OR (basis = 'flat' AND flat_amount IS NOT NULL AND flat_amount >= 0 AND percent IS NULL)
  ),
  CONSTRAINT commission_rules_min_max CHECK (
    (minimum_commission IS NULL OR minimum_commission >= 0)
    AND (maximum_commission IS NULL OR maximum_commission >= 0)
    AND (minimum_commission IS NULL OR maximum_commission IS NULL OR minimum_commission <= maximum_commission)
  ),
  CONSTRAINT commission_rules_effective_dates CHECK (effective_to IS NULL OR effective_to >= effective_from)
);
CREATE INDEX IF NOT EXISTS commission_rules_match_idx
  ON public.commission_rules (loan_type_id, lender_id, agency_id, is_active, effective_from DESC);

CREATE OR REPLACE FUNCTION public.realty_seed_agency_loan_products()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $function$
BEGIN
  INSERT INTO public.agency_loan_products (agency_id, loan_type, enabled)
  SELECT NEW.id, lt.code, (lt.code = 'home_loan' AND COALESCE((NEW.features->>'home_loans')::boolean, FALSE))
  FROM public.loan_types AS lt
  ON CONFLICT (agency_id, loan_type) DO NOTHING;
  RETURN NEW;
END
$function$;

DROP TRIGGER IF EXISTS agencies_seed_loan_products ON public.agencies;
CREATE TRIGGER agencies_seed_loan_products AFTER INSERT ON public.agencies
FOR EACH ROW EXECUTE FUNCTION public.realty_seed_agency_loan_products();

CREATE OR REPLACE FUNCTION public.realty_seed_loan_type_for_agencies()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $function$
BEGIN
  INSERT INTO public.agency_loan_products (agency_id, loan_type, enabled)
  SELECT a.id, NEW.code, FALSE FROM public.agencies AS a
  ON CONFLICT (agency_id, loan_type) DO NOTHING;
  RETURN NEW;
END
$function$;

DROP TRIGGER IF EXISTS loan_types_seed_agencies ON public.loan_types;
CREATE TRIGGER loan_types_seed_agencies AFTER INSERT ON public.loan_types
FOR EACH ROW EXECUTE FUNCTION public.realty_seed_loan_type_for_agencies();

CREATE OR REPLACE FUNCTION public.realty_guard_enabled_loan_product()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $function$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.agency_loan_products AS p
    JOIN public.loan_types AS lt ON lt.code = p.loan_type
    WHERE p.agency_id = NEW.agency_id AND p.loan_type = NEW.loan_type
      AND p.enabled AND lt.is_active
  ) THEN
    RAISE EXCEPTION 'This loan type is not enabled for the selected agency.' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END
$function$;

DROP TRIGGER IF EXISTS loan_leads_require_enabled_product ON public.loan_leads;
CREATE TRIGGER loan_leads_require_enabled_product
BEFORE INSERT OR UPDATE OF agency_id, loan_type ON public.loan_leads
FOR EACH ROW EXECUTE FUNCTION public.realty_guard_enabled_loan_product();

DROP TRIGGER IF EXISTS agency_loan_products_updated_at ON public.agency_loan_products;
CREATE TRIGGER agency_loan_products_updated_at BEFORE UPDATE ON public.agency_loan_products
FOR EACH ROW EXECUTE FUNCTION public.realty_stamp_loan_updated_at();

DROP TRIGGER IF EXISTS loan_types_updated_at ON public.loan_types;
CREATE TRIGGER loan_types_updated_at BEFORE UPDATE ON public.loan_types
FOR EACH ROW EXECUTE FUNCTION public.realty_stamp_loan_updated_at();

DROP TRIGGER IF EXISTS lenders_updated_at ON public.lenders;
CREATE TRIGGER lenders_updated_at BEFORE UPDATE ON public.lenders
FOR EACH ROW EXECUTE FUNCTION public.realty_stamp_loan_updated_at();

DROP TRIGGER IF EXISTS commission_rules_updated_at ON public.commission_rules;
CREATE TRIGGER commission_rules_updated_at BEFORE UPDATE ON public.commission_rules
FOR EACH ROW EXECUTE FUNCTION public.realty_stamp_loan_updated_at();

ALTER TABLE public.agency_loan_products ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.loan_types ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.lenders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.commission_rules ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS agency_loan_products_read_workspace ON public.agency_loan_products;
CREATE POLICY agency_loan_products_read_workspace ON public.agency_loan_products FOR SELECT TO authenticated
USING (public.realty_is_super_admin() OR agency_id = (SELECT public.realty_current_agency_id()));

DROP POLICY IF EXISTS agency_loan_products_manage_admin ON public.agency_loan_products;
CREATE POLICY agency_loan_products_manage_admin ON public.agency_loan_products FOR ALL TO authenticated
USING (public.realty_is_super_admin()) WITH CHECK (public.realty_is_super_admin());

DROP POLICY IF EXISTS loan_types_read_active ON public.loan_types;
CREATE POLICY loan_types_read_active ON public.loan_types FOR SELECT TO authenticated
USING (is_active OR public.realty_is_super_admin());

DROP POLICY IF EXISTS loan_types_manage_admin ON public.loan_types;
CREATE POLICY loan_types_manage_admin ON public.loan_types FOR ALL TO authenticated
USING (public.realty_is_super_admin()) WITH CHECK (public.realty_is_super_admin());

DROP POLICY IF EXISTS lenders_read_active ON public.lenders;
CREATE POLICY lenders_read_active ON public.lenders FOR SELECT TO authenticated
USING (is_active OR public.realty_is_super_admin());

DROP POLICY IF EXISTS lenders_manage_admin ON public.lenders;
CREATE POLICY lenders_manage_admin ON public.lenders FOR ALL TO authenticated
USING (public.realty_is_super_admin()) WITH CHECK (public.realty_is_super_admin());

DROP POLICY IF EXISTS commission_rules_manage_admin ON public.commission_rules;
CREATE POLICY commission_rules_manage_admin ON public.commission_rules FOR ALL TO authenticated
USING (public.realty_is_super_admin()) WITH CHECK (public.realty_is_super_admin());

REVOKE ALL ON TABLE public.agency_loan_products, public.loan_types, public.lenders, public.commission_rules FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.agency_loan_products, public.loan_types, public.lenders, public.commission_rules TO authenticated;

-- 4. Agency feature flags shape (preserving tools & real_estate_guide while adding home_loans & loans)
ALTER TABLE public.agencies DROP CONSTRAINT IF EXISTS agencies_features_shape;
DROP TRIGGER IF EXISTS agencies_guard_features ON public.agencies;

UPDATE public.agencies
SET features = jsonb_build_object(
  'home_loans', COALESCE((features->>'home_loans')::boolean, FALSE),
  'loans', COALESCE((features->>'loans')::boolean, FALSE),
  'tools', COALESCE((features->>'tools')::boolean, FALSE),
  'real_estate_guide', COALESCE((features->>'real_estate_guide')::boolean, FALSE)
);

ALTER TABLE public.agencies
  ALTER COLUMN features SET DEFAULT '{"home_loans":false,"loans":false,"tools":false,"real_estate_guide":false}'::jsonb,
  ADD CONSTRAINT agencies_features_shape CHECK (
    jsonb_typeof(features) = 'object'
    AND jsonb_typeof(features->'home_loans') = 'boolean'
    AND jsonb_typeof(features->'loans') = 'boolean'
    AND jsonb_typeof(features->'tools') = 'boolean'
    AND jsonb_typeof(features->'real_estate_guide') = 'boolean'
    AND features - 'home_loans' - 'loans' - 'tools' - 'real_estate_guide' = '{}'::jsonb
  );

CREATE OR REPLACE FUNCTION public.realty_agency_feature_enabled(target_agency_id TEXT, feature_key TEXT)
RETURNS BOOLEAN
LANGUAGE SQL
STABLE
SECURITY DEFINER
SET search_path = ''
AS $function$
  SELECT COALESCE((
    SELECT COALESCE((a.features->>feature_key)::BOOLEAN, FALSE)
      OR (feature_key = 'loans' AND EXISTS (
        SELECT 1 FROM public.agency_loan_products p
        WHERE p.agency_id = a.id AND p.enabled
      ))
    FROM public.agencies a
    WHERE a.id = target_agency_id
      AND feature_key IN ('home_loans', 'loans', 'tools', 'real_estate_guide')
      AND (target_agency_id = (SELECT public.realty_current_agency_id()) OR public.realty_is_super_admin())
  ), FALSE)
$function$;

CREATE OR REPLACE FUNCTION public.realty_guard_agency_features()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $function$
BEGIN
  IF NEW.features IS DISTINCT FROM OLD.features AND NOT public.realty_is_super_admin() THEN
    RAISE EXCEPTION 'Only the main admin can change agency features';
  END IF;
  RETURN NEW;
END
$function$;

CREATE TRIGGER agencies_guard_features BEFORE UPDATE OF features ON public.agencies
FOR EACH ROW EXECUTE FUNCTION public.realty_guard_agency_features();

-- 5. Current loan workflow, privacy-first intake, views, and grants (20261203-20261208)
ALTER TABLE public.loan_leads
  ADD COLUMN IF NOT EXISTS created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS tenure_months INTEGER NOT NULL DEFAULT 0 CHECK (tenure_months BETWEEN 0 AND 600),
  ADD COLUMN IF NOT EXISTS consent BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS consent_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS preferred_lender_id UUID REFERENCES public.lenders(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS assigned_lender_id UUID REFERENCES public.lenders(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS forwarded_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS admin_remarks TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS sanctioned_amount NUMERIC(14,2),
  ADD COLUMN IF NOT EXISTS sanctioned_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS disbursed_amount NUMERIC(14,2),
  ADD COLUMN IF NOT EXISTS disbursed_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS first_name TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS middle_name TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS mother_name TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS father_name TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS date_of_birth DATE,
  ADD COLUMN IF NOT EXISTS pincode TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS applicant_address TEXT NOT NULL DEFAULT '';

ALTER TABLE public.loan_leads DROP CONSTRAINT IF EXISTS loan_leads_status_check;
ALTER TABLE public.loan_leads DROP CONSTRAINT IF EXISTS loan_leads_sanctioned_amount_check;
ALTER TABLE public.loan_leads DROP CONSTRAINT IF EXISTS loan_leads_disbursed_amount_check;

UPDATE public.loan_leads SET
  status = CASE status
    WHEN 'new' THEN 'submitted_to_admin'
    WHEN 'docs-collected' THEN 'submitted_to_admin'
    WHEN 'submitted' THEN 'submitted_to_admin'
    ELSE status
  END,
  forwarded_at = CASE
    WHEN status IN ('new', 'docs-collected', 'submitted') THEN COALESCE(updated_at, created_at)
    ELSE forwarded_at
  END;

ALTER TABLE public.loan_leads
  ALTER COLUMN status SET DEFAULT 'draft',
  ADD CONSTRAINT loan_leads_status_check CHECK (status IN (
    'draft', 'info_requested', 'submitted_to_admin', 'under_review',
    'sanctioned', 'disbursed', 'rejected', 'cancelled'
  )),
  ADD CONSTRAINT loan_leads_sanctioned_amount_check CHECK (sanctioned_amount IS NULL OR sanctioned_amount >= 0),
  ADD CONSTRAINT loan_leads_disbursed_amount_check CHECK (disbursed_amount IS NULL OR disbursed_amount >= 0);

CREATE TABLE IF NOT EXISTS public.loan_lead_history (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  loan_lead_id UUID NOT NULL REFERENCES public.loan_leads(id) ON DELETE CASCADE,
  agency_id TEXT NOT NULL REFERENCES public.agencies(id) ON DELETE CASCADE,
  actor_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  actor_name TEXT NOT NULL,
  event_type TEXT NOT NULL CHECK (event_type IN ('created', 'updated', 'submitted', 'status_changed', 'document_uploaded')),
  from_status TEXT,
  to_status TEXT,
  remark TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS loan_lead_history_timeline_idx ON public.loan_lead_history (loan_lead_id, created_at DESC);

CREATE TABLE IF NOT EXISTS public.agency_loan_field_settings (
  agency_id TEXT PRIMARY KEY REFERENCES public.agencies(id) ON DELETE CASCADE,
  enabled_fields TEXT[] NOT NULL DEFAULT ARRAY['first_name','middle_name','mother_name','father_name','date_of_birth','pincode','applicant_address']::TEXT[],
  updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT agency_loan_field_settings_valid_fields CHECK (enabled_fields <@ ARRAY['first_name','middle_name','mother_name','father_name','date_of_birth','pincode','applicant_address']::TEXT[])
);

INSERT INTO public.agency_loan_field_settings (agency_id)
SELECT id FROM public.agencies ON CONFLICT (agency_id) DO NOTHING;

ALTER TABLE public.agency_loan_field_settings ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS agency_loan_field_settings_read ON public.agency_loan_field_settings;
CREATE POLICY agency_loan_field_settings_read ON public.agency_loan_field_settings
  FOR SELECT TO authenticated USING (public.realty_is_super_admin() OR agency_id = (SELECT public.realty_current_agency_id()));
DROP POLICY IF EXISTS agency_loan_field_settings_admin ON public.agency_loan_field_settings;
CREATE POLICY agency_loan_field_settings_admin ON public.agency_loan_field_settings
  FOR ALL TO authenticated USING (public.realty_is_super_admin()) WITH CHECK (public.realty_is_super_admin());
REVOKE ALL ON public.agency_loan_field_settings FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.agency_loan_field_settings TO authenticated;
GRANT INSERT (agency_id, enabled_fields), UPDATE (agency_id, enabled_fields, updated_at) ON public.agency_loan_field_settings TO authenticated;

CREATE OR REPLACE FUNCTION public.realty_guard_loan_lead_workflow()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $function$
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF public.realty_current_role() = 'super_admin' THEN RETURN NEW; END IF;
    IF NEW.agency_id IS DISTINCT FROM (SELECT public.realty_current_agency_id())
      OR NEW.created_by IS DISTINCT FROM (SELECT auth.uid())
      OR NEW.status <> 'draft'
      OR NEW.admin_remarks <> ''
      OR NEW.assigned_lender_id IS NOT NULL
      OR NEW.sanctioned_amount IS NOT NULL OR NEW.sanctioned_at IS NOT NULL
      OR NEW.disbursed_amount IS NOT NULL OR NEW.disbursed_at IS NOT NULL
      OR NEW.forwarded_at IS NOT NULL THEN
      RAISE EXCEPTION 'Agency loan leads must be created from the signed-in agency session';
    END IF;
    RETURN NEW;
  END IF;

  IF public.realty_current_role() = 'super_admin' THEN RETURN NEW; END IF;
  IF NEW.agency_id IS DISTINCT FROM OLD.agency_id
    OR NEW.created_by IS DISTINCT FROM OLD.created_by
    OR NEW.admin_remarks IS DISTINCT FROM OLD.admin_remarks
    OR NEW.assigned_lender_id IS DISTINCT FROM OLD.assigned_lender_id
    OR NEW.sanctioned_amount IS DISTINCT FROM OLD.sanctioned_amount
    OR NEW.sanctioned_at IS DISTINCT FROM OLD.sanctioned_at
    OR NEW.disbursed_amount IS DISTINCT FROM OLD.disbursed_amount
    OR NEW.disbursed_at IS DISTINCT FROM OLD.disbursed_at
    OR NEW.forwarded_at IS DISTINCT FROM OLD.forwarded_at THEN
    RAISE EXCEPTION 'Only the platform admin can change admin loan fields';
  END IF;
  IF OLD.status NOT IN ('draft', 'info_requested') THEN
    RAISE EXCEPTION 'This loan request is locked after submission';
  END IF;
  IF NEW.status NOT IN (OLD.status, 'submitted_to_admin') THEN
    RAISE EXCEPTION 'Agency users cannot set this loan status';
  END IF;
  IF NEW.status = 'submitted_to_admin' AND OLD.status <> 'submitted_to_admin' THEN
    IF NOT NEW.consent OR NEW.customer_name = '' OR NEW.phone = '' OR NEW.city = ''
      OR NEW.loan_amount <= 0 OR NEW.monthly_income <= 0 OR NEW.tenure_months <= 0 THEN
      RAISE EXCEPTION 'Consent and all required loan details are required before submission';
    END IF;
    NEW.forwarded_at := pg_catalog.now();
    NEW.consent_at := pg_catalog.now();
  END IF;
  RETURN NEW;
END
$function$;

DROP TRIGGER IF EXISTS loan_leads_guard_workflow ON public.loan_leads;
CREATE TRIGGER loan_leads_guard_workflow BEFORE INSERT OR UPDATE ON public.loan_leads
FOR EACH ROW EXECUTE FUNCTION public.realty_guard_loan_lead_workflow();

CREATE OR REPLACE FUNCTION public.realty_guard_loan_intake_fields()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $function$
DECLARE allowed TEXT[];
BEGIN
  SELECT s.enabled_fields INTO allowed FROM public.agency_loan_field_settings s WHERE s.agency_id = NEW.agency_id;
  allowed := COALESCE(allowed, ARRAY['first_name','middle_name','mother_name','father_name','date_of_birth','pincode','applicant_address']::TEXT[]);
  IF NOT ('first_name' = ANY(allowed)) AND NEW.first_name <> '' AND (TG_OP = 'INSERT' OR NEW.first_name IS DISTINCT FROM OLD.first_name) THEN RAISE EXCEPTION 'First name is disabled for this agency.'; END IF;
  IF NOT ('middle_name' = ANY(allowed)) AND NEW.middle_name <> '' AND (TG_OP = 'INSERT' OR NEW.middle_name IS DISTINCT FROM OLD.middle_name) THEN RAISE EXCEPTION 'Middle name is disabled for this agency.'; END IF;
  IF NOT ('mother_name' = ANY(allowed)) AND NEW.mother_name <> '' AND (TG_OP = 'INSERT' OR NEW.mother_name IS DISTINCT FROM OLD.mother_name) THEN RAISE EXCEPTION 'Mother name is disabled for this agency.'; END IF;
  IF NOT ('father_name' = ANY(allowed)) AND NEW.father_name <> '' AND (TG_OP = 'INSERT' OR NEW.father_name IS DISTINCT FROM OLD.father_name) THEN RAISE EXCEPTION 'Father name is disabled for this agency.'; END IF;
  IF NOT ('date_of_birth' = ANY(allowed)) AND NEW.date_of_birth IS NOT NULL AND (TG_OP = 'INSERT' OR NEW.date_of_birth IS DISTINCT FROM OLD.date_of_birth) THEN RAISE EXCEPTION 'Date of birth is disabled for this agency.'; END IF;
  IF NOT ('pincode' = ANY(allowed)) AND NEW.pincode <> '' AND (TG_OP = 'INSERT' OR NEW.pincode IS DISTINCT FROM OLD.pincode) THEN RAISE EXCEPTION 'PIN code is disabled for this agency.'; END IF;
  IF NOT ('applicant_address' = ANY(allowed)) AND NEW.applicant_address <> '' AND (TG_OP = 'INSERT' OR NEW.applicant_address IS DISTINCT FROM OLD.applicant_address) THEN RAISE EXCEPTION 'Applicant address is disabled for this agency.'; END IF;
  NEW.customer_name := COALESCE(NULLIF(concat_ws(' ',
    CASE WHEN 'first_name' = ANY(allowed) THEN NEW.first_name END,
    CASE WHEN 'middle_name' = ANY(allowed) THEN NEW.middle_name END), ''), 'Applicant');
  RETURN NEW;
END
$function$;

DROP TRIGGER IF EXISTS loan_leads_guard_intake_fields ON public.loan_leads;
CREATE TRIGGER loan_leads_guard_intake_fields BEFORE INSERT OR UPDATE ON public.loan_leads
  FOR EACH ROW EXECUTE FUNCTION public.realty_guard_loan_intake_fields();

DROP POLICY IF EXISTS loan_leads_read_workspace ON public.loan_leads;
CREATE POLICY loan_leads_read_workspace ON public.loan_leads FOR SELECT TO authenticated
USING (public.realty_is_super_admin() OR (
  agency_id = (SELECT public.realty_current_agency_id())
  AND public.realty_current_role() IN ('agency_admin', 'agent')
  AND public.realty_agency_is_active(agency_id)
  AND public.realty_agency_feature_enabled(agency_id, 'loans')
));

DROP POLICY IF EXISTS loan_leads_insert_workspace ON public.loan_leads;
CREATE POLICY loan_leads_insert_workspace ON public.loan_leads FOR INSERT TO authenticated
WITH CHECK (public.realty_is_super_admin() OR (
  agency_id = (SELECT public.realty_current_agency_id())
  AND created_by = (SELECT auth.uid())
  AND public.realty_current_role() IN ('agency_admin', 'agent')
  AND public.realty_agency_is_active(agency_id)
  AND public.realty_agency_feature_enabled(agency_id, 'loans')
));

DROP POLICY IF EXISTS loan_leads_update_workspace ON public.loan_leads;
CREATE POLICY loan_leads_update_workspace ON public.loan_leads FOR UPDATE TO authenticated
USING (public.realty_is_super_admin() OR (
  agency_id = (SELECT public.realty_current_agency_id())
  AND public.realty_current_role() IN ('agency_admin', 'agent')
  AND public.realty_agency_is_active(agency_id)
  AND public.realty_agency_feature_enabled(agency_id, 'loans')
  AND status IN ('draft', 'info_requested')
))
WITH CHECK (public.realty_is_super_admin() OR (
  agency_id = (SELECT public.realty_current_agency_id())
  AND public.realty_current_role() IN ('agency_admin', 'agent')
  AND public.realty_agency_is_active(agency_id)
  AND public.realty_agency_feature_enabled(agency_id, 'loans')
));

DROP POLICY IF EXISTS loan_leads_delete_admin ON public.loan_leads;
CREATE POLICY loan_leads_delete_admin ON public.loan_leads
  FOR DELETE TO authenticated USING (public.realty_is_super_admin());

ALTER TABLE public.loan_lead_history ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS loan_lead_history_read_workspace ON public.loan_lead_history;
CREATE POLICY loan_lead_history_read_workspace ON public.loan_lead_history FOR SELECT TO authenticated
USING (public.realty_is_super_admin() OR (
  agency_id = (SELECT public.realty_current_agency_id())
  AND public.realty_agency_is_active(agency_id)
  AND public.realty_agency_feature_enabled(agency_id, 'loans')
));

DROP POLICY IF EXISTS loan_documents_read_workspace ON public.loan_documents;
CREATE POLICY loan_documents_read_workspace ON public.loan_documents FOR SELECT TO authenticated
USING (public.realty_is_super_admin() OR (
  agency_id = (SELECT public.realty_current_agency_id())
  AND public.realty_current_role() IN ('agency_admin', 'agent')
  AND public.realty_agency_is_active(agency_id)
  AND (public.realty_agency_feature_enabled(agency_id, 'loans') OR public.realty_agency_feature_enabled(agency_id, 'home_loans'))
));

DROP POLICY IF EXISTS loan_documents_insert_workspace ON public.loan_documents;
CREATE POLICY loan_documents_insert_workspace ON public.loan_documents
  FOR INSERT TO authenticated WITH CHECK (FALSE);

REVOKE ALL ON TABLE public.loan_leads, public.loan_documents, public.loan_lead_history FROM PUBLIC, anon, authenticated;
GRANT SELECT, DELETE ON TABLE public.loan_leads TO authenticated;
GRANT SELECT ON TABLE public.loan_lead_history TO authenticated;
GRANT INSERT (
  agency_id, created_by, loan_type, customer_name, phone, email, city, employment_type,
  monthly_income, loan_amount, tenure_months, property_id, source_lead_id,
  preferred_lender_id, preferred_bank, notes, consent, status,
  first_name, middle_name, mother_name, father_name, date_of_birth, pincode, applicant_address
) ON TABLE public.loan_leads TO authenticated;
GRANT UPDATE (
  loan_type, customer_name, phone, email, city, employment_type, monthly_income,
  loan_amount, tenure_months, property_id, source_lead_id, preferred_lender_id,
  preferred_bank, notes, consent, consent_at, status, admin_remarks,
  assigned_lender_id, sanctioned_amount, sanctioned_at, disbursed_amount,
  disbursed_at, forwarded_at, updated_at,
  first_name, middle_name, mother_name, father_name, date_of_birth, pincode, applicant_address
) ON TABLE public.loan_leads TO authenticated;
GRANT SELECT ON TABLE public.loan_types, public.lenders TO authenticated;

DROP VIEW IF EXISTS public.loan_leads_admin_v;
CREATE VIEW public.loan_leads_admin_v WITH (security_invoker = true) AS
SELECT l.id, l.agency_id, a.name AS agency_name, l.loan_type, lt.name AS loan_type_name,
       l.preferred_lender_id, pl.name AS preferred_lender_name,
       l.assigned_lender_id, al.name AS lender_name,
       COALESCE(NULLIF(concat_ws(' ',
         CASE WHEN 'first_name' = ANY(COALESCE(s.enabled_fields, ARRAY['first_name','middle_name','mother_name','father_name','date_of_birth','pincode','applicant_address']::TEXT[])) THEN l.first_name END,
         CASE WHEN 'middle_name' = ANY(COALESCE(s.enabled_fields, ARRAY['first_name','middle_name','mother_name','father_name','date_of_birth','pincode','applicant_address']::TEXT[])) THEN l.middle_name END), ''), 'Applicant') AS customer_name,
       CASE WHEN 'first_name' = ANY(COALESCE(s.enabled_fields, ARRAY['first_name','middle_name','mother_name','father_name','date_of_birth','pincode','applicant_address']::TEXT[])) THEN l.first_name ELSE '' END AS first_name,
       CASE WHEN 'middle_name' = ANY(COALESCE(s.enabled_fields, ARRAY['first_name','middle_name','mother_name','father_name','date_of_birth','pincode','applicant_address']::TEXT[])) THEN l.middle_name ELSE '' END AS middle_name,
       CASE WHEN 'mother_name' = ANY(COALESCE(s.enabled_fields, ARRAY['first_name','middle_name','mother_name','father_name','date_of_birth','pincode','applicant_address']::TEXT[])) THEN l.mother_name ELSE '' END AS mother_name,
       CASE WHEN 'father_name' = ANY(COALESCE(s.enabled_fields, ARRAY['first_name','middle_name','mother_name','father_name','date_of_birth','pincode','applicant_address']::TEXT[])) THEN l.father_name ELSE '' END AS father_name,
       CASE WHEN 'date_of_birth' = ANY(COALESCE(s.enabled_fields, ARRAY['first_name','middle_name','mother_name','father_name','date_of_birth','pincode','applicant_address']::TEXT[])) THEN l.date_of_birth END AS date_of_birth,
       l.phone, l.email,
       CASE WHEN 'pincode' = ANY(COALESCE(s.enabled_fields, ARRAY['first_name','middle_name','mother_name','father_name','date_of_birth','pincode','applicant_address']::TEXT[])) THEN l.pincode ELSE '' END AS pincode,
       CASE WHEN 'applicant_address' = ANY(COALESCE(s.enabled_fields, ARRAY['first_name','middle_name','mother_name','father_name','date_of_birth','pincode','applicant_address']::TEXT[])) THEN l.applicant_address ELSE '' END AS applicant_address,
       l.city, l.employment_type, l.monthly_income, l.loan_amount, l.tenure_months,
       l.property_id, l.source_lead_id, l.preferred_bank, l.notes, l.consent,
       l.consent_at, l.status, l.forwarded_at, l.admin_remarks, l.sanctioned_amount,
       l.sanctioned_at, l.disbursed_amount, l.disbursed_at, l.created_by, l.created_at, l.updated_at
FROM public.loan_leads l
JOIN public.agencies a ON a.id = l.agency_id
LEFT JOIN public.loan_types lt ON lt.code = l.loan_type
LEFT JOIN public.lenders pl ON pl.id = l.preferred_lender_id
LEFT JOIN public.lenders al ON al.id = l.assigned_lender_id
LEFT JOIN public.agency_loan_field_settings s ON s.agency_id = l.agency_id
WHERE public.realty_is_super_admin();

CREATE OR REPLACE VIEW public.loan_summary_by_agency_v WITH (security_invoker = true) AS
SELECT a.id AS agency_id, a.name AS agency_name,
       count(l.id)::BIGINT AS total_leads,
       count(l.id) FILTER (WHERE l.status IN ('draft', 'submitted_to_admin'))::BIGINT AS submitted_to_admin,
       count(l.id) FILTER (WHERE l.status = 'under_review')::BIGINT AS under_review,
       count(l.id) FILTER (WHERE l.status = 'info_requested')::BIGINT AS info_requested,
       count(l.id) FILTER (WHERE l.status = 'sanctioned')::BIGINT AS sanctioned,
       count(l.id) FILTER (WHERE l.status = 'disbursed')::BIGINT AS disbursed,
       count(l.id) FILTER (WHERE l.status = 'rejected')::BIGINT AS rejected
FROM public.agencies a LEFT JOIN public.loan_leads l ON l.agency_id = a.id
WHERE public.realty_is_super_admin()
GROUP BY a.id, a.name;

REVOKE ALL ON public.loan_leads_admin_v, public.loan_summary_by_agency_v FROM PUBLIC, anon;
GRANT SELECT ON public.loan_leads_admin_v, public.loan_summary_by_agency_v TO authenticated;

NOTIFY pgrst, 'reload schema';
COMMIT;
