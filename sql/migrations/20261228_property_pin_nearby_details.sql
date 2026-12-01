-- Persist PIN lookup and nearby-place results on each property for both
-- workspace edits and the public property-detail projection.
BEGIN;

ALTER TABLE public.properties
  ADD COLUMN IF NOT EXISTS postal_code TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS nearby_places JSONB NOT NULL DEFAULT '[]'::jsonb;

UPDATE public.properties SET postal_code = '' WHERE postal_code IS NULL;
UPDATE public.properties SET nearby_places = '[]'::jsonb WHERE nearby_places IS NULL;

ALTER TABLE public.properties
  ALTER COLUMN postal_code SET DEFAULT '',
  ALTER COLUMN postal_code SET NOT NULL,
  ALTER COLUMN nearby_places SET DEFAULT '[]'::jsonb,
  ALTER COLUMN nearby_places SET NOT NULL;

DO $property_pin_nearby_constraints$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_catalog.pg_constraint
    WHERE conname = 'properties_postal_code_valid'
      AND conrelid = 'public.properties'::pg_catalog.regclass
  ) THEN
    ALTER TABLE public.properties
      ADD CONSTRAINT properties_postal_code_valid
      CHECK (postal_code = '' OR postal_code ~ '^[1-9][0-9]{5}$');
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_catalog.pg_constraint
    WHERE conname = 'properties_nearby_places_array'
      AND conrelid = 'public.properties'::pg_catalog.regclass
  ) THEN
    ALTER TABLE public.properties
      ADD CONSTRAINT properties_nearby_places_array
      CHECK (
        jsonb_typeof(nearby_places) = 'array'
        AND jsonb_array_length(nearby_places) <= 50
      );
  END IF;
END
$property_pin_nearby_constraints$;

NOTIFY pgrst, 'reload schema';
COMMIT;
