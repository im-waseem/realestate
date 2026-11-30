-- Give every existing and future agency a stable, shareable public catalog URL.
BEGIN;

ALTER TABLE public.agencies
  ADD COLUMN IF NOT EXISTS public_catalog_slug TEXT NOT NULL DEFAULT '';

WITH bases AS (
  SELECT id,
    COALESCE(NULLIF(trim(BOTH '-' FROM regexp_replace(
      regexp_replace(lower(name), '\s+agency\s*$', '', 'i'), '[^a-z0-9]+', '-', 'g'
    )), ''), 'agency') AS base_slug
  FROM public.agencies
), ranked AS (
  SELECT id, base_slug, count(*) OVER (PARTITION BY base_slug) AS slug_count
  FROM bases
)
UPDATE public.agencies AS agency
SET public_catalog_slug = CASE
  WHEN ranked.slug_count > 1 THEN ranked.base_slug || '-' || left(regexp_replace(agency.id, '[^a-zA-Z0-9]', '', 'g'), 8)
  ELSE ranked.base_slug
END
FROM ranked
WHERE ranked.id = agency.id
  AND btrim(agency.public_catalog_slug) = '';

CREATE UNIQUE INDEX IF NOT EXISTS agencies_public_catalog_slug_key
  ON public.agencies (public_catalog_slug);

CREATE OR REPLACE FUNCTION public.realty_set_public_catalog_slug()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = ''
AS $function$
DECLARE
  base_slug TEXT;
  candidate TEXT;
  id_suffix TEXT;
BEGIN
  IF btrim(COALESCE(NEW.public_catalog_slug, '')) <> '' THEN
    RETURN NEW;
  END IF;

  base_slug := COALESCE(NULLIF(trim(BOTH '-' FROM regexp_replace(
    regexp_replace(lower(COALESCE(NEW.name, '')), '\s+agency\s*$', '', 'i'), '[^a-z0-9]+', '-', 'g'
  )), ''), 'agency');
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
CREATE TRIGGER agencies_public_catalog_slug_insert
  BEFORE INSERT ON public.agencies
  FOR EACH ROW EXECUTE FUNCTION public.realty_set_public_catalog_slug();

NOTIFY pgrst, 'reload schema';
COMMIT;
