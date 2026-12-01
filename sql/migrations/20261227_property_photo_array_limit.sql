-- Keep property photos as the JSON text array already used by the application,
-- and enforce the same 12-photo limit at the database boundary.
BEGIN;

ALTER TABLE public.properties
  DROP CONSTRAINT IF EXISTS properties_images_array_limit;

ALTER TABLE public.properties
  ADD CONSTRAINT properties_images_array_limit
  CHECK (
    CASE
      WHEN jsonb_typeof(images::jsonb) = 'array'
        THEN jsonb_array_length(images::jsonb) <= 12
      ELSE false
    END
  ) NOT VALID;

ALTER TABLE public.properties
  VALIDATE CONSTRAINT properties_images_array_limit;

NOTIFY pgrst, 'reload schema';
COMMIT;
