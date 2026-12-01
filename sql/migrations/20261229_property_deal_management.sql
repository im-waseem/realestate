-- Agency-scoped closed/open property deals and commission reporting.
BEGIN;

-- Reassert property editor fields for installations that missed earlier upgrades.
ALTER TABLE public.properties
  ADD COLUMN IF NOT EXISTS security_deposit NUMERIC(15,2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS maintenance_fee NUMERIC(15,2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS available_from DATE,
  ADD COLUMN IF NOT EXISTS carpet_area DOUBLE PRECISION,
  ADD COLUMN IF NOT EXISTS super_built_up_area DOUBLE PRECISION,
  ADD COLUMN IF NOT EXISTS balconies INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS facing TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS transaction_type TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS possession_status TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS road_width_ft DOUBLE PRECISION,
  ADD COLUMN IF NOT EXISTS negotiable BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS postal_code TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS nearby_places JSONB NOT NULL DEFAULT '[]'::jsonb;

ALTER TABLE public.properties
  ALTER COLUMN security_deposit SET DEFAULT 0,
  ALTER COLUMN maintenance_fee SET DEFAULT 0,
  ALTER COLUMN postal_code SET DEFAULT '';

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.properties TO authenticated;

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

-- Upgrade installations where an earlier version of this migration was applied.
ALTER TABLE public.property_deals
  ADD COLUMN IF NOT EXISTS commission_percent NUMERIC(7,4) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS payment_method TEXT NOT NULL DEFAULT 'cash';
UPDATE public.property_deals
SET commission_percent = CASE
  WHEN deal_value > 0 THEN LEAST(100, ROUND(commission_amount / deal_value * 100, 4))
  ELSE 0
END
WHERE commission_percent = 0 AND commission_amount > 0;
DO $block$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'property_deals_commission_percent_check') THEN
    ALTER TABLE public.property_deals ADD CONSTRAINT property_deals_commission_percent_check
      CHECK (commission_percent BETWEEN 0 AND 100);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'property_deals_payment_method_check') THEN
    ALTER TABLE public.property_deals ADD CONSTRAINT property_deals_payment_method_check
      CHECK (payment_method IN ('cash', 'upi', 'cheque', 'bank_transfer', 'other'));
  END IF;
END
$block$;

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

DROP TRIGGER IF EXISTS property_deals_update_timestamp ON public.property_deals;
CREATE OR REPLACE FUNCTION public.realty_stamp_property_deal_update()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = ''
AS $function$
BEGIN
  NEW.updated_at = CURRENT_TIMESTAMP;
  RETURN NEW;
END
$function$;
CREATE TRIGGER property_deals_update_timestamp
  BEFORE UPDATE ON public.property_deals
  FOR EACH ROW EXECUTE FUNCTION public.realty_stamp_property_deal_update();

-- Closed listings leave customer search and lose their attached photo URLs.
CREATE OR REPLACE FUNCTION public.realty_hide_closed_property()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = ''
AS $function$
BEGIN
  IF NEW.status IN ('sold', 'rented') THEN
    NEW.publicly_visible := FALSE;
    NEW.publicly_visible_by := NULL;
    NEW.publicly_visible_at := NULL;
    NEW.images := '[]';
  END IF;
  RETURN NEW;
END
$function$;
DROP TRIGGER IF EXISTS properties_hide_closed_listing ON public.properties;
CREATE TRIGGER properties_hide_closed_listing
  BEFORE INSERT OR UPDATE OF status ON public.properties
  FOR EACH ROW EXECUTE FUNCTION public.realty_hide_closed_property();

NOTIFY pgrst, 'reload schema';
COMMIT;
