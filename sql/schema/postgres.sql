-- Supabase/PostgreSQL schema for Auth-backed role-based APIs.
-- Run the complete file in the Supabase SQL editor as postgres.
-- Public API returns only active agencies' basic contact details for QR pages.
BEGIN;

CREATE TABLE IF NOT EXISTS public.agencies (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  name TEXT NOT NULL CHECK (length(btrim(name)) BETWEEN 2 AND 150),
  public_catalog_slug TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected', 'suspended')),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  features JSONB NOT NULL DEFAULT '{"home_loans":false,"tools":false}'::jsonb,
  approved_at TIMESTAMPTZ,
  rejection_reason TEXT NOT NULL DEFAULT '',
  rera_agent_number TEXT NOT NULL DEFAULT '',
  rera_state TEXT NOT NULL DEFAULT '',
  rera_certificate_path TEXT NOT NULL DEFAULT '',
  rera_verified BOOLEAN NOT NULL DEFAULT FALSE,
  rera_verified_at TIMESTAMPTZ,
  logo_url TEXT NOT NULL DEFAULT '' CHECK (length(logo_url) <= 1000),
  contact_name TEXT NOT NULL DEFAULT '' CHECK (length(contact_name) <= 100),
  contact_email TEXT NOT NULL DEFAULT '' CHECK (contact_email = '' OR (length(contact_email) <= 254 AND contact_email ~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$')),
  phone TEXT NOT NULL DEFAULT '',
  whatsapp TEXT NOT NULL DEFAULT '' CHECK (whatsapp = '' OR whatsapp ~ '^[+0-9 ()-]{7,25}$'),
  website TEXT NOT NULL DEFAULT '' CHECK (length(website) <= 300),
  registration_number TEXT NOT NULL DEFAULT '' CHECK (length(registration_number) <= 100),
  address TEXT NOT NULL DEFAULT '',
  city TEXT NOT NULL DEFAULT '' CHECK (length(city) <= 100),
  state TEXT NOT NULL DEFAULT '' CHECK (length(state) <= 100),
  postal_code TEXT NOT NULL DEFAULT '' CHECK (length(postal_code) <= 20),
  service_areas TEXT NOT NULL DEFAULT '' CHECK (length(service_areas) <= 1000),
  working_hours TEXT NOT NULL DEFAULT '' CHECK (length(working_hours) <= 300),
  description TEXT NOT NULL DEFAULT '' CHECK (length(description) <= 2000),
  lat DOUBLE PRECISION,
  lng DOUBLE PRECISION,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT agencies_location_pair CHECK ((lat IS NULL) = (lng IS NULL)),
  CONSTRAINT agencies_latitude_range CHECK (lat IS NULL OR lat BETWEEN -90 AND 90),
  CONSTRAINT agencies_longitude_range CHECK (lng IS NULL OR lng BETWEEN -180 AND 180)
);

ALTER TABLE public.agencies ADD COLUMN IF NOT EXISTS public_catalog_slug TEXT NOT NULL DEFAULT '';
WITH bases AS (
  SELECT id, COALESCE(NULLIF(trim(BOTH '-' FROM regexp_replace(regexp_replace(lower(name), '\s+agency\s*$', '', 'i'), '[^a-z0-9]+', '-', 'g')), ''), 'agency') AS base_slug
  FROM public.agencies
), ranked AS (
  SELECT id, base_slug, count(*) OVER (PARTITION BY base_slug) AS slug_count FROM bases
)
UPDATE public.agencies AS agency
SET public_catalog_slug = CASE WHEN ranked.slug_count > 1
  THEN ranked.base_slug || '-' || left(regexp_replace(agency.id, '[^a-zA-Z0-9]', '', 'g'), 8)
  ELSE ranked.base_slug END
FROM ranked WHERE ranked.id = agency.id AND btrim(agency.public_catalog_slug) = '';
CREATE UNIQUE INDEX IF NOT EXISTS agencies_public_catalog_slug_key ON public.agencies (public_catalog_slug);
CREATE OR REPLACE FUNCTION public.realty_set_public_catalog_slug()
RETURNS TRIGGER LANGUAGE plpgsql SET search_path = '' AS $function$
DECLARE base_slug TEXT; candidate TEXT; id_suffix TEXT;
BEGIN
  IF btrim(COALESCE(NEW.public_catalog_slug, '')) <> '' THEN RETURN NEW; END IF;
  base_slug := COALESCE(NULLIF(trim(BOTH '-' FROM regexp_replace(regexp_replace(lower(COALESCE(NEW.name, '')), '\s+agency\s*$', '', 'i'), '[^a-z0-9]+', '-', 'g')), ''), 'agency');
  candidate := base_slug;
  id_suffix := left(regexp_replace(COALESCE(NEW.id, ''), '[^a-zA-Z0-9]', '', 'g'), 8);
  IF EXISTS (SELECT 1 FROM public.agencies AS existing WHERE existing.public_catalog_slug = candidate AND existing.id <> NEW.id) THEN
    candidate := base_slug || '-' || COALESCE(NULLIF(id_suffix, ''), 'new-agency');
  END IF;
  NEW.public_catalog_slug := candidate;
  RETURN NEW;
END
$function$;
DROP TRIGGER IF EXISTS agencies_public_catalog_slug_insert ON public.agencies;
CREATE TRIGGER agencies_public_catalog_slug_insert BEFORE INSERT ON public.agencies FOR EACH ROW EXECUTE FUNCTION public.realty_set_public_catalog_slug();

CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  role TEXT NOT NULL CHECK (role IN ('super_admin', 'agency_admin', 'agent')),
  agency_id TEXT REFERENCES public.agencies(id) ON DELETE RESTRICT,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT profiles_role_membership CHECK (
    (role = 'super_admin' AND agency_id IS NULL)
    OR (role = 'agency_admin' AND agency_id IS NOT NULL)
    OR (role = 'agent' AND agency_id IS NOT NULL)
  )
);

ALTER TABLE public.agencies ADD COLUMN IF NOT EXISTS logo_url TEXT NOT NULL DEFAULT '';
ALTER TABLE public.agencies ADD COLUMN IF NOT EXISTS features JSONB NOT NULL DEFAULT '{"home_loans":false,"tools":false}'::jsonb;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS is_active BOOLEAN NOT NULL DEFAULT TRUE;
ALTER TABLE public.agencies
  ADD COLUMN IF NOT EXISTS is_active BOOLEAN NOT NULL DEFAULT TRUE,
  ADD COLUMN IF NOT EXISTS approved_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS approved_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS rejection_reason TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS rera_agent_number TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS rera_state TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS rera_certificate_path TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS rera_verified BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS rera_verified_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS rera_verified_at TIMESTAMPTZ;
ALTER TABLE public.agencies DROP CONSTRAINT IF EXISTS agencies_status_check;
UPDATE public.agencies SET status = 'approved' WHERE status = 'active';
ALTER TABLE public.agencies
  ADD CONSTRAINT agencies_status_check
  CHECK (status IN ('pending', 'approved', 'rejected', 'suspended'));

CREATE TABLE IF NOT EXISTS public.properties (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  agency_id TEXT NOT NULL REFERENCES public.agencies(id) ON DELETE RESTRICT,
  title TEXT NOT NULL CHECK (length(btrim(title)) BETWEEN 2 AND 150),
  intent TEXT NOT NULL CHECK (intent IN ('sale', 'rent', 'lease')),
  transaction_type TEXT NOT NULL DEFAULT '',
  property_category TEXT,
  type TEXT NOT NULL CHECK (type IN (
    'Apartment', 'Villa', 'Independent house', 'Builder floor', 'Penthouse',
    'Studio', 'Plot', 'Farm house', 'Office', 'Shop', 'Showroom', 'Warehouse'
  )),
  price DOUBLE PRECISION NOT NULL CHECK (price > 0),
  security_deposit NUMERIC(15,2) NOT NULL DEFAULT 0 CHECK (security_deposit BETWEEN 0 AND 1000000000000),
  maintenance_fee NUMERIC(15,2) NOT NULL DEFAULT 0 CHECK (maintenance_fee BETWEEN 0 AND 1000000000000),
  available_from DATE,
  khata_status TEXT NOT NULL DEFAULT 'not_checked',
  title_document_status TEXT NOT NULL DEFAULT 'not_provided',
  encumbrance_status TEXT NOT NULL DEFAULT 'not_provided',
  rera_status TEXT NOT NULL DEFAULT 'not_checked',
  rera_project_number TEXT NOT NULL DEFAULT '',
  rera_exemption_reason TEXT NOT NULL DEFAULT '',
  building_approval_status TEXT NOT NULL DEFAULT 'not_checked',
  survey_number TEXT NOT NULL DEFAULT '',
  land_use TEXT NOT NULL DEFAULT 'unknown',
  land_conversion_status TEXT NOT NULL DEFAULT 'not_checked',
  permitted_use TEXT NOT NULL DEFAULT '',
  beds INTEGER NOT NULL DEFAULT 0 CHECK (beds BETWEEN 0 AND 50),
  baths INTEGER NOT NULL DEFAULT 0 CHECK (baths BETWEEN 0 AND 50),
  area DOUBLE PRECISION NOT NULL CHECK (area > 0),
  locality TEXT NOT NULL,
  city TEXT NOT NULL,
  address TEXT NOT NULL,
  owner_name TEXT NOT NULL DEFAULT '' CHECK (length(owner_name) <= 100),
  owner_phone TEXT NOT NULL DEFAULT '' CHECK (owner_phone = '' OR owner_phone ~ '^[+0-9 ()-]{7,25}$'),
  owner_email TEXT NOT NULL DEFAULT '' CHECK (owner_email = '' OR (length(owner_email) <= 254 AND owner_email ~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$')),
  lat DOUBLE PRECISION NOT NULL CHECK (lat BETWEEN -90 AND 90),
  lng DOUBLE PRECISION NOT NULL CHECK (lng BETWEEN -180 AND 180),
  description TEXT NOT NULL,
  amenities TEXT NOT NULL DEFAULT '',
  images TEXT NOT NULL DEFAULT '[]' CHECK (
    CASE WHEN jsonb_typeof(images::jsonb) = 'array'
      THEN jsonb_array_length(images::jsonb) <= 5
      ELSE FALSE
    END
  ),
  featured BOOLEAN NOT NULL DEFAULT FALSE,
  publicly_visible BOOLEAN NOT NULL DEFAULT FALSE,
  publicly_visible_by UUID REFERENCES public.profiles(id),
  publicly_visible_at TIMESTAMPTZ,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'published', 'rejected', 'sold', 'rented', 'withdrawn')),
  floor_number INTEGER NOT NULL DEFAULT 0 CHECK (floor_number BETWEEN 0 AND 200),
  total_floors INTEGER CHECK (total_floors BETWEEN 1 AND 200),
  car_parking INTEGER NOT NULL DEFAULT 0 CHECK (car_parking BETWEEN 0 AND 100),
  two_wheeler_parking INTEGER NOT NULL DEFAULT 0 CHECK (two_wheeler_parking BETWEEN 0 AND 100),
  furnishing TEXT NOT NULL DEFAULT 'unfurnished' CHECK (furnishing IN ('furnished', 'semi_furnished', 'unfurnished', 'not_applicable')),
  age_years INTEGER CHECK (age_years BETWEEN 0 AND 200),
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT properties_floor_range CHECK (total_floors IS NULL OR floor_number <= total_floors)
);

-- CREATE TABLE IF NOT EXISTS does not add these columns to older properties tables.
ALTER TABLE public.properties
  ADD COLUMN IF NOT EXISTS owner_name TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS owner_phone TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS owner_email TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS security_deposit NUMERIC(15,2) NOT NULL DEFAULT 0 CHECK (security_deposit BETWEEN 0 AND 1000000000000),
  ADD COLUMN IF NOT EXISTS maintenance_fee NUMERIC(15,2) NOT NULL DEFAULT 0 CHECK (maintenance_fee BETWEEN 0 AND 1000000000000),
  ADD COLUMN IF NOT EXISTS publicly_visible BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS publicly_visible_by UUID REFERENCES public.profiles(id),
  ADD COLUMN IF NOT EXISTS publicly_visible_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS available_from DATE;

CREATE TABLE IF NOT EXISTS public.leads (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  agency_id TEXT NOT NULL REFERENCES public.agencies(id) ON DELETE RESTRICT,
  property_id TEXT REFERENCES public.properties(id) ON DELETE RESTRICT,
  name TEXT NOT NULL CHECK (length(btrim(name)) BETWEEN 1 AND 100),
  phone TEXT NOT NULL,
  email TEXT NOT NULL DEFAULT '',
  client_address TEXT NOT NULL DEFAULT '',
  source TEXT NOT NULL DEFAULT 'other' CHECK (source IN ('walk_in', 'phone', 'website', 'referral', 'other')),
  intent TEXT NOT NULL CHECK (intent IN ('buy', 'sell', 'rent', 'lease')),
  requirements TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'new' CHECK (status IN ('new', 'contacted', 'visit', 'visit scheduled', 'negotiating', 'closed', 'lost')),
  assigned_to UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  notes TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- Enforce agency record caps on fresh installations as well as migrations.
CREATE OR REPLACE FUNCTION public.realty_enforce_agency_record_limits()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE agency_record_count BIGINT;
BEGIN
  IF TG_OP = 'UPDATE' AND OLD.agency_id = NEW.agency_id THEN RETURN NEW; END IF;
  PERFORM 1 FROM public.agencies WHERE id = NEW.agency_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Agency not found.' USING ERRCODE = '23503'; END IF;

  IF TG_TABLE_NAME = 'properties' THEN
    SELECT count(*) INTO agency_record_count FROM public.properties WHERE agency_id = NEW.agency_id;
    IF agency_record_count >= 30 THEN
      RAISE EXCEPTION 'Agency property limit reached: an agency can save up to 30 properties.' USING ERRCODE = '23514';
    END IF;
  ELSIF TG_TABLE_NAME = 'leads' THEN
    SELECT count(*) INTO agency_record_count FROM public.leads WHERE agency_id = NEW.agency_id;
    IF agency_record_count >= 30 THEN
      RAISE EXCEPTION 'Agency enquiry limit reached: an agency can save up to 30 customer enquiries.' USING ERRCODE = '23514';
    END IF;
  ELSIF TG_TABLE_NAME = 'service_providers' THEN
    SELECT count(*) INTO agency_record_count FROM public.service_providers WHERE agency_id = NEW.agency_id;
    IF agency_record_count >= 30 THEN
      RAISE EXCEPTION 'Agency service-provider limit reached: an agency can save up to 30 service providers.' USING ERRCODE = '23514';
    END IF;
  ELSE
    RAISE EXCEPTION 'Agency record limit trigger attached to an unsupported table.';
  END IF;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.realty_enforce_agency_record_limits() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS properties_agency_record_limit ON public.properties;
CREATE TRIGGER properties_agency_record_limit
BEFORE INSERT OR UPDATE ON public.properties
FOR EACH ROW EXECUTE FUNCTION public.realty_enforce_agency_record_limits();
DROP TRIGGER IF EXISTS leads_agency_record_limit ON public.leads;
CREATE TRIGGER leads_agency_record_limit
BEFORE INSERT OR UPDATE ON public.leads
FOR EACH ROW EXECUTE FUNCTION public.realty_enforce_agency_record_limits();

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
  status TEXT NOT NULL DEFAULT 'new' CHECK (status IN ('new', 'docs-collected', 'submitted', 'sanctioned', 'disbursed', 'rejected')),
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
  doc_type TEXT NOT NULL CHECK (doc_type IN ('id', 'address', 'income', 'bank_statements', 'property_papers')),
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

CREATE TABLE IF NOT EXISTS public.service_providers (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  agency_id TEXT NOT NULL REFERENCES public.agencies(id) ON DELETE RESTRICT,
  name TEXT NOT NULL CHECK (length(btrim(name)) BETWEEN 2 AND 100),
  category TEXT NOT NULL CHECK (length(btrim(category)) BETWEEN 2 AND 60),
  phone TEXT NOT NULL CHECK (phone ~ '^[+0-9 ()-]{7,25}$'),
  email TEXT NOT NULL DEFAULT '' CHECK (length(email) <= 254),
  service_area TEXT NOT NULL CHECK (length(btrim(service_area)) BETWEEN 2 AND 200),
  address TEXT NOT NULL DEFAULT '' CHECK (length(address) <= 500),
  notes TEXT NOT NULL DEFAULT '' CHECK (length(notes) <= 2000),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);
COMMENT ON COLUMN public.service_providers.category IS
  'Agency-selected trade or property service; kept as flexible text so service types can evolve without schema changes.';
CREATE INDEX IF NOT EXISTS service_providers_agency_category_idx
  ON public.service_providers (agency_id, category, name);
DROP TRIGGER IF EXISTS service_providers_agency_record_limit ON public.service_providers;
CREATE TRIGGER service_providers_agency_record_limit
BEFORE INSERT OR UPDATE ON public.service_providers
FOR EACH ROW EXECUTE FUNCTION public.realty_enforce_agency_record_limits();

CREATE TABLE IF NOT EXISTS public.activity (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  agency_id TEXT REFERENCES public.agencies(id) ON DELETE RESTRICT,
  actor TEXT NOT NULL,
  action TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS public.uploads (
  name TEXT PRIMARY KEY,
  agency_id TEXT NOT NULL REFERENCES public.agencies(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS public.server_rate_limits (
  rate_key TEXT PRIMARY KEY,
  attempt_count INTEGER NOT NULL,
  window_started_at TIMESTAMPTZ NOT NULL
);

-- Upgrade databases created from the earlier schema before defining views/policies.
ALTER TABLE public.agencies ADD COLUMN IF NOT EXISTS phone TEXT NOT NULL DEFAULT '';
ALTER TABLE public.agencies ADD COLUMN IF NOT EXISTS address TEXT NOT NULL DEFAULT '';
ALTER TABLE public.agencies ADD COLUMN IF NOT EXISTS contact_name TEXT NOT NULL DEFAULT '';
ALTER TABLE public.agencies ADD COLUMN IF NOT EXISTS contact_email TEXT NOT NULL DEFAULT '';
ALTER TABLE public.agencies ADD COLUMN IF NOT EXISTS whatsapp TEXT NOT NULL DEFAULT '';
ALTER TABLE public.agencies ADD COLUMN IF NOT EXISTS website TEXT NOT NULL DEFAULT '';
ALTER TABLE public.agencies ADD COLUMN IF NOT EXISTS registration_number TEXT NOT NULL DEFAULT '';
ALTER TABLE public.agencies ADD COLUMN IF NOT EXISTS city TEXT NOT NULL DEFAULT '';
ALTER TABLE public.agencies ADD COLUMN IF NOT EXISTS state TEXT NOT NULL DEFAULT '';
ALTER TABLE public.agencies ADD COLUMN IF NOT EXISTS postal_code TEXT NOT NULL DEFAULT '';
ALTER TABLE public.agencies ADD COLUMN IF NOT EXISTS service_areas TEXT NOT NULL DEFAULT '';
ALTER TABLE public.agencies ADD COLUMN IF NOT EXISTS working_hours TEXT NOT NULL DEFAULT '';
ALTER TABLE public.agencies ADD COLUMN IF NOT EXISTS description TEXT NOT NULL DEFAULT '';
ALTER TABLE public.agencies ADD COLUMN IF NOT EXISTS lat DOUBLE PRECISION;
ALTER TABLE public.agencies ADD COLUMN IF NOT EXISTS lng DOUBLE PRECISION;
ALTER TABLE public.agencies ALTER COLUMN status SET DEFAULT 'pending';
ALTER TABLE public.properties ADD COLUMN IF NOT EXISTS floor_number INTEGER NOT NULL DEFAULT 0;
ALTER TABLE public.properties ADD COLUMN IF NOT EXISTS total_floors INTEGER;
ALTER TABLE public.properties ADD COLUMN IF NOT EXISTS car_parking INTEGER NOT NULL DEFAULT 0;
ALTER TABLE public.properties ADD COLUMN IF NOT EXISTS two_wheeler_parking INTEGER NOT NULL DEFAULT 0;
ALTER TABLE public.properties ADD COLUMN IF NOT EXISTS furnishing TEXT NOT NULL DEFAULT 'unfurnished';
ALTER TABLE public.properties ADD COLUMN IF NOT EXISTS age_years INTEGER;

DO $constraints$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = 'public.agencies'::regclass AND conname = 'agencies_contact_name_length') THEN
    ALTER TABLE public.agencies ADD CONSTRAINT agencies_contact_name_length CHECK (length(contact_name) <= 100) NOT VALID;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = 'public.agencies'::regclass AND conname = 'agencies_features_shape') THEN
    ALTER TABLE public.agencies ADD CONSTRAINT agencies_features_shape CHECK (
      jsonb_typeof(features) = 'object'
      AND jsonb_typeof(features->'home_loans') = 'boolean'
      AND jsonb_typeof(features->'tools') = 'boolean'
      AND features - 'home_loans' - 'tools' = '{}'::jsonb
    ) NOT VALID;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = 'public.agencies'::regclass AND conname = 'agencies_contact_email_format') THEN
    ALTER TABLE public.agencies ADD CONSTRAINT agencies_contact_email_format CHECK (contact_email = '' OR (length(contact_email) <= 254 AND contact_email ~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$')) NOT VALID;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = 'public.agencies'::regclass AND conname = 'agencies_whatsapp_format') THEN
    ALTER TABLE public.agencies ADD CONSTRAINT agencies_whatsapp_format CHECK (whatsapp = '' OR whatsapp ~ '^[+0-9 ()-]{7,25}$') NOT VALID;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = 'public.agencies'::regclass AND conname = 'agencies_website_length') THEN
    ALTER TABLE public.agencies ADD CONSTRAINT agencies_website_length CHECK (length(website) <= 300) NOT VALID;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = 'public.agencies'::regclass AND conname = 'agencies_registration_number_length') THEN
    ALTER TABLE public.agencies ADD CONSTRAINT agencies_registration_number_length CHECK (length(registration_number) <= 100) NOT VALID;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = 'public.agencies'::regclass AND conname = 'agencies_city_length') THEN
    ALTER TABLE public.agencies ADD CONSTRAINT agencies_city_length CHECK (length(city) <= 100) NOT VALID;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = 'public.agencies'::regclass AND conname = 'agencies_state_length') THEN
    ALTER TABLE public.agencies ADD CONSTRAINT agencies_state_length CHECK (length(state) <= 100) NOT VALID;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = 'public.agencies'::regclass AND conname = 'agencies_postal_code_length') THEN
    ALTER TABLE public.agencies ADD CONSTRAINT agencies_postal_code_length CHECK (length(postal_code) <= 20) NOT VALID;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = 'public.agencies'::regclass AND conname = 'agencies_service_areas_length') THEN
    ALTER TABLE public.agencies ADD CONSTRAINT agencies_service_areas_length CHECK (length(service_areas) <= 1000) NOT VALID;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = 'public.agencies'::regclass AND conname = 'agencies_working_hours_length') THEN
    ALTER TABLE public.agencies ADD CONSTRAINT agencies_working_hours_length CHECK (length(working_hours) <= 300) NOT VALID;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = 'public.agencies'::regclass AND conname = 'agencies_description_length') THEN
    ALTER TABLE public.agencies ADD CONSTRAINT agencies_description_length CHECK (length(description) <= 2000) NOT VALID;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = 'public.agencies'::regclass AND conname = 'agencies_location_pair') THEN
    ALTER TABLE public.agencies ADD CONSTRAINT agencies_location_pair CHECK ((lat IS NULL) = (lng IS NULL)) NOT VALID;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = 'public.agencies'::regclass AND conname = 'agencies_latitude_range') THEN
    ALTER TABLE public.agencies ADD CONSTRAINT agencies_latitude_range CHECK (lat IS NULL OR lat BETWEEN -90 AND 90) NOT VALID;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = 'public.agencies'::regclass AND conname = 'agencies_longitude_range') THEN
    ALTER TABLE public.agencies ADD CONSTRAINT agencies_longitude_range CHECK (lng IS NULL OR lng BETWEEN -180 AND 180) NOT VALID;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = 'public.properties'::regclass AND conname = 'properties_floor_range') THEN
    ALTER TABLE public.properties ADD CONSTRAINT properties_floor_range CHECK (total_floors IS NULL OR floor_number <= total_floors) NOT VALID;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = 'public.properties'::regclass AND conname = 'properties_car_parking_range') THEN
    ALTER TABLE public.properties ADD CONSTRAINT properties_car_parking_range CHECK (car_parking BETWEEN 0 AND 100) NOT VALID;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = 'public.properties'::regclass AND conname = 'properties_two_wheeler_parking_range') THEN
    ALTER TABLE public.properties ADD CONSTRAINT properties_two_wheeler_parking_range CHECK (two_wheeler_parking BETWEEN 0 AND 100) NOT VALID;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = 'public.properties'::regclass AND conname = 'properties_furnishing_value') THEN
    ALTER TABLE public.properties ADD CONSTRAINT properties_furnishing_value CHECK (furnishing IN ('furnished', 'semi_furnished', 'unfurnished', 'not_applicable')) NOT VALID;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = 'public.properties'::regclass AND conname = 'properties_age_years_range') THEN
    ALTER TABLE public.properties ADD CONSTRAINT properties_age_years_range CHECK (age_years BETWEEN 0 AND 200) NOT VALID;
  END IF;
END
$constraints$;

CREATE INDEX IF NOT EXISTS idx_agencies_status_created ON public.agencies(status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_profiles_agency_role ON public.profiles(agency_id, role);
CREATE INDEX IF NOT EXISTS idx_properties_agency_created ON public.properties(agency_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_properties_status_created ON public.properties(status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_leads_agency_created ON public.leads(agency_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_activity_agency_created ON public.activity(agency_id, created_at DESC);

CREATE OR REPLACE FUNCTION public.realty_current_role()
RETURNS TEXT
LANGUAGE SQL
STABLE
SECURITY DEFINER
SET search_path = ''
AS $function$
  SELECT p.role FROM public.profiles AS p WHERE p.id = (SELECT auth.uid())
$function$;

CREATE OR REPLACE FUNCTION public.realty_current_agency_id()
RETURNS TEXT
LANGUAGE SQL
STABLE
SECURITY DEFINER
SET search_path = ''
AS $function$
  SELECT p.agency_id FROM public.profiles AS p WHERE p.id = (SELECT auth.uid())
$function$;

CREATE OR REPLACE FUNCTION public.realty_is_super_admin()
RETURNS BOOLEAN
LANGUAGE SQL
STABLE
SECURITY DEFINER
SET search_path = ''
AS $function$
  SELECT COALESCE(public.realty_current_role() = 'super_admin', FALSE)
$function$;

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

CREATE OR REPLACE FUNCTION public.realty_agency_feature_enabled(target_agency_id TEXT, feature_key TEXT)
RETURNS BOOLEAN
LANGUAGE SQL
STABLE
SECURITY DEFINER
SET search_path = ''
AS $function$
  SELECT COALESCE(
    (SELECT (a.features->>feature_key)::BOOLEAN
     FROM public.agencies AS a
     WHERE a.id = target_agency_id
       AND feature_key IN ('home_loans', 'tools')
       AND (
         target_agency_id = (SELECT public.realty_current_agency_id())
         OR public.realty_is_super_admin()
       )),
    FALSE
  )
$function$;

CREATE OR REPLACE FUNCTION public.realty_can_enquire(target_property_id TEXT, target_agency_id TEXT)
RETURNS BOOLEAN
LANGUAGE SQL
STABLE
SECURITY DEFINER
SET search_path = ''
AS $function$
  SELECT EXISTS (
    SELECT 1 FROM public.properties AS p
    WHERE p.id = target_property_id
      AND p.agency_id = target_agency_id
      AND p.intent = 'sale'
      AND p.status = 'published'
      AND public.realty_agency_is_active(p.agency_id)
  )
$function$;

CREATE OR REPLACE FUNCTION public.realty_guard_agency_status()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
BEGIN
  IF NEW.status IS DISTINCT FROM OLD.status AND NOT public.realty_is_super_admin() THEN
    RAISE EXCEPTION 'Only the main admin can change agency status';
  END IF;
  RETURN NEW;
END
$function$;

DROP TRIGGER IF EXISTS agencies_guard_status ON public.agencies;
CREATE TRIGGER agencies_guard_status
BEFORE UPDATE OF status ON public.agencies
FOR EACH ROW
EXECUTE FUNCTION public.realty_guard_agency_status();

CREATE OR REPLACE FUNCTION public.realty_guard_agency_features()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
BEGIN
  IF NEW.features IS DISTINCT FROM OLD.features AND NOT public.realty_is_super_admin() THEN
    RAISE EXCEPTION 'Only the main admin can change agency features';
  END IF;
  RETURN NEW;
END
$function$;

DROP TRIGGER IF EXISTS agencies_guard_features ON public.agencies;
CREATE TRIGGER agencies_guard_features
BEFORE UPDATE OF features ON public.agencies
FOR EACH ROW
EXECUTE FUNCTION public.realty_guard_agency_features();

CREATE OR REPLACE FUNCTION public.realty_guard_agency_approval_fields()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $function$
BEGIN
  IF NOT public.realty_is_super_admin() AND (
    NEW.is_active IS DISTINCT FROM OLD.is_active
    OR
    NEW.approved_by IS DISTINCT FROM OLD.approved_by
    OR NEW.approved_at IS DISTINCT FROM OLD.approved_at
    OR NEW.rejection_reason IS DISTINCT FROM OLD.rejection_reason
    OR NEW.rera_verified IS DISTINCT FROM OLD.rera_verified
    OR NEW.rera_verified_by IS DISTINCT FROM OLD.rera_verified_by
    OR NEW.rera_verified_at IS DISTINCT FROM OLD.rera_verified_at
  ) THEN
    RAISE EXCEPTION 'Only the platform admin can change agency approval or RERA verification';
  END IF;
  RETURN NEW;
END
$function$;

DROP TRIGGER IF EXISTS agencies_guard_approval_fields ON public.agencies;
CREATE TRIGGER agencies_guard_approval_fields
BEFORE UPDATE OF is_active, approved_by, approved_at, rejection_reason, rera_verified, rera_verified_by, rera_verified_at
ON public.agencies FOR EACH ROW EXECUTE FUNCTION public.realty_guard_agency_approval_fields();

CREATE OR REPLACE FUNCTION public.realty_admin_delete_agency(target_agency_id TEXT)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
BEGIN
  IF NOT public.realty_is_super_admin() THEN
    RAISE EXCEPTION 'Only the main admin can delete an agency';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.agencies WHERE id = target_agency_id) THEN
    RAISE EXCEPTION 'Agency not found';
  END IF;

  DELETE FROM public.leads WHERE agency_id = target_agency_id;
  DELETE FROM public.service_providers WHERE agency_id = target_agency_id;
  DELETE FROM public.properties WHERE agency_id = target_agency_id;
  DELETE FROM public.activity WHERE agency_id = target_agency_id;
  DELETE FROM public.uploads WHERE agency_id = target_agency_id;

  -- Remove every workspace membership tied to the agency before the agency
  -- row itself can be deleted (agency_id references use ON DELETE RESTRICT).
  DELETE FROM public.users WHERE agency_id = target_agency_id;
  DELETE FROM auth.users
  WHERE id IN (SELECT id FROM public.profiles WHERE agency_id = target_agency_id);
  DELETE FROM public.profiles WHERE agency_id = target_agency_id;

  DELETE FROM public.agencies WHERE id = target_agency_id;
END
$function$;

CREATE OR REPLACE FUNCTION public.realty_take_rate_limit(
  target_key TEXT,
  max_attempts INTEGER,
  window_seconds INTEGER
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  allowed BOOLEAN;
BEGIN
  IF length(target_key) NOT BETWEEN 1 AND 128 OR max_attempts < 1 OR window_seconds < 1 THEN
    RAISE EXCEPTION 'Invalid rate limit parameters';
  END IF;

  INSERT INTO public.server_rate_limits(rate_key, attempt_count, window_started_at)
  VALUES (target_key, 1, pg_catalog.now())
  ON CONFLICT (rate_key) DO UPDATE
  SET attempt_count = CASE
        WHEN public.server_rate_limits.window_started_at <= pg_catalog.now() - pg_catalog.make_interval(secs => window_seconds) THEN 1
        ELSE public.server_rate_limits.attempt_count + 1
      END,
      window_started_at = CASE
        WHEN public.server_rate_limits.window_started_at <= pg_catalog.now() - pg_catalog.make_interval(secs => window_seconds) THEN pg_catalog.now()
        ELSE public.server_rate_limits.window_started_at
      END
  RETURNING attempt_count <= max_attempts INTO allowed;
  RETURN allowed;
END
$function$;

CREATE OR REPLACE FUNCTION public.register_agency(
  p_contact_name TEXT,
  p_agency_name TEXT,
  p_phone TEXT,
  p_address TEXT,
  p_lat DOUBLE PRECISION DEFAULT NULL,
  p_lng DOUBLE PRECISION DEFAULT NULL
)
RETURNS TEXT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  caller_id UUID := auth.uid();
  caller_email TEXT;
  new_agency_id TEXT := gen_random_uuid()::text;
BEGIN
  IF caller_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;
  IF length(btrim(COALESCE(p_contact_name, ''))) NOT BETWEEN 1 AND 100
     OR length(btrim(COALESCE(p_agency_name, ''))) NOT BETWEEN 2 AND 150
     OR length(btrim(COALESCE(p_phone, ''))) NOT BETWEEN 7 AND 25
     OR length(btrim(COALESCE(p_address, ''))) NOT BETWEEN 5 AND 500 THEN
    RAISE EXCEPTION 'Enter a valid contact name, agency name, phone and office address';
  END IF;
  IF (p_lat IS NULL) <> (p_lng IS NULL)
     OR (p_lat IS NOT NULL AND p_lat NOT BETWEEN -90 AND 90)
     OR (p_lng IS NOT NULL AND p_lng NOT BETWEEN -180 AND 180) THEN
    RAISE EXCEPTION 'Provide valid map coordinates as a pair';
  END IF;
  IF EXISTS (SELECT 1 FROM public.profiles AS p WHERE p.id = caller_id) THEN
    RAISE EXCEPTION 'A workspace profile already exists for this account';
  END IF;

  SELECT u.email INTO caller_email FROM auth.users AS u WHERE u.id = caller_id;
  INSERT INTO public.agencies(id, name, status, phone, address, lat, lng)
  VALUES (new_agency_id, btrim(p_agency_name), 'pending', btrim(p_phone), btrim(p_address), p_lat, p_lng);
  INSERT INTO public.profiles(id, name, email, role, agency_id)
  VALUES (caller_id, btrim(p_contact_name), caller_email, 'agency_admin', new_agency_id);
  RETURN new_agency_id;
END
$function$;

DROP VIEW IF EXISTS public.published_properties;

ALTER TABLE public.agencies ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.properties ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.leads ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.loan_leads ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.loan_documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.service_providers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.activity ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.uploads ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS agencies_read_workspace ON public.agencies;
CREATE POLICY agencies_read_workspace ON public.agencies
FOR SELECT TO authenticated
USING (public.realty_is_super_admin() OR id = (SELECT public.realty_current_agency_id()));
DROP POLICY IF EXISTS agencies_update_workspace ON public.agencies;
CREATE POLICY agencies_update_workspace ON public.agencies
FOR UPDATE TO authenticated
USING (
  public.realty_is_super_admin()
  OR (
    id = (SELECT public.realty_current_agency_id())
    AND public.realty_current_role() = 'agency_admin'
    AND public.realty_agency_is_active(id)
  )
)
WITH CHECK (
  public.realty_is_super_admin()
  OR (
    id = (SELECT public.realty_current_agency_id())
    AND public.realty_current_role() = 'agency_admin'
  )
);
DROP POLICY IF EXISTS profiles_read_workspace ON public.profiles;
CREATE POLICY profiles_read_workspace ON public.profiles
FOR SELECT TO authenticated
USING (
  id = (SELECT auth.uid())
  OR public.realty_is_super_admin()
  OR (agency_id = (SELECT public.realty_current_agency_id()) AND agency_id IS NOT NULL)
);
DROP POLICY IF EXISTS profiles_admin_insert ON public.profiles;
CREATE POLICY profiles_admin_insert ON public.profiles
FOR INSERT TO authenticated
WITH CHECK (public.realty_is_super_admin());
DROP POLICY IF EXISTS profiles_admin_update ON public.profiles;
CREATE POLICY profiles_admin_update ON public.profiles
FOR UPDATE TO authenticated
USING (public.realty_is_super_admin())
WITH CHECK (public.realty_is_super_admin());
DROP POLICY IF EXISTS profiles_admin_delete ON public.profiles;
CREATE POLICY profiles_admin_delete ON public.profiles
FOR DELETE TO authenticated
USING (public.realty_is_super_admin());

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
DROP POLICY IF EXISTS properties_insert_workspace ON public.properties;
CREATE POLICY properties_insert_workspace ON public.properties
FOR INSERT TO authenticated
WITH CHECK (
  public.realty_is_super_admin()
  OR (
    agency_id = (SELECT public.realty_current_agency_id())
    AND public.realty_current_role() IN ('agency_admin', 'agent')
    AND public.realty_agency_is_active(agency_id)
    AND status IN ('pending', 'published')
  )
);
DROP POLICY IF EXISTS properties_update_workspace ON public.properties;
CREATE POLICY properties_update_workspace ON public.properties
FOR UPDATE TO authenticated
USING (
  public.realty_is_super_admin()
  OR (
    agency_id = (SELECT public.realty_current_agency_id())
    AND public.realty_current_role() IN ('agency_admin', 'agent')
    AND public.realty_agency_is_active(agency_id)
  )
)
WITH CHECK (
  public.realty_is_super_admin()
  OR (
    agency_id = (SELECT public.realty_current_agency_id())
    AND public.realty_current_role() IN ('agency_admin', 'agent')
    AND public.realty_agency_is_active(agency_id)
    AND status IN ('pending', 'published', 'sold', 'rented', 'withdrawn')
  )
);
DROP POLICY IF EXISTS properties_delete_workspace ON public.properties;
CREATE POLICY properties_delete_workspace ON public.properties
FOR DELETE TO authenticated
USING (
  public.realty_is_super_admin()
  OR (
    agency_id = (SELECT public.realty_current_agency_id())
    AND public.realty_current_role() IN ('agency_admin', 'agent')
    AND public.realty_agency_is_active(agency_id)
  )
);

DROP POLICY IF EXISTS leads_read_workspace ON public.leads;
CREATE POLICY leads_read_workspace ON public.leads
FOR SELECT TO authenticated
USING (
  public.realty_is_super_admin()
  OR (
    agency_id = (SELECT public.realty_current_agency_id())
    AND public.realty_current_role() IN ('agency_admin', 'agent')
    AND public.realty_agency_is_active(agency_id)
  )
);
DROP POLICY IF EXISTS leads_insert_enquiry ON public.leads;
CREATE POLICY leads_insert_enquiry ON public.leads
FOR INSERT TO authenticated
WITH CHECK (
  public.realty_is_super_admin()
  OR (
    status IN ('new', 'contacted', 'visit scheduled', 'negotiating', 'closed', 'lost')
    AND agency_id = (SELECT public.realty_current_agency_id())
    AND public.realty_current_role() IN ('agency_admin', 'agent')
    AND public.realty_agency_is_active(agency_id)
  )
);
DROP POLICY IF EXISTS leads_update_workspace ON public.leads;
CREATE POLICY leads_update_workspace ON public.leads
FOR UPDATE TO authenticated
USING (
  public.realty_is_super_admin()
  OR (
    agency_id = (SELECT public.realty_current_agency_id())
    AND public.realty_current_role() IN ('agency_admin', 'agent')
    AND public.realty_agency_is_active(agency_id)
  )
)
WITH CHECK (
  public.realty_is_super_admin()
  OR (
    agency_id = (SELECT public.realty_current_agency_id())
    AND public.realty_current_role() IN ('agency_admin', 'agent')
    AND public.realty_agency_is_active(agency_id)
    AND status IN ('new', 'contacted', 'visit scheduled', 'negotiating', 'closed', 'lost')
  )
);
DROP POLICY IF EXISTS leads_delete_admin ON public.leads;
DROP POLICY IF EXISTS leads_delete_workspace ON public.leads;
CREATE POLICY leads_delete_workspace ON public.leads
FOR DELETE TO authenticated
USING (
  public.realty_is_super_admin()
  OR (
    agency_id = (SELECT public.realty_current_agency_id())
    AND public.realty_current_role() IN ('agency_admin', 'agent')
    AND public.realty_agency_is_active(agency_id)
  )
);

DROP POLICY IF EXISTS loan_leads_read_workspace ON public.loan_leads;
CREATE POLICY loan_leads_read_workspace ON public.loan_leads
FOR SELECT TO authenticated
USING (
  public.realty_is_super_admin()
  OR (
    agency_id = (SELECT public.realty_current_agency_id())
    AND public.realty_current_role() IN ('agency_admin', 'agent')
    AND public.realty_agency_is_active(agency_id)
    AND public.realty_agency_feature_enabled(agency_id, 'home_loans')
  )
);
DROP POLICY IF EXISTS loan_leads_insert_workspace ON public.loan_leads;
CREATE POLICY loan_leads_insert_workspace ON public.loan_leads
FOR INSERT TO authenticated
WITH CHECK (
  public.realty_is_super_admin()
  OR (
    agency_id = (SELECT public.realty_current_agency_id())
    AND public.realty_current_role() IN ('agency_admin', 'agent')
    AND public.realty_agency_is_active(agency_id)
    AND public.realty_agency_feature_enabled(agency_id, 'home_loans')
    AND (
      property_id IS NULL
      OR EXISTS (
        SELECT 1 FROM public.properties AS p
        WHERE p.id = property_id AND p.agency_id = loan_leads.agency_id
      )
    )
    AND (
      source_lead_id IS NULL
      OR EXISTS (
        SELECT 1 FROM public.leads AS l
        WHERE l.id = source_lead_id AND l.agency_id = loan_leads.agency_id
      )
    )
    AND (
      assigned_to IS NULL
      OR EXISTS (
        SELECT 1 FROM public.profiles AS p
        WHERE p.id = assigned_to AND p.agency_id = loan_leads.agency_id
          AND p.role IN ('agency_admin', 'agent') AND p.is_active
      )
    )
  )
);
DROP POLICY IF EXISTS loan_leads_update_workspace ON public.loan_leads;
CREATE POLICY loan_leads_update_workspace ON public.loan_leads
FOR UPDATE TO authenticated
USING (
  public.realty_is_super_admin()
  OR (
    agency_id = (SELECT public.realty_current_agency_id())
    AND public.realty_current_role() IN ('agency_admin', 'agent')
    AND public.realty_agency_is_active(agency_id)
    AND public.realty_agency_feature_enabled(agency_id, 'home_loans')
  )
)
WITH CHECK (
  public.realty_is_super_admin()
  OR (
    agency_id = (SELECT public.realty_current_agency_id())
    AND public.realty_current_role() IN ('agency_admin', 'agent')
    AND public.realty_agency_is_active(agency_id)
    AND public.realty_agency_feature_enabled(agency_id, 'home_loans')
    AND (
      property_id IS NULL
      OR EXISTS (
        SELECT 1 FROM public.properties AS p
        WHERE p.id = property_id AND p.agency_id = loan_leads.agency_id
      )
    )
    AND (
      source_lead_id IS NULL
      OR EXISTS (
        SELECT 1 FROM public.leads AS l
        WHERE l.id = source_lead_id AND l.agency_id = loan_leads.agency_id
      )
    )
    AND (
      assigned_to IS NULL
      OR EXISTS (
        SELECT 1 FROM public.profiles AS p
        WHERE p.id = assigned_to AND p.agency_id = loan_leads.agency_id
          AND p.role IN ('agency_admin', 'agent') AND p.is_active
      )
    )
  )
);
DROP POLICY IF EXISTS loan_documents_read_workspace ON public.loan_documents;
CREATE POLICY loan_documents_read_workspace ON public.loan_documents
FOR SELECT TO authenticated
USING (
  public.realty_is_super_admin()
  OR (
    agency_id = (SELECT public.realty_current_agency_id())
    AND public.realty_current_role() IN ('agency_admin', 'agent')
    AND public.realty_agency_is_active(agency_id)
    AND public.realty_agency_feature_enabled(agency_id, 'home_loans')
  )
);
DROP POLICY IF EXISTS loan_documents_insert_workspace ON public.loan_documents;
CREATE POLICY loan_documents_insert_workspace ON public.loan_documents
FOR INSERT TO authenticated
WITH CHECK (
  public.realty_is_super_admin()
  OR (
    agency_id = (SELECT public.realty_current_agency_id())
    AND public.realty_current_role() IN ('agency_admin', 'agent')
    AND public.realty_agency_is_active(agency_id)
    AND public.realty_agency_feature_enabled(agency_id, 'home_loans')
    AND EXISTS (
      SELECT 1 FROM public.loan_leads AS l
      WHERE l.id = lead_id AND l.agency_id = loan_documents.agency_id
    )
    AND verified = FALSE AND verified_by IS NULL AND verified_at IS NULL
  )
);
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

DROP POLICY IF EXISTS service_providers_read_workspace ON public.service_providers;
CREATE POLICY service_providers_read_workspace ON public.service_providers
FOR SELECT TO authenticated
USING (
  public.realty_is_super_admin()
  OR (
    agency_id = (SELECT public.realty_current_agency_id())
    AND public.realty_current_role() IN ('agency_admin', 'agent')
    AND public.realty_agency_is_active(agency_id)
    AND public.realty_agency_feature_enabled(agency_id, 'tools')
  )
);
DROP POLICY IF EXISTS service_providers_insert_workspace ON public.service_providers;
CREATE POLICY service_providers_insert_workspace ON public.service_providers
FOR INSERT TO authenticated
WITH CHECK (
  public.realty_is_super_admin()
  OR (
    agency_id = (SELECT public.realty_current_agency_id())
    AND public.realty_current_role() IN ('agency_admin', 'agent')
    AND public.realty_agency_is_active(agency_id)
    AND public.realty_agency_feature_enabled(agency_id, 'tools')
  )
);
DROP POLICY IF EXISTS service_providers_update_workspace ON public.service_providers;
CREATE POLICY service_providers_update_workspace ON public.service_providers
FOR UPDATE TO authenticated
USING (
  public.realty_is_super_admin()
  OR (
    agency_id = (SELECT public.realty_current_agency_id())
    AND public.realty_current_role() IN ('agency_admin', 'agent')
    AND public.realty_agency_is_active(agency_id)
    AND public.realty_agency_feature_enabled(agency_id, 'tools')
  )
)
WITH CHECK (
  public.realty_is_super_admin()
  OR (
    agency_id = (SELECT public.realty_current_agency_id())
    AND public.realty_current_role() IN ('agency_admin', 'agent')
    AND public.realty_agency_is_active(agency_id)
    AND public.realty_agency_feature_enabled(agency_id, 'tools')
  )
);
DROP POLICY IF EXISTS service_providers_delete_workspace ON public.service_providers;
CREATE POLICY service_providers_delete_workspace ON public.service_providers
FOR DELETE TO authenticated
USING (
  public.realty_is_super_admin()
  OR (
    agency_id = (SELECT public.realty_current_agency_id())
    AND public.realty_current_role() IN ('agency_admin', 'agent')
    AND public.realty_agency_is_active(agency_id)
    AND public.realty_agency_feature_enabled(agency_id, 'tools')
  )
);

DROP POLICY IF EXISTS activity_read_workspace ON public.activity;
CREATE POLICY activity_read_workspace ON public.activity
FOR SELECT TO authenticated
USING (
  public.realty_is_super_admin()
  OR (
    agency_id = (SELECT public.realty_current_agency_id())
    AND public.realty_current_role() IN ('agency_admin', 'agent')
    AND public.realty_agency_is_active(agency_id)
  )
);
DROP POLICY IF EXISTS activity_insert_workspace ON public.activity;
CREATE POLICY activity_insert_workspace ON public.activity
FOR INSERT TO authenticated
WITH CHECK (
  public.realty_is_super_admin()
  OR (
    agency_id = (SELECT public.realty_current_agency_id())
    AND public.realty_current_role() IN ('agency_admin', 'agent')
    AND public.realty_agency_is_active(agency_id)
  )
);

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

INSERT INTO storage.buckets(id, name, public)
VALUES ('property-photos', 'property-photos', FALSE)
ON CONFLICT (id) DO UPDATE SET public = FALSE;

INSERT INTO storage.buckets(id, name, public)
VALUES ('loan-documents', 'loan-documents', FALSE)
ON CONFLICT (id) DO UPDATE SET public = FALSE;

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('agency-rera-documents', 'agency-rera-documents', FALSE, 5242880, ARRAY['application/pdf', 'image/jpeg'])
ON CONFLICT (id) DO UPDATE
SET public = FALSE, file_size_limit = 5242880, allowed_mime_types = ARRAY['application/pdf', 'image/jpeg'];

DROP POLICY IF EXISTS property_photos_admin_delete ON storage.objects;
CREATE POLICY property_photos_admin_delete ON storage.objects
FOR DELETE TO authenticated
USING (
  bucket_id = 'property-photos'
  AND public.realty_is_super_admin()
);

REVOKE ALL ON TABLE public.agencies, public.profiles, public.properties, public.leads, public.loan_leads, public.loan_documents, public.service_providers, public.activity, public.uploads FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE public.server_rate_limits FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.agencies TO authenticated;
GRANT INSERT, UPDATE (name, status, is_active, features, approved_by, approved_at, rejection_reason, rera_agent_number, rera_state, rera_certificate_path, rera_verified, rera_verified_by, rera_verified_at, contact_name, contact_email, phone, whatsapp, website, registration_number, address, city, state, postal_code, service_areas, working_hours, description, lat, lng) ON TABLE public.agencies TO authenticated;
GRANT SELECT, INSERT, UPDATE (name, email, role, agency_id), DELETE ON TABLE public.profiles TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.properties TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.leads TO authenticated;
GRANT SELECT ON TABLE public.loan_leads, public.loan_documents TO authenticated;
GRANT INSERT (agency_id, source_lead_id, property_id, customer_name, phone, email, loan_amount, monthly_income, employment_type, city, preferred_bank, assigned_to, notes) ON TABLE public.loan_leads TO authenticated;
GRANT UPDATE (source_lead_id, property_id, customer_name, phone, email, loan_amount, monthly_income, employment_type, city, preferred_bank, status, assigned_to, notes) ON TABLE public.loan_leads TO authenticated;
GRANT INSERT (lead_id, agency_id, doc_type, file_path, file_name, content_type, file_size) ON TABLE public.loan_documents TO authenticated;
GRANT UPDATE (verified, verified_by, verified_at) ON TABLE public.loan_documents TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.service_providers TO authenticated;
GRANT INSERT ON TABLE public.leads TO authenticated;
GRANT SELECT, INSERT ON TABLE public.activity TO authenticated;
GRANT SELECT, INSERT ON TABLE public.uploads TO authenticated;
REVOKE ALL ON FUNCTION public.realty_current_role() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.realty_current_agency_id() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.realty_is_super_admin() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.realty_agency_is_active(TEXT) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.realty_agency_feature_enabled(TEXT, TEXT) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.realty_can_enquire(TEXT, TEXT) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.realty_admin_delete_agency(TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.realty_admin_delete_agency(TEXT) TO authenticated;
REVOKE ALL ON FUNCTION public.realty_take_rate_limit(TEXT, INTEGER, INTEGER) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.realty_take_rate_limit(TEXT, INTEGER, INTEGER) TO service_role;
GRANT EXECUTE ON FUNCTION public.realty_current_role() TO authenticated;
GRANT EXECUTE ON FUNCTION public.realty_current_agency_id() TO authenticated;
GRANT EXECUTE ON FUNCTION public.realty_is_super_admin() TO authenticated;
GRANT EXECUTE ON FUNCTION public.realty_agency_is_active(TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.realty_agency_feature_enabled(TEXT, TEXT) TO authenticated;
REVOKE ALL ON FUNCTION public.register_agency(TEXT, TEXT, TEXT, TEXT, DOUBLE PRECISION, DOUBLE PRECISION) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.register_agency(TEXT, TEXT, TEXT, TEXT, DOUBLE PRECISION, DOUBLE PRECISION) TO authenticated;

-- Dashboard aggregates run with the caller's permissions and existing RLS.
-- Safe to rerun: no records, roles, or policies are replaced.
CREATE INDEX IF NOT EXISTS properties_agency_status_idx ON public.properties (agency_id, status);
CREATE INDEX IF NOT EXISTS leads_agency_status_idx ON public.leads (agency_id, status);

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
    (SELECT count(*) FROM public.properties),
    (SELECT count(*) FROM public.properties WHERE status = 'published'),
    (SELECT count(*) FROM public.properties WHERE status = 'pending'),
    (SELECT count(*) FROM public.properties WHERE status = 'sold'),
    (SELECT count(*) FROM public.properties WHERE status = 'rented'),
    (SELECT count(*) FROM public.properties WHERE status = 'withdrawn'),
    (SELECT count(*) FROM public.properties WHERE status = 'rejected'),
    (SELECT count(*) FROM public.leads WHERE status NOT IN ('closed', 'lost')),
    (SELECT count(*) FROM public.profiles WHERE role <> 'super_admin'),
    (SELECT count(*) FROM public.agencies),
    (SELECT count(*) FROM public.agencies WHERE status = 'pending');
$$;
REVOKE ALL ON FUNCTION public.realty_dashboard_summary() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.realty_dashboard_summary() TO authenticated;

-- Curated public projection only. Workspace tables retain their existing RLS.
CREATE OR REPLACE FUNCTION public.realty_public_properties(
  search_text TEXT DEFAULT '', listing_intent TEXT DEFAULT '', property_type TEXT DEFAULT '',
  minimum_price DOUBLE PRECISION DEFAULT 0, maximum_price DOUBLE PRECISION DEFAULT 1000000000000,
  minimum_beds INTEGER DEFAULT 0, page_number INTEGER DEFAULT 1, target_id TEXT DEFAULT ''
) RETURNS TABLE (
  id TEXT, title TEXT, intent TEXT, type TEXT, price DOUBLE PRECISION, beds INTEGER,
  baths INTEGER, area DOUBLE PRECISION, locality TEXT, city TEXT, description TEXT,
  amenities TEXT, images TEXT, floor_number INTEGER, total_floors INTEGER,
  car_parking INTEGER, two_wheeler_parking INTEGER, furnishing TEXT, age_years INTEGER,
  map_lat DOUBLE PRECISION, map_lng DOUBLE PRECISION, agency_name TEXT, total_count BIGINT
)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
 SELECT p.id,p.title,p.intent,p.type,p.price,p.beds,p.baths,p.area,p.locality,p.city,
 p.description,p.amenities,p.images,p.floor_number,p.total_floors,p.car_parking,
 p.two_wheeler_parking,p.furnishing,p.age_years,
 round(p.lat::numeric,2)::double precision,round(p.lng::numeric,2)::double precision,
 a.name,count(*) OVER()
 FROM public.properties p JOIN public.agencies a ON a.id=p.agency_id
 WHERE auth.uid() IS NOT NULL
 AND public.realty_current_role() IN ('agency_admin', 'agent')
 AND p.agency_id = public.realty_current_agency_id()
 AND p.status='published' AND p.publicly_visible=TRUE AND p.intent IN ('sale','rent') AND a.status='approved'
 AND (target_id='' OR p.id=target_id)
 AND (listing_intent='' OR p.intent=listing_intent)
 AND (property_type='' OR p.type=property_type)
 AND p.price BETWEEN greatest(minimum_price,0) AND maximum_price
 AND p.beds>=greatest(minimum_beds,0)
 AND (search_text='' OR strpos(lower(p.title||' '||p.city||' '||p.locality),lower(left(search_text,100)))>0)
 ORDER BY p.created_at DESC,p.id
 LIMIT 12 OFFSET (least(greatest(page_number,1),10000)-1)*12;
$$;
REVOKE ALL ON FUNCTION public.realty_public_properties(TEXT,TEXT,TEXT,DOUBLE PRECISION,DOUBLE PRECISION,INTEGER,INTEGER,TEXT) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.realty_public_properties(TEXT,TEXT,TEXT,DOUBLE PRECISION,DOUBLE PRECISION,INTEGER,INTEGER,TEXT) TO authenticated;

-- Only published listing images and active agency logos are publicly readable.
CREATE OR REPLACE FUNCTION public.realty_public_photo_allowed(photo_name TEXT)
RETURNS BOOLEAN LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
 SELECT EXISTS (
 SELECT 1 FROM public.uploads u JOIN public.properties p ON p.agency_id=u.agency_id
 JOIN public.agencies a ON a.id=p.agency_id
 WHERE auth.uid() IS NOT NULL
 AND public.realty_current_role() IN ('agency_admin', 'agent')
 AND p.agency_id = public.realty_current_agency_id()
 AND u.name=photo_name
 AND p.images::jsonb ? ('/media/'||photo_name)
 ) OR EXISTS (
 SELECT 1 FROM public.uploads u JOIN public.agencies a ON a.id=u.agency_id
 WHERE u.name=photo_name AND a.status='approved' AND a.logo_url='/media/'||photo_name
 );
$$;
REVOKE ALL ON FUNCTION public.realty_public_photo_allowed(TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.realty_public_photo_allowed(TEXT) TO anon,authenticated;

-- Public, limited agency details used by printed or displayed agency QR codes.
DROP FUNCTION IF EXISTS public.realty_public_agency(TEXT);
CREATE OR REPLACE FUNCTION public.realty_public_agency(target_agency_id TEXT)
RETURNS TABLE (id TEXT, name TEXT, phone TEXT, whatsapp TEXT, logo_url TEXT, address TEXT, lat DOUBLE PRECISION, lng DOUBLE PRECISION)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
 SELECT a.id,a.name,a.phone,a.whatsapp,a.logo_url,a.address,a.lat,a.lng
 FROM public.agencies a
 WHERE a.id=target_agency_id AND a.status='approved';
$$;
REVOKE ALL ON FUNCTION public.realty_public_agency(TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.realty_public_agency(TEXT) TO anon,authenticated;
COMMENT ON FUNCTION public.realty_public_agency(TEXT) IS
  'Returns only an active agency contact projection for QR visitors; private workspace records are not exposed.';

-- QR visitors can send an enquiry without an account. The RPC keeps rate limits
-- and agency checks in PostgreSQL and exposes no direct write access to leads.
CREATE OR REPLACE FUNCTION public.realty_submit_agency_enquiry(
 target_agency_id TEXT, customer_name TEXT, customer_phone TEXT,
 customer_email TEXT, enquiry_intent TEXT, customer_message TEXT
) RETURNS VOID LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE agency public.agencies%ROWTYPE;
BEGIN
 IF length(btrim(customer_name)) NOT BETWEEN 2 AND 100
 OR customer_phone !~ '^[+0-9 ()-]{7,25}$'
 OR (customer_email <> '' AND (customer_email !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$' OR length(customer_email)>254))
 OR enquiry_intent NOT IN ('buy','sell','rent','lease')
 OR length(btrim(customer_message)) NOT BETWEEN 10 AND 2000 THEN
   RAISE EXCEPTION 'Please check your contact details and requirements';
 END IF;
 SELECT a.* INTO agency FROM public.agencies a
 WHERE a.id=target_agency_id AND a.status='approved' FOR SHARE;
 IF NOT FOUND THEN RAISE EXCEPTION 'This agency is unavailable'; END IF;
 IF NOT public.realty_take_rate_limit('agency-qr-global',120,60)
 OR NOT public.realty_take_rate_limit(
   'agency-qr:'||md5(target_agency_id||COALESCE(NULLIF(lower(btrim(customer_email)),''),regexp_replace(customer_phone,'[^0-9]','','g'))),5,3600
 )
 OR NOT public.realty_take_rate_limit('agency-qr-phone:'||md5(target_agency_id||regexp_replace(customer_phone,'[^0-9]','','g')),3,3600) THEN
   RAISE EXCEPTION 'Too many enquiries. Please try again later';
 END IF;
 INSERT INTO public.leads(id,agency_id,property_id,name,phone,email,client_address,source,intent,requirements,status)
 VALUES(gen_random_uuid()::text,agency.id,NULL,btrim(customer_name),btrim(customer_phone),lower(btrim(customer_email)),'','website',enquiry_intent,btrim(customer_message),'new');
END;
$$;
REVOKE ALL ON FUNCTION public.realty_submit_agency_enquiry(TEXT,TEXT,TEXT,TEXT,TEXT,TEXT) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.realty_submit_agency_enquiry(TEXT,TEXT,TEXT,TEXT,TEXT,TEXT) TO service_role;


-- Called only by the application server. Never expose the service key to browsers.
CREATE OR REPLACE FUNCTION public.realty_submit_public_enquiry(
 target_id TEXT, customer_name TEXT, customer_phone TEXT, customer_email TEXT, customer_message TEXT
) RETURNS VOID LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE listing public.properties%ROWTYPE;
BEGIN
 IF length(btrim(customer_name)) NOT BETWEEN 2 AND 100
 OR customer_phone !~ '^[+0-9 ()-]{7,25}$'
 OR customer_email !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$'
 OR length(customer_email)>254 OR length(btrim(customer_message)) NOT BETWEEN 10 AND 2000 THEN
 RAISE EXCEPTION 'Please check your contact details and message'; END IF;
 SELECT p.* INTO listing FROM public.properties p JOIN public.agencies a ON a.id=p.agency_id
 WHERE p.id=target_id AND p.status='published' AND a.status='approved' FOR SHARE OF p,a;
 IF NOT FOUND THEN RAISE EXCEPTION 'This listing is no longer available'; END IF;
 IF NOT public.realty_take_rate_limit('public-enquiry-global',60,60)
 OR NOT public.realty_take_rate_limit('public-enquiry:'||md5(lower(btrim(customer_email))),3,3600)
 OR NOT public.realty_take_rate_limit('public-enquiry-phone:'||md5(regexp_replace(customer_phone,'[^0-9]','','g')),3,3600)
 THEN RAISE EXCEPTION 'Too many enquiries. Please try again later'; END IF;
 INSERT INTO public.leads(agency_id,property_id,name,phone,email,client_address,source,intent,requirements,status)
 VALUES(listing.agency_id,listing.id,btrim(customer_name),btrim(customer_phone),lower(btrim(customer_email)),'','website',
 CASE WHEN listing.intent='sale' THEN 'buy' ELSE listing.intent END,btrim(customer_message),'new');
END;
$$;
REVOKE ALL ON FUNCTION public.realty_submit_public_enquiry(TEXT,TEXT,TEXT,TEXT,TEXT) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.realty_submit_public_enquiry(TEXT,TEXT,TEXT,TEXT,TEXT) TO service_role;

-- Expose only a yes/no duplicate-owner check to the trusted server role.
CREATE OR REPLACE FUNCTION public.realty_owner_phone_registered_elsewhere(
 target_phone TEXT, target_agency_id TEXT, excluded_property_id TEXT DEFAULT NULL
) RETURNS BOOLEAN LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
 SELECT EXISTS (
   SELECT 1 FROM public.properties p
   WHERE p.agency_id <> target_agency_id
     AND (excluded_property_id IS NULL OR p.id <> excluded_property_id)
     AND regexp_replace(p.owner_phone,'[^0-9]','','g') = regexp_replace(target_phone,'[^0-9]','','g')
     AND regexp_replace(target_phone,'[^0-9]','','g') <> ''
 );
$$;
REVOKE ALL ON FUNCTION public.realty_owner_phone_registered_elsewhere(TEXT,TEXT,TEXT) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.realty_owner_phone_registered_elsewhere(TEXT,TEXT,TEXT) TO service_role;


-- Address and pin are saved together on the existing agency row.
ALTER TABLE public.agencies ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP;
CREATE OR REPLACE FUNCTION public.realty_stamp_agency_update()
RETURNS TRIGGER LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN NEW.updated_at=CURRENT_TIMESTAMP; RETURN NEW; END;
$$;
DROP TRIGGER IF EXISTS agency_update_timestamp ON public.agencies;
CREATE TRIGGER agency_update_timestamp BEFORE UPDATE ON public.agencies
FOR EACH ROW EXECUTE FUNCTION public.realty_stamp_agency_update();


-- Configurable loan masters and platform-only commission rules.
CREATE TABLE IF NOT EXISTS public.loan_types (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(), code TEXT NOT NULL UNIQUE CHECK (code ~ '^[a-z][a-z0-9_]{1,49}$'),
  name TEXT NOT NULL CHECK (length(btrim(name)) BETWEEN 2 AND 100), sort_order INTEGER NOT NULL DEFAULT 0,
  is_active BOOLEAN NOT NULL DEFAULT TRUE, created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);
INSERT INTO public.loan_types (code,name,sort_order) VALUES
  ('personal_loan','Personal Loan',10),('business_loan','Business Loan',20),('home_loan','Home Loan',30),
  ('lap','Loan Against Property (LAP)',40),('education_loan','Education Loan',50) ON CONFLICT (code) DO NOTHING;
CREATE TABLE IF NOT EXISTS public.lenders (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(), name TEXT NOT NULL CHECK (length(btrim(name)) BETWEEN 2 AND 150),
  lender_type TEXT NOT NULL CHECK (lender_type IN ('bank','nbfc','hfc')), is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP, updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE UNIQUE INDEX IF NOT EXISTS lenders_name_type_unique ON public.lenders (lower(name),lender_type);
ALTER TABLE public.loan_leads ADD COLUMN IF NOT EXISTS loan_type TEXT NOT NULL DEFAULT 'home_loan';
CREATE TABLE IF NOT EXISTS public.agency_loan_products (
  agency_id TEXT NOT NULL REFERENCES public.agencies(id) ON DELETE CASCADE,
  loan_type TEXT NOT NULL REFERENCES public.loan_types(code) ON UPDATE CASCADE ON DELETE RESTRICT,
  enabled BOOLEAN NOT NULL DEFAULT FALSE, updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (agency_id,loan_type)
);
INSERT INTO public.agency_loan_products (agency_id,loan_type,enabled)
SELECT a.id,lt.code,lt.code='home_loan' AND COALESCE((a.features->>'home_loans')::boolean,FALSE)
FROM public.agencies a CROSS JOIN public.loan_types lt ON CONFLICT (agency_id,loan_type) DO NOTHING;
DO $loan_type_fks$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid='public.loan_leads'::regclass AND conname='loan_leads_loan_type_fkey') THEN
    ALTER TABLE public.loan_leads ADD CONSTRAINT loan_leads_loan_type_fkey FOREIGN KEY (loan_type)
      REFERENCES public.loan_types(code) ON UPDATE CASCADE ON DELETE RESTRICT;
  END IF;
END
$loan_type_fks$;
CREATE TABLE IF NOT EXISTS public.commission_rules (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(), loan_type_id UUID NOT NULL REFERENCES public.loan_types(id) ON DELETE RESTRICT,
  lender_id UUID REFERENCES public.lenders(id) ON DELETE RESTRICT, agency_id TEXT REFERENCES public.agencies(id) ON DELETE CASCADE,
  basis TEXT NOT NULL CHECK (basis IN ('percent','flat')), percent NUMERIC(7,4), flat_amount NUMERIC(14,2),
  minimum_commission NUMERIC(14,2), maximum_commission NUMERIC(14,2),
  agency_share_percent NUMERIC(7,4) NOT NULL DEFAULT 0 CHECK (agency_share_percent BETWEEN 0 AND 100),
  effective_from DATE NOT NULL DEFAULT CURRENT_DATE, effective_to DATE, is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP, updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT commission_rules_basis_values CHECK (
    (basis='percent' AND percent IS NOT NULL AND percent BETWEEN 0 AND 100 AND flat_amount IS NULL)
    OR (basis='flat' AND flat_amount IS NOT NULL AND flat_amount>=0 AND percent IS NULL)),
  CONSTRAINT commission_rules_min_max CHECK ((minimum_commission IS NULL OR minimum_commission>=0)
    AND (maximum_commission IS NULL OR maximum_commission>=0)
    AND (minimum_commission IS NULL OR maximum_commission IS NULL OR minimum_commission<=maximum_commission)),
  CONSTRAINT commission_rules_effective_dates CHECK (effective_to IS NULL OR effective_to>=effective_from)
);
CREATE INDEX IF NOT EXISTS commission_rules_match_idx ON public.commission_rules (loan_type_id,lender_id,agency_id,is_active,effective_from DESC);
CREATE OR REPLACE FUNCTION public.realty_seed_agency_loan_products()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $function$
BEGIN
  INSERT INTO public.agency_loan_products (agency_id,loan_type,enabled)
  SELECT NEW.id,lt.code,(lt.code='home_loan' AND COALESCE((NEW.features->>'home_loans')::boolean,FALSE))
  FROM public.loan_types lt ON CONFLICT (agency_id,loan_type) DO NOTHING; RETURN NEW;
END $function$;
DROP TRIGGER IF EXISTS agencies_seed_loan_products ON public.agencies;
CREATE TRIGGER agencies_seed_loan_products AFTER INSERT ON public.agencies FOR EACH ROW EXECUTE FUNCTION public.realty_seed_agency_loan_products();
CREATE OR REPLACE FUNCTION public.realty_seed_loan_type_for_agencies()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $function$
BEGIN
  INSERT INTO public.agency_loan_products (agency_id,loan_type,enabled)
  SELECT a.id,NEW.code,FALSE FROM public.agencies a ON CONFLICT (agency_id,loan_type) DO NOTHING; RETURN NEW;
END $function$;
DROP TRIGGER IF EXISTS loan_types_seed_agencies ON public.loan_types;
CREATE TRIGGER loan_types_seed_agencies AFTER INSERT ON public.loan_types FOR EACH ROW EXECUTE FUNCTION public.realty_seed_loan_type_for_agencies();
CREATE OR REPLACE FUNCTION public.realty_guard_enabled_loan_product()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $function$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.agency_loan_products p JOIN public.loan_types lt ON lt.code=p.loan_type
    WHERE p.agency_id=NEW.agency_id AND p.loan_type=NEW.loan_type AND p.enabled AND lt.is_active) THEN
    RAISE EXCEPTION 'This loan type is not enabled for the selected agency.' USING ERRCODE='23514';
  END IF; RETURN NEW;
END $function$;
DROP TRIGGER IF EXISTS loan_leads_require_enabled_product ON public.loan_leads;
CREATE TRIGGER loan_leads_require_enabled_product BEFORE INSERT OR UPDATE OF agency_id,loan_type ON public.loan_leads
FOR EACH ROW EXECUTE FUNCTION public.realty_guard_enabled_loan_product();
DROP TRIGGER IF EXISTS agency_loan_products_updated_at ON public.agency_loan_products;
CREATE TRIGGER agency_loan_products_updated_at BEFORE UPDATE ON public.agency_loan_products FOR EACH ROW EXECUTE FUNCTION public.realty_stamp_loan_updated_at();
DROP TRIGGER IF EXISTS loan_types_updated_at ON public.loan_types;
CREATE TRIGGER loan_types_updated_at BEFORE UPDATE ON public.loan_types FOR EACH ROW EXECUTE FUNCTION public.realty_stamp_loan_updated_at();
DROP TRIGGER IF EXISTS lenders_updated_at ON public.lenders;
CREATE TRIGGER lenders_updated_at BEFORE UPDATE ON public.lenders FOR EACH ROW EXECUTE FUNCTION public.realty_stamp_loan_updated_at();
DROP TRIGGER IF EXISTS commission_rules_updated_at ON public.commission_rules;
CREATE TRIGGER commission_rules_updated_at BEFORE UPDATE ON public.commission_rules FOR EACH ROW EXECUTE FUNCTION public.realty_stamp_loan_updated_at();
ALTER TABLE public.agency_loan_products ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.loan_types ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.lenders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.commission_rules ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS agency_loan_products_read_workspace ON public.agency_loan_products;
CREATE POLICY agency_loan_products_read_workspace ON public.agency_loan_products FOR SELECT TO authenticated
USING (public.realty_is_super_admin() OR agency_id=(SELECT public.realty_current_agency_id()));
DROP POLICY IF EXISTS agency_loan_products_manage_admin ON public.agency_loan_products;
CREATE POLICY agency_loan_products_manage_admin ON public.agency_loan_products FOR ALL TO authenticated USING (public.realty_is_super_admin()) WITH CHECK (public.realty_is_super_admin());
DROP POLICY IF EXISTS loan_types_read_active ON public.loan_types;
CREATE POLICY loan_types_read_active ON public.loan_types FOR SELECT TO authenticated USING (is_active OR public.realty_is_super_admin());
DROP POLICY IF EXISTS loan_types_manage_admin ON public.loan_types;
CREATE POLICY loan_types_manage_admin ON public.loan_types FOR ALL TO authenticated USING (public.realty_is_super_admin()) WITH CHECK (public.realty_is_super_admin());
DROP POLICY IF EXISTS lenders_read_active ON public.lenders;
CREATE POLICY lenders_read_active ON public.lenders FOR SELECT TO authenticated USING (is_active OR public.realty_is_super_admin());
DROP POLICY IF EXISTS lenders_manage_admin ON public.lenders;
CREATE POLICY lenders_manage_admin ON public.lenders FOR ALL TO authenticated USING (public.realty_is_super_admin()) WITH CHECK (public.realty_is_super_admin());
DROP POLICY IF EXISTS commission_rules_manage_admin ON public.commission_rules;
CREATE POLICY commission_rules_manage_admin ON public.commission_rules FOR ALL TO authenticated USING (public.realty_is_super_admin()) WITH CHECK (public.realty_is_super_admin());
REVOKE ALL ON TABLE public.agency_loan_products,public.loan_types,public.lenders,public.commission_rules FROM PUBLIC,anon,authenticated;
GRANT SELECT,INSERT,UPDATE,DELETE ON TABLE public.agency_loan_products,public.loan_types,public.lenders,public.commission_rules TO authenticated;
GRANT INSERT (loan_type) ON TABLE public.loan_leads TO authenticated;

-- Current loan application workflow, also available as migration 20261203_loan_leads.sql.
-- Add a separate agency feature switch while preserving the existing home_loans
-- feature used by the legacy pipeline.
ALTER TABLE public.agencies DROP CONSTRAINT IF EXISTS agencies_features_shape;
DROP TRIGGER IF EXISTS agencies_guard_features ON public.agencies;
UPDATE public.agencies
SET features = jsonb_set(COALESCE(features, '{}'::jsonb), '{loans}', COALESCE(features->'loans', 'false'::jsonb), TRUE);
UPDATE public.agencies
SET features = jsonb_set(COALESCE(features, '{}'::jsonb), '{real_estate_guide}', COALESCE(features->'real_estate_guide', 'false'::jsonb), TRUE);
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
RETURNS BOOLEAN LANGUAGE SQL STABLE SECURITY DEFINER SET search_path = '' AS $function$
  SELECT COALESCE((SELECT (a.features->>feature_key)::BOOLEAN FROM public.agencies AS a
    WHERE a.id = target_agency_id AND feature_key IN ('home_loans', 'loans', 'tools', 'real_estate_guide')
      AND (target_agency_id = (SELECT public.realty_current_agency_id()) OR public.realty_is_super_admin())), FALSE)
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
  ADD COLUMN IF NOT EXISTS disbursed_at TIMESTAMPTZ;

ALTER TABLE public.loan_leads DROP CONSTRAINT IF EXISTS loan_leads_status_check;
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

-- Replace the prior broad policies with agency-scoped, feature-gated access.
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

ALTER TABLE public.loan_lead_history ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS loan_lead_history_read_workspace ON public.loan_lead_history;
CREATE POLICY loan_lead_history_read_workspace ON public.loan_lead_history FOR SELECT TO authenticated
USING (public.realty_is_super_admin() OR (
  agency_id = (SELECT public.realty_current_agency_id())
  AND public.realty_agency_is_active(agency_id)
  AND public.realty_agency_feature_enabled(agency_id, 'loans')
));

-- Existing documents are shared by both loan workflows; use the new feature flag
-- for the loan portal while retaining compatibility with the old home-loans tool.
DROP POLICY IF EXISTS loan_documents_read_workspace ON public.loan_documents;
CREATE POLICY loan_documents_read_workspace ON public.loan_documents FOR SELECT TO authenticated
USING (public.realty_is_super_admin() OR (
  agency_id = (SELECT public.realty_current_agency_id())
  AND public.realty_current_role() IN ('agency_admin', 'agent')
  AND public.realty_agency_is_active(agency_id)
  AND (public.realty_agency_feature_enabled(agency_id, 'loans') OR public.realty_agency_feature_enabled(agency_id, 'home_loans'))
));
DROP POLICY IF EXISTS loan_documents_insert_workspace ON public.loan_documents;
CREATE POLICY loan_documents_insert_workspace ON public.loan_documents FOR INSERT TO authenticated
WITH CHECK (public.realty_is_super_admin() OR (
  agency_id = (SELECT public.realty_current_agency_id())
  AND public.realty_current_role() IN ('agency_admin', 'agent')
  AND public.realty_agency_is_active(agency_id)
  AND (public.realty_agency_feature_enabled(agency_id, 'loans') OR public.realty_agency_feature_enabled(agency_id, 'home_loans'))
  AND EXISTS (SELECT 1 FROM public.loan_leads AS l WHERE l.id = lead_id AND l.agency_id = loan_documents.agency_id
    AND ((public.realty_agency_feature_enabled(agency_id, 'loans') AND l.status IN ('draft', 'info_requested'))
      OR public.realty_agency_feature_enabled(agency_id, 'home_loans')))
));

CREATE OR REPLACE VIEW public.loan_leads_admin_v WITH (security_invoker = true) AS
SELECT l.id, l.agency_id, a.name AS agency_name, l.loan_type, lt.name AS loan_type_name,
       l.preferred_lender_id, pl.name AS preferred_lender_name,
       l.assigned_lender_id, al.name AS lender_name,
       l.customer_name, l.phone, l.email, l.city, l.employment_type,
       l.monthly_income, l.loan_amount, l.tenure_months, l.property_id, l.source_lead_id,
       l.preferred_bank, l.notes, l.consent, l.consent_at, l.status, l.forwarded_at,
       l.admin_remarks, l.sanctioned_amount, l.sanctioned_at, l.disbursed_amount,
       l.disbursed_at, l.created_by, l.created_at, l.updated_at
FROM public.loan_leads AS l
JOIN public.agencies AS a ON a.id = l.agency_id
LEFT JOIN public.loan_types AS lt ON lt.code = l.loan_type
LEFT JOIN public.lenders AS pl ON pl.id = l.preferred_lender_id
LEFT JOIN public.lenders AS al ON al.id = l.assigned_lender_id
WHERE public.realty_is_super_admin();

CREATE OR REPLACE VIEW public.loan_summary_by_agency_v WITH (security_invoker = true) AS
SELECT a.id AS agency_id, a.name AS agency_name,
       count(l.id)::BIGINT AS total_leads,
       count(l.id) FILTER (WHERE l.status = 'submitted_to_admin')::BIGINT AS submitted_to_admin,
       count(l.id) FILTER (WHERE l.status = 'under_review')::BIGINT AS under_review,
       count(l.id) FILTER (WHERE l.status = 'info_requested')::BIGINT AS info_requested,
       count(l.id) FILTER (WHERE l.status = 'sanctioned')::BIGINT AS sanctioned,
       count(l.id) FILTER (WHERE l.status = 'disbursed')::BIGINT AS disbursed,
       count(l.id) FILTER (WHERE l.status = 'rejected')::BIGINT AS rejected
FROM public.agencies AS a LEFT JOIN public.loan_leads AS l ON l.agency_id = a.id
WHERE public.realty_is_super_admin()
GROUP BY a.id, a.name;

REVOKE ALL ON public.loan_leads_admin_v, public.loan_summary_by_agency_v FROM PUBLIC, anon;
GRANT SELECT ON public.loan_leads_admin_v, public.loan_summary_by_agency_v TO authenticated;
REVOKE INSERT, UPDATE, DELETE ON TABLE public.loan_leads FROM authenticated;
GRANT SELECT ON TABLE public.loan_leads, public.loan_lead_history TO authenticated;
GRANT INSERT (agency_id, created_by, loan_type, customer_name, phone, email, city, employment_type,
              monthly_income, loan_amount, tenure_months, property_id, source_lead_id,
              preferred_lender_id, preferred_bank, notes, consent, status)
  ON TABLE public.loan_leads TO authenticated;
GRANT UPDATE (loan_type, customer_name, phone, email, city, employment_type, monthly_income,
              loan_amount, tenure_months, property_id, source_lead_id, preferred_lender_id,
              preferred_bank, notes, consent, consent_at, status, admin_remarks,
              assigned_lender_id, sanctioned_amount, sanctioned_at, disbursed_amount,
              disbursed_at, forwarded_at, updated_at)
  ON TABLE public.loan_leads TO authenticated;
GRANT SELECT ON TABLE public.loan_types, public.lenders TO authenticated;









-- Extend the loan intake to the explicitly requested applicant fields.
ALTER TABLE public.loan_leads
  ADD COLUMN IF NOT EXISTS first_name TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS middle_name TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS mother_name TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS father_name TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS date_of_birth DATE,
  ADD COLUMN IF NOT EXISTS pincode TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS applicant_address TEXT NOT NULL DEFAULT '';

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

GRANT INSERT (first_name, middle_name, mother_name, father_name, date_of_birth, pincode, applicant_address)
  ON public.loan_leads TO authenticated;
GRANT UPDATE (first_name, middle_name, mother_name, father_name, date_of_birth, pincode, applicant_address)
  ON public.loan_leads TO authenticated;

DROP VIEW IF EXISTS public.loan_leads_admin_v;
CREATE VIEW public.loan_leads_admin_v WITH (security_invoker = true) AS
SELECT l.id, l.agency_id, a.name AS agency_name, l.loan_type, lt.name AS loan_type_name,
       l.preferred_lender_id, pl.name AS preferred_lender_name,
       l.assigned_lender_id, al.name AS lender_name,
       COALESCE(NULLIF(concat_ws(' ', CASE WHEN 'first_name' = ANY(COALESCE(s.enabled_fields, ARRAY['first_name','middle_name','mother_name','father_name','date_of_birth','pincode','applicant_address']::TEXT[])) THEN l.first_name END,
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
GRANT SELECT ON public.loan_leads_admin_v TO authenticated;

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
GRANT SELECT ON public.loan_summary_by_agency_v TO authenticated;

-- Disable new loan document uploads. Existing records are retained until they
-- are reviewed for an explicit retention/purge decision.
DROP POLICY IF EXISTS loan_documents_insert_workspace ON public.loan_documents;
CREATE POLICY loan_documents_insert_workspace ON public.loan_documents
  FOR INSERT TO authenticated WITH CHECK (FALSE);
REVOKE INSERT (lead_id, agency_id, doc_type, file_path, file_name, content_type, file_size)
  ON public.loan_documents FROM authenticated;
REVOKE SELECT, UPDATE ON public.loan_documents FROM authenticated;
REVOKE UPDATE (verified, verified_by, verified_at) ON public.loan_documents FROM authenticated;

DROP POLICY IF EXISTS loan_leads_delete_admin ON public.loan_leads;
CREATE POLICY loan_leads_delete_admin ON public.loan_leads
  FOR DELETE TO authenticated USING (public.realty_is_super_admin());
GRANT DELETE ON TABLE public.loan_leads TO authenticated;

NOTIFY pgrst, 'reload schema';

-- Loan product switches are the source of truth for agency access. This keeps
-- agencies enabled in older databases visible even if agencies.features.loans
-- was never synchronized with their already-enabled products.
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

NOTIFY pgrst, 'reload schema';

-- Reassert the table privileges required for the existing RLS-scoped loan
-- workspace. RLS continues to enforce agency ownership and admin access.
GRANT SELECT ON TABLE public.loan_leads, public.loan_lead_history TO authenticated;
GRANT SELECT ON public.loan_leads_admin_v, public.loan_summary_by_agency_v TO authenticated;

CREATE TABLE IF NOT EXISTS public.property_deals (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  agency_id TEXT NOT NULL REFERENCES public.agencies(id) ON DELETE CASCADE,
  property_id TEXT REFERENCES public.properties(id) ON DELETE SET NULL,
  property_title TEXT NOT NULL CHECK (length(btrim(property_title)) BETWEEN 1 AND 180),
  customer_name TEXT NOT NULL DEFAULT '' CHECK (length(customer_name) <= 120),
  deal_type TEXT NOT NULL CHECK (deal_type IN ('buy', 'sell', 'rent', 'lease')),
  source TEXT NOT NULL CHECK (source IN ('website', 'walk_in', 'referral', 'social_media', 'agent', 'other')),
  source_detail TEXT NOT NULL DEFAULT '' CHECK (length(source_detail) <= 180),
  deal_value NUMERIC(15,2) NOT NULL DEFAULT 0 CHECK (deal_value BETWEEN 0 AND 1000000000000),
  commission_percent NUMERIC(7,4) NOT NULL DEFAULT 0 CHECK (commission_percent BETWEEN 0 AND 100),
  commission_amount NUMERIC(15,2) NOT NULL DEFAULT 0 CHECK (commission_amount BETWEEN 0 AND 1000000000000),
  commission_paid NUMERIC(15,2) NOT NULL DEFAULT 0 CHECK (commission_paid BETWEEN 0 AND commission_amount),
  payment_method TEXT NOT NULL DEFAULT 'cash' CHECK (payment_method IN ('cash', 'upi', 'cheque', 'bank_transfer', 'other')),
  status TEXT NOT NULL DEFAULT 'closed' CHECK (status IN ('open', 'closed', 'cancelled')),
  deal_date DATE NOT NULL DEFAULT CURRENT_DATE,
  closed_at TIMESTAMPTZ,
  created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS property_deals_agency_date_idx
  ON public.property_deals (agency_id, deal_date DESC, created_at DESC);
CREATE INDEX IF NOT EXISTS property_deals_date_idx
  ON public.property_deals (deal_date DESC);
CREATE INDEX IF NOT EXISTS property_deals_property_idx
  ON public.property_deals (property_id) WHERE property_id IS NOT NULL;

ALTER TABLE public.property_deals ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS property_deals_read_workspace ON public.property_deals;
CREATE POLICY property_deals_read_workspace ON public.property_deals
  FOR SELECT TO authenticated
  USING (public.realty_is_super_admin() OR agency_id = (SELECT public.realty_current_agency_id()));
DROP POLICY IF EXISTS property_deals_insert_workspace ON public.property_deals;
CREATE POLICY property_deals_insert_workspace ON public.property_deals
  FOR INSERT TO authenticated
  WITH CHECK (
    public.realty_is_super_admin()
    OR (agency_id = (SELECT public.realty_current_agency_id())
      AND public.realty_current_role() IN ('agency_admin', 'agent')
      AND public.realty_agency_is_active(agency_id))
  );
DROP POLICY IF EXISTS property_deals_update_workspace ON public.property_deals;
CREATE POLICY property_deals_update_workspace ON public.property_deals
  FOR UPDATE TO authenticated
  USING (public.realty_is_super_admin() OR agency_id = (SELECT public.realty_current_agency_id()))
  WITH CHECK (
    public.realty_is_super_admin()
    OR (agency_id = (SELECT public.realty_current_agency_id())
      AND public.realty_current_role() IN ('agency_admin', 'agent')
      AND public.realty_agency_is_active(agency_id))
  );
DROP POLICY IF EXISTS property_deals_delete_workspace ON public.property_deals;
CREATE POLICY property_deals_delete_workspace ON public.property_deals
  FOR DELETE TO authenticated
  USING (public.realty_is_super_admin() OR agency_id = (SELECT public.realty_current_agency_id()));
GRANT SELECT, INSERT, UPDATE, DELETE ON public.property_deals TO authenticated;

CREATE INDEX IF NOT EXISTS leads_agency_created_status_idx
  ON public.leads (agency_id, created_at DESC, status);

CREATE INDEX IF NOT EXISTS property_deals_agency_status_date_idx
  ON public.property_deals (agency_id, status, deal_date DESC);

CREATE OR REPLACE FUNCTION public.realty_agency_overview_metrics(target_days INTEGER DEFAULT 30)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY INVOKER
SET search_path = ''
AS $function$
DECLARE
  is_admin BOOLEAN;
  caller_role TEXT;
  resolved_agency_id TEXT;
  agency_active BOOLEAN := FALSE;
  days_clamped INTEGER;
  period_start DATE;
  period_end DATE := CURRENT_DATE;
  prev_start DATE;
  prev_end DATE;
  bucket_step TEXT := 'day';

  total_properties BIGINT := 0;
  published_properties BIGINT := 0;
  pending_properties BIGINT := 0;
  awaiting_publication BIGINT := 0;
  properties_in_period BIGINT := 0;
  properties_prev_period BIGINT := 0;
  published_in_period BIGINT := 0;

  total_enquiries BIGINT := 0;
  open_enquiries BIGINT := 0;
  enquiries_in_period BIGINT := 0;
  enquiries_prev_period BIGINT := 0;
  new_enquiries_followup BIGINT := 0;
  visit_scheduled_count BIGINT := 0;
  closed_enquiries_in_period BIGINT := 0;

  stage_new BIGINT := 0;
  stage_contacted BIGINT := 0;
  stage_visit_scheduled BIGINT := 0;
  stage_negotiating BIGINT := 0;
  stage_closed BIGINT := 0;
  stage_lost BIGINT := 0;

  active_deals BIGINT := 0;
  active_deals_value NUMERIC(15,2) := 0;
  deals_in_period BIGINT := 0;
  closed_deals_in_period BIGINT := 0;
  commission_received_total NUMERIC(15,2) := 0;
  commission_earned_total NUMERIC(15,2) := 0;
  commission_received_in_period NUMERIC(15,2) := 0;
  commission_earned_in_period NUMERIC(15,2) := 0;
  commission_pending_total NUMERIC(15,2) := 0;
  deals_awaiting_commission BIGINT := 0;

  team_count BIGINT := 0;
  service_providers_count BIGINT := 0;
  series JSONB := '[]'::jsonb;
BEGIN
  is_admin := COALESCE(public.realty_is_super_admin(), FALSE);
  caller_role := public.realty_current_role();
  resolved_agency_id := public.realty_current_agency_id();

  IF NOT is_admin THEN
    IF caller_role NOT IN ('agency_admin', 'agent') OR resolved_agency_id IS NULL THEN
      RETURN jsonb_build_object('authorized', FALSE);
    END IF;
    agency_active := COALESCE(public.realty_agency_is_active(resolved_agency_id), FALSE);
    IF NOT agency_active THEN
      RETURN jsonb_build_object('authorized', FALSE);
    END IF;
  END IF;

  IF target_days IS NULL OR target_days <= 0 THEN
    days_clamped := NULL;
    period_start := NULL;
    prev_start := NULL;
    prev_end := NULL;
    bucket_step := 'month';
  ELSE
    days_clamped := GREATEST(1, LEAST(target_days, 365));
    period_start := (period_end - (days_clamped - 1));
    prev_start := (period_start - days_clamped);
    prev_end := (period_start - 1);
    IF days_clamped > 45 THEN
      bucket_step := 'week';
    ELSE
      bucket_step := 'day';
    END IF;
  END IF;

  SELECT
    COUNT(*),
    COUNT(*) FILTER (WHERE p.status = 'published'),
    COUNT(*) FILTER (WHERE p.status = 'pending'),
    COUNT(*) FILTER (WHERE p.status = 'pending' OR (p.status = 'published' AND COALESCE(p.publicly_visible, FALSE) = FALSE)),
    COUNT(*) FILTER (WHERE period_start IS NULL OR p.created_at::date BETWEEN period_start AND period_end),
    COUNT(*) FILTER (WHERE prev_start IS NOT NULL AND p.created_at::date BETWEEN prev_start AND prev_end),
    COUNT(*) FILTER (WHERE p.status = 'published' AND (period_start IS NULL OR p.created_at::date BETWEEN period_start AND period_end))
  INTO
    total_properties,
    published_properties,
    pending_properties,
    awaiting_publication,
    properties_in_period,
    properties_prev_period,
    published_in_period
  FROM public.properties AS p
  WHERE is_admin OR p.agency_id = resolved_agency_id;

  SELECT
    COUNT(*),
    COUNT(*) FILTER (WHERE l.status NOT IN ('closed', 'lost')),
    COUNT(*) FILTER (WHERE period_start IS NULL OR l.created_at::date BETWEEN period_start AND period_end),
    COUNT(*) FILTER (WHERE prev_start IS NOT NULL AND l.created_at::date BETWEEN prev_start AND prev_end),
    COUNT(*) FILTER (WHERE l.status = 'new'),
    COUNT(*) FILTER (WHERE l.status IN ('visit', 'visit scheduled')),
    COUNT(*) FILTER (WHERE l.status = 'closed' AND (period_start IS NULL OR l.created_at::date BETWEEN period_start AND period_end)),
    COUNT(*) FILTER (WHERE l.status = 'new'),
    COUNT(*) FILTER (WHERE l.status = 'contacted'),
    COUNT(*) FILTER (WHERE l.status IN ('visit', 'visit scheduled')),
    COUNT(*) FILTER (WHERE l.status = 'negotiating'),
    COUNT(*) FILTER (WHERE l.status = 'closed'),
    COUNT(*) FILTER (WHERE l.status = 'lost')
  INTO
    total_enquiries,
    open_enquiries,
    enquiries_in_period,
    enquiries_prev_period,
    new_enquiries_followup,
    visit_scheduled_count,
    closed_enquiries_in_period,
    stage_new,
    stage_contacted,
    stage_visit_scheduled,
    stage_negotiating,
    stage_closed,
    stage_lost
  FROM public.leads AS l
  WHERE is_admin OR l.agency_id = resolved_agency_id;

  SELECT
    COUNT(*) FILTER (WHERE d.status = 'open'),
    COALESCE(SUM(d.deal_value) FILTER (WHERE d.status = 'open'), 0),
    COUNT(*) FILTER (WHERE d.status <> 'cancelled' AND (period_start IS NULL OR d.deal_date BETWEEN period_start AND period_end)),
    COUNT(*) FILTER (WHERE d.status = 'closed' AND (period_start IS NULL OR d.deal_date BETWEEN period_start AND period_end)),
    COALESCE(SUM(d.commission_paid) FILTER (WHERE d.status <> 'cancelled'), 0),
    COALESCE(SUM(d.commission_amount) FILTER (WHERE d.status = 'closed'), 0),
    COALESCE(SUM(d.commission_paid) FILTER (WHERE d.status <> 'cancelled' AND (period_start IS NULL OR d.deal_date BETWEEN period_start AND period_end)), 0),
    COALESCE(SUM(d.commission_amount) FILTER (WHERE d.status = 'closed' AND (period_start IS NULL OR d.deal_date BETWEEN period_start AND period_end)), 0),
    COALESCE(SUM(GREATEST(0, d.commission_amount - d.commission_paid)) FILTER (WHERE d.status <> 'cancelled'), 0),
    COUNT(*) FILTER (WHERE d.status <> 'cancelled' AND d.commission_amount > d.commission_paid)
  INTO
    active_deals,
    active_deals_value,
    deals_in_period,
    closed_deals_in_period,
    commission_received_total,
    commission_earned_total,
    commission_received_in_period,
    commission_earned_in_period,
    commission_pending_total,
    deals_awaiting_commission
  FROM public.property_deals AS d
  WHERE is_admin OR d.agency_id = resolved_agency_id;

  SELECT COUNT(*)
  INTO team_count
  FROM public.profiles AS u
  WHERE u.role <> 'super_admin'
    AND (is_admin OR u.agency_id = resolved_agency_id);

  SELECT COUNT(*)
  INTO service_providers_count
  FROM public.service_providers AS sp
  WHERE is_admin OR sp.agency_id = resolved_agency_id;

  IF bucket_step = 'day' THEN
    SELECT COALESCE(jsonb_agg(
      jsonb_build_object(
        'key', to_char(b.bucket_day, 'YYYY-MM-DD'),
        'label', to_char(b.bucket_day, 'Mon DD'),
        'enquiries', COALESCE(e.cnt, 0),
        'properties', COALESCE(p.cnt, 0),
        'deals', COALESCE(d.cnt, 0),
        'commission', COALESCE(d.paid, 0)
      ) ORDER BY b.bucket_day
    ), '[]'::jsonb)
    INTO series
    FROM generate_series(period_start, period_end, '1 day'::interval) AS b(bucket_day)
    LEFT JOIN (
      SELECT l.created_at::date AS dt, COUNT(*) AS cnt
      FROM public.leads AS l
      WHERE (is_admin OR l.agency_id = resolved_agency_id)
        AND l.created_at::date BETWEEN period_start AND period_end
      GROUP BY 1
    ) AS e ON e.dt = b.bucket_day::date
    LEFT JOIN (
      SELECT p.created_at::date AS dt, COUNT(*) AS cnt
      FROM public.properties AS p
      WHERE (is_admin OR p.agency_id = resolved_agency_id)
        AND p.created_at::date BETWEEN period_start AND period_end
      GROUP BY 1
    ) AS p ON p.dt = b.bucket_day::date
    LEFT JOIN (
      SELECT d.deal_date AS dt, COUNT(*) FILTER (WHERE d.status <> 'cancelled') AS cnt,
             COALESCE(SUM(d.commission_paid) FILTER (WHERE d.status <> 'cancelled'), 0) AS paid
      FROM public.property_deals AS d
      WHERE (is_admin OR d.agency_id = resolved_agency_id)
        AND d.deal_date BETWEEN period_start AND period_end
      GROUP BY 1
    ) AS d ON d.dt = b.bucket_day::date;
  ELSIF bucket_step = 'week' THEN
    SELECT COALESCE(jsonb_agg(
      jsonb_build_object(
        'key', to_char(b.bucket_week, 'YYYY-MM-DD'),
        'label', to_char(b.bucket_week, 'Mon DD'),
        'enquiries', COALESCE(e.cnt, 0),
        'properties', COALESCE(p.cnt, 0),
        'deals', COALESCE(d.cnt, 0),
        'commission', COALESCE(d.paid, 0)
      ) ORDER BY b.bucket_week
    ), '[]'::jsonb)
    INTO series
    FROM generate_series(date_trunc('week', period_start)::date, date_trunc('week', period_end)::date, '7 days'::interval) AS b(bucket_week)
    LEFT JOIN (
      SELECT date_trunc('week', l.created_at)::date AS wk, COUNT(*) AS cnt
      FROM public.leads AS l
      WHERE (is_admin OR l.agency_id = resolved_agency_id)
        AND l.created_at::date BETWEEN period_start AND period_end
      GROUP BY 1
    ) AS e ON e.wk = b.bucket_week::date
    LEFT JOIN (
      SELECT date_trunc('week', p.created_at)::date AS wk, COUNT(*) AS cnt
      FROM public.properties AS p
      WHERE (is_admin OR p.agency_id = resolved_agency_id)
        AND p.created_at::date BETWEEN period_start AND period_end
      GROUP BY 1
    ) AS p ON p.wk = b.bucket_week::date
    LEFT JOIN (
      SELECT date_trunc('week', d.deal_date)::date AS wk, COUNT(*) FILTER (WHERE d.status <> 'cancelled') AS cnt,
             COALESCE(SUM(d.commission_paid) FILTER (WHERE d.status <> 'cancelled'), 0) AS paid
      FROM public.property_deals AS d
      WHERE (is_admin OR d.agency_id = resolved_agency_id)
        AND d.deal_date BETWEEN period_start AND period_end
      GROUP BY 1
    ) AS d ON d.wk = b.bucket_week::date;
  ELSE
    SELECT COALESCE(jsonb_agg(
      jsonb_build_object(
        'key', to_char(b.bucket_month, 'YYYY-MM'),
        'label', to_char(b.bucket_month, 'Mon YY'),
        'enquiries', COALESCE(e.cnt, 0),
        'properties', COALESCE(p.cnt, 0),
        'deals', COALESCE(d.cnt, 0),
        'commission', COALESCE(d.paid, 0)
      ) ORDER BY b.bucket_month
    ), '[]'::jsonb)
    INTO series
    FROM generate_series(date_trunc('month', period_end - interval '5 months')::date, date_trunc('month', period_end)::date, '1 month'::interval) AS b(bucket_month)
    LEFT JOIN (
      SELECT date_trunc('month', l.created_at)::date AS mo, COUNT(*) AS cnt
      FROM public.leads AS l
      WHERE (is_admin OR l.agency_id = resolved_agency_id)
        AND l.created_at::date >= date_trunc('month', period_end - interval '5 months')::date
      GROUP BY 1
    ) AS e ON e.mo = b.bucket_month::date
    LEFT JOIN (
      SELECT date_trunc('month', p.created_at)::date AS mo, COUNT(*) AS cnt
      FROM public.properties AS p
      WHERE (is_admin OR p.agency_id = resolved_agency_id)
        AND p.created_at::date >= date_trunc('month', period_end - interval '5 months')::date
      GROUP BY 1
    ) AS p ON p.mo = b.bucket_month::date
    LEFT JOIN (
      SELECT date_trunc('month', d.deal_date)::date AS mo, COUNT(*) FILTER (WHERE d.status <> 'cancelled') AS cnt,
             COALESCE(SUM(d.commission_paid) FILTER (WHERE d.status <> 'cancelled'), 0) AS paid
      FROM public.property_deals AS d
      WHERE (is_admin OR d.agency_id = resolved_agency_id)
        AND d.deal_date >= date_trunc('month', period_end - interval '5 months')::date
      GROUP BY 1
    ) AS d ON d.mo = b.bucket_month::date;
  END IF;

  RETURN jsonb_build_object(
    'authorized', TRUE,
    'days', days_clamped,
    'bucket', bucket_step,
    'total_properties', total_properties,
    'published_properties', published_properties,
    'pending_properties', pending_properties,
    'awaiting_publication', awaiting_publication,
    'properties_in_period', properties_in_period,
    'properties_prev_period', properties_prev_period,
    'published_in_period', published_in_period,
    'total_enquiries', total_enquiries,
    'open_enquiries', open_enquiries,
    'enquiries_in_period', enquiries_in_period,
    'enquiries_prev_period', enquiries_prev_period,
    'new_enquiries_followup', new_enquiries_followup,
    'visit_scheduled_count', visit_scheduled_count,
    'closed_enquiries_in_period', closed_enquiries_in_period,
    'pipeline', jsonb_build_object(
      'new', stage_new,
      'contacted', stage_contacted,
      'visit_scheduled', stage_visit_scheduled,
      'negotiating', stage_negotiating,
      'closed', stage_closed,
      'lost', stage_lost
    ),
    'active_deals', active_deals,
    'active_deals_value', active_deals_value,
    'deals_in_period', deals_in_period,
    'closed_deals_in_period', closed_deals_in_period,
    'commission_received_total', commission_received_total,
    'commission_earned_total', commission_earned_total,
    'commission_received_in_period', commission_received_in_period,
    'commission_earned_in_period', commission_earned_in_period,
    'commission_pending_total', commission_pending_total,
    'deals_awaiting_commission', deals_awaiting_commission,
    'team_count', team_count,
    'service_providers_count', service_providers_count,
    'series', series
  );
END;
$function$;

REVOKE ALL ON FUNCTION public.realty_agency_overview_metrics(INTEGER) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.realty_agency_overview_metrics(INTEGER) TO authenticated;

NOTIFY pgrst, 'reload schema';

NOTIFY pgrst, 'reload schema';
COMMIT;
