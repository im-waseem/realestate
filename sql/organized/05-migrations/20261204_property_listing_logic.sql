-- Add category-specific property details and conditional sale/RERA checks.
-- RERA applicability is recorded as reported by the agency; this does not certify legal compliance.
BEGIN;

ALTER TABLE public.properties
  ADD COLUMN IF NOT EXISTS transaction_type TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS property_category TEXT,
  ADD COLUMN IF NOT EXISTS khata_status TEXT NOT NULL DEFAULT 'not_checked',
  ADD COLUMN IF NOT EXISTS title_document_status TEXT NOT NULL DEFAULT 'not_provided',
  ADD COLUMN IF NOT EXISTS encumbrance_status TEXT NOT NULL DEFAULT 'not_provided',
  ADD COLUMN IF NOT EXISTS rera_status TEXT NOT NULL DEFAULT 'not_checked',
  ADD COLUMN IF NOT EXISTS rera_project_number TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS rera_exemption_reason TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS building_approval_status TEXT NOT NULL DEFAULT 'not_checked',
  ADD COLUMN IF NOT EXISTS survey_number TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS land_use TEXT NOT NULL DEFAULT 'unknown',
  ADD COLUMN IF NOT EXISTS land_conversion_status TEXT NOT NULL DEFAULT 'not_checked',
  ADD COLUMN IF NOT EXISTS permitted_use TEXT NOT NULL DEFAULT '';

UPDATE public.properties
SET property_category = CASE
  WHEN type IN ('Office', 'Shop', 'Showroom', 'Warehouse') THEN 'commercial'
  WHEN type = 'Plot' THEN 'land'
  ELSE 'residential'
END;

-- Existing sale listings without a transaction subtype are treated as resale so they remain editable.
UPDATE public.properties
SET transaction_type = 'resale'
WHERE intent = 'sale' AND COALESCE(transaction_type, '') = '';

CREATE OR REPLACE FUNCTION public.realty_set_property_listing_defaults()
RETURNS TRIGGER LANGUAGE plpgsql SET search_path = '' AS $function$
BEGIN
  IF NULLIF(btrim(COALESCE(NEW.property_category, '')), '') IS NULL THEN
    NEW.property_category := CASE
      WHEN NEW.type IN ('Office', 'Shop', 'Showroom', 'Warehouse') THEN 'commercial'
      WHEN NEW.type = 'Plot' THEN 'land'
      ELSE 'residential'
    END;
  ELSIF TG_OP = 'UPDATE' AND NEW.type IS DISTINCT FROM OLD.type AND NEW.property_category IS NOT DISTINCT FROM OLD.property_category THEN
    NEW.property_category := CASE
      WHEN NEW.type IN ('Office', 'Shop', 'Showroom', 'Warehouse') THEN 'commercial'
      WHEN NEW.type = 'Plot' THEN 'land'
      ELSE 'residential'
    END;
  END IF;
  IF NEW.intent = 'sale' AND NULLIF(btrim(COALESCE(NEW.transaction_type, '')), '') IS NULL THEN
    NEW.transaction_type := 'resale';
  END IF;
  RETURN NEW;
END
$function$;

DROP TRIGGER IF EXISTS properties_set_listing_defaults ON public.properties;
CREATE TRIGGER properties_set_listing_defaults
BEFORE INSERT OR UPDATE OF type, property_category, intent, transaction_type ON public.properties
FOR EACH ROW EXECUTE FUNCTION public.realty_set_property_listing_defaults();

ALTER TABLE public.properties ALTER COLUMN property_category SET NOT NULL;

ALTER TABLE public.properties
  DROP CONSTRAINT IF EXISTS properties_property_category_valid,
  DROP CONSTRAINT IF EXISTS properties_property_type_category_valid,
  DROP CONSTRAINT IF EXISTS properties_khata_status_valid,
  DROP CONSTRAINT IF EXISTS properties_title_document_status_valid,
  DROP CONSTRAINT IF EXISTS properties_encumbrance_status_valid,
  DROP CONSTRAINT IF EXISTS properties_rera_status_valid,
  DROP CONSTRAINT IF EXISTS properties_building_approval_status_valid,
  DROP CONSTRAINT IF EXISTS properties_land_use_valid,
  DROP CONSTRAINT IF EXISTS properties_land_conversion_status_valid,
  DROP CONSTRAINT IF EXISTS properties_rera_details_consistent,
  DROP CONSTRAINT IF EXISTS properties_new_booking_rera_required,
  DROP CONSTRAINT IF EXISTS properties_sale_type_required;

ALTER TABLE public.properties
  ADD CONSTRAINT properties_property_category_valid
    CHECK (property_category IN ('residential', 'commercial', 'land')),
  ADD CONSTRAINT properties_property_type_category_valid
    CHECK (
      (property_category = 'residential' AND type IN ('Apartment', 'Villa', 'Independent house', 'Builder floor', 'Penthouse', 'Studio', 'Farm house'))
      OR (property_category = 'commercial' AND type IN ('Office', 'Shop', 'Showroom', 'Warehouse'))
      OR (property_category = 'land' AND type = 'Plot')
    ),
  ADD CONSTRAINT properties_khata_status_valid
    CHECK (khata_status IN ('not_checked', 'a_khata', 'b_khata', 'e_khata', 'other', 'not_applicable')),
  ADD CONSTRAINT properties_title_document_status_valid
    CHECK (title_document_status IN ('not_provided', 'provided', 'reviewed', 'not_applicable')),
  ADD CONSTRAINT properties_encumbrance_status_valid
    CHECK (encumbrance_status IN ('not_provided', 'provided', 'reviewed', 'not_applicable')),
  ADD CONSTRAINT properties_rera_status_valid
    CHECK (rera_status IN ('not_checked', 'registered', 'claimed_exempt', 'not_applicable')),
  ADD CONSTRAINT properties_building_approval_status_valid
    CHECK (building_approval_status IN ('not_checked', 'not_provided', 'provided', 'reviewed', 'not_applicable')),
  ADD CONSTRAINT properties_land_use_valid
    CHECK (land_use IN ('unknown', 'residential', 'commercial', 'agricultural', 'industrial', 'mixed')),
  ADD CONSTRAINT properties_land_conversion_status_valid
    CHECK (land_conversion_status IN ('not_checked', 'converted', 'not_converted', 'not_applicable')),
  ADD CONSTRAINT properties_rera_details_consistent
    CHECK (
      (rera_status <> 'registered' OR length(btrim(rera_project_number)) > 0)
      AND (rera_status <> 'claimed_exempt' OR length(btrim(rera_exemption_reason)) > 0)
    ),
  ADD CONSTRAINT properties_new_booking_rera_required
    CHECK (intent <> 'sale' OR transaction_type <> 'new_booking' OR rera_status IN ('registered', 'claimed_exempt')),
  ADD CONSTRAINT properties_sale_type_required
    CHECK (intent <> 'sale' OR transaction_type IN ('resale', 'new_booking', 'auction'));

NOTIFY pgrst, 'reload schema';
COMMIT;
