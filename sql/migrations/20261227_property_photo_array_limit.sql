-- Keep property photos in the existing JSON text array and enforce a
-- five-photo maximum when that array is inserted or changed. Existing listings
-- with more than five photos are left intact until an editor updates them.
BEGIN;

CREATE OR REPLACE FUNCTION public.realty_enforce_property_photo_limit()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $function$
DECLARE
  photo_count INTEGER;
BEGIN
  IF COALESCE(jsonb_typeof(NEW.images::jsonb), '') <> 'array' THEN
    RAISE EXCEPTION 'Property photos must be stored as a JSON array.'
      USING ERRCODE = 'check_violation';
  END IF;

  photo_count := jsonb_array_length(NEW.images::jsonb);
  IF photo_count > 5 THEN
    RAISE EXCEPTION 'A property can have at most 5 photos.'
      USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END
$function$;

DROP TRIGGER IF EXISTS properties_photo_limit ON public.properties;
CREATE TRIGGER properties_photo_limit
  BEFORE INSERT OR UPDATE OF images ON public.properties
  FOR EACH ROW EXECUTE FUNCTION public.realty_enforce_property_photo_limit();

NOTIFY pgrst, 'reload schema';
COMMIT;
