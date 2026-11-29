-- Apply after 20261209_whatsapp_rental_sharing.sql.
-- Adds a platform-admin-controlled switch for the guide link in agency workspaces.
BEGIN;

ALTER TABLE public.agencies DROP CONSTRAINT IF EXISTS agencies_features_shape;
DROP TRIGGER IF EXISTS agencies_guard_features ON public.agencies;

UPDATE public.agencies
SET features = jsonb_set(
  COALESCE(features, '{}'::jsonb),
  '{real_estate_guide}',
  COALESCE(features->'real_estate_guide', 'false'::jsonb),
  TRUE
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

CREATE TRIGGER agencies_guard_features BEFORE UPDATE OF features ON public.agencies
FOR EACH ROW EXECUTE FUNCTION public.realty_guard_agency_features();

NOTIFY pgrst, 'reload schema';
COMMIT;
