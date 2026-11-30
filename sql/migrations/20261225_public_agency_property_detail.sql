-- Extend agency property CRUD and expose a safe, complete customer detail card.
BEGIN;

ALTER TABLE public.properties
  ADD COLUMN IF NOT EXISTS postal_code TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS carpet_area DOUBLE PRECISION,
  ADD COLUMN IF NOT EXISTS super_built_up_area DOUBLE PRECISION,
  ADD COLUMN IF NOT EXISTS balconies INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS facing TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS transaction_type TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS possession_status TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS road_width_ft DOUBLE PRECISION,
  ADD COLUMN IF NOT EXISTS negotiable BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS nearby_places JSONB NOT NULL DEFAULT '[]'::jsonb;

DO $property_detail_constraints$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_catalog.pg_constraint WHERE conname = 'properties_postal_code_valid' AND conrelid = 'public.properties'::pg_catalog.regclass) THEN
    ALTER TABLE public.properties ADD CONSTRAINT properties_postal_code_valid CHECK (postal_code = '' OR postal_code ~ '^[1-9][0-9]{5}$');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_catalog.pg_constraint WHERE conname = 'properties_carpet_area_positive' AND conrelid = 'public.properties'::pg_catalog.regclass) THEN
    ALTER TABLE public.properties ADD CONSTRAINT properties_carpet_area_positive CHECK (carpet_area IS NULL OR carpet_area BETWEEN 1 AND 100000000);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_catalog.pg_constraint WHERE conname = 'properties_super_built_up_area_positive' AND conrelid = 'public.properties'::pg_catalog.regclass) THEN
    ALTER TABLE public.properties ADD CONSTRAINT properties_super_built_up_area_positive CHECK (super_built_up_area IS NULL OR super_built_up_area BETWEEN 1 AND 100000000);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_catalog.pg_constraint WHERE conname = 'properties_balconies_valid' AND conrelid = 'public.properties'::pg_catalog.regclass) THEN
    ALTER TABLE public.properties ADD CONSTRAINT properties_balconies_valid CHECK (balconies BETWEEN 0 AND 50);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_catalog.pg_constraint WHERE conname = 'properties_facing_valid' AND conrelid = 'public.properties'::pg_catalog.regclass) THEN
    ALTER TABLE public.properties ADD CONSTRAINT properties_facing_valid CHECK (facing IN ('', 'North', 'South', 'East', 'West', 'North-East', 'North-West', 'South-East', 'South-West'));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_catalog.pg_constraint WHERE conname = 'properties_transaction_type_valid' AND conrelid = 'public.properties'::pg_catalog.regclass) THEN
    ALTER TABLE public.properties ADD CONSTRAINT properties_transaction_type_valid CHECK (transaction_type IN ('', 'resale', 'new_booking', 'auction'));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_catalog.pg_constraint WHERE conname = 'properties_possession_status_valid' AND conrelid = 'public.properties'::pg_catalog.regclass) THEN
    ALTER TABLE public.properties ADD CONSTRAINT properties_possession_status_valid CHECK (possession_status IN ('', 'ready_to_move', 'under_construction', 'within_3_months', 'within_6_months', 'within_1_year'));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_catalog.pg_constraint WHERE conname = 'properties_road_width_valid' AND conrelid = 'public.properties'::pg_catalog.regclass) THEN
    ALTER TABLE public.properties ADD CONSTRAINT properties_road_width_valid CHECK (road_width_ft IS NULL OR road_width_ft BETWEEN 1 AND 1000);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_catalog.pg_constraint WHERE conname = 'properties_nearby_places_array' AND conrelid = 'public.properties'::pg_catalog.regclass) THEN
    ALTER TABLE public.properties ADD CONSTRAINT properties_nearby_places_array CHECK (jsonb_typeof(nearby_places) = 'array' AND jsonb_array_length(nearby_places) <= 50);
  END IF;
END;
$property_detail_constraints$;

CREATE OR REPLACE FUNCTION public.realty_public_agency_property_details(
  target_agency_id TEXT,
  target_property_id TEXT
) RETURNS TABLE (
  id TEXT, title TEXT, intent TEXT, type TEXT, price DOUBLE PRECISION, negotiable BOOLEAN,
  security_deposit DOUBLE PRECISION, maintenance_fee DOUBLE PRECISION, available_from DATE,
  beds INTEGER, baths INTEGER, area DOUBLE PRECISION,
  carpet_area DOUBLE PRECISION, super_built_up_area DOUBLE PRECISION,
  balconies INTEGER, facing TEXT, transaction_type TEXT, possession_status TEXT,
  road_width_ft DOUBLE PRECISION, postal_code TEXT,
  locality TEXT, city TEXT, description TEXT, amenities TEXT, images TEXT,
  floor_number INTEGER, total_floors INTEGER, car_parking INTEGER,
  two_wheeler_parking INTEGER, furnishing TEXT, age_years INTEGER,
  nearby_places JSONB, map_lat DOUBLE PRECISION, map_lng DOUBLE PRECISION,
  agency_name TEXT, agency_phone TEXT, agency_whatsapp TEXT
)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT p.id,p.title,p.intent,p.type,p.price,p.negotiable,p.security_deposit::double precision,p.maintenance_fee::double precision,p.available_from,p.beds,p.baths,p.area,
    p.carpet_area,p.super_built_up_area,p.balconies,p.facing,p.transaction_type,
    p.possession_status,p.road_width_ft,p.postal_code,p.locality,p.city,p.description,
    p.amenities,p.images,p.floor_number,p.total_floors,p.car_parking,
    p.two_wheeler_parking,p.furnishing,p.age_years,COALESCE(p.nearby_places,'[]'::jsonb),
    round(p.lat::numeric,3)::double precision,round(p.lng::numeric,3)::double precision,
    a.name,COALESCE(a.phone,''),COALESCE(a.whatsapp,'')
  FROM public.properties AS p
  JOIN public.agencies AS a ON a.id = p.agency_id
  WHERE p.id = target_property_id
    AND p.agency_id = target_agency_id
    AND p.status = 'published'
    AND p.intent IN ('sale','rent')
    AND a.status IN ('approved','active')
  LIMIT 1;
$$;

REVOKE ALL ON FUNCTION public.realty_public_agency_property_details(TEXT,TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.realty_public_agency_property_details(TEXT,TEXT) TO anon, authenticated;

CREATE OR REPLACE FUNCTION public.realty_public_photo_allowed(photo_name TEXT)
RETURNS BOOLEAN
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.uploads AS u
    JOIN public.properties AS p ON p.agency_id = u.agency_id
    JOIN public.agencies AS a ON a.id = p.agency_id
    WHERE u.name = photo_name
      AND p.status = 'published'
      AND p.intent IN ('sale', 'rent')
      AND a.status IN ('approved', 'active')
      AND p.images::jsonb ? ('/media/' || photo_name)
  ) OR EXISTS (
    SELECT 1
    FROM public.uploads AS u
    JOIN public.agencies AS a ON a.id = u.agency_id
    WHERE u.name = photo_name
      AND a.status IN ('approved', 'active')
      AND a.logo_url = '/media/' || photo_name
  );
$$;
REVOKE ALL ON FUNCTION public.realty_public_photo_allowed(TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.realty_public_photo_allowed(TEXT) TO anon, authenticated;

NOTIFY pgrst, 'reload schema';
COMMIT;
