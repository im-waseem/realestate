-- Keep the customer catalog in sync with properties marked published.
BEGIN;

-- Previously published inventory was left hidden by the old manual visibility
-- flag. The workspace's published state is now the approval to list publicly.
UPDATE public.properties AS p
SET publicly_visible = TRUE,
    publicly_visible_at = COALESCE(p.publicly_visible_at, CURRENT_TIMESTAMP)
FROM public.agencies AS a
WHERE a.id = p.agency_id
  AND a.status IN ('approved', 'active')
  AND p.status = 'published'
  AND p.intent IN ('sale', 'rent', 'lease')
  AND p.publicly_visible = FALSE;

CREATE OR REPLACE FUNCTION public.realty_publish_active_property()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = ''
AS $function$
BEGIN
  IF NEW.status = 'published' AND NEW.intent IN ('sale', 'rent', 'lease') THEN
    NEW.publicly_visible := TRUE;
    NEW.publicly_visible_at := COALESCE(NEW.publicly_visible_at, CURRENT_TIMESTAMP);
  END IF;
  RETURN NEW;
END
$function$;

DROP TRIGGER IF EXISTS properties_publish_active_listing ON public.properties;
CREATE TRIGGER properties_publish_active_listing
  BEFORE INSERT OR UPDATE OF status, intent ON public.properties
  FOR EACH ROW EXECUTE FUNCTION public.realty_publish_active_property();

NOTIFY pgrst, 'reload schema';
COMMIT;
