-- Multi-tenant WhatsApp Business Cloud API & Marketing Automation schema.
-- Additive migration: respects TEXT agency/property/lead IDs and UUID profile IDs.
-- Supports multiple WhatsApp connections per agency and a PostgreSQL-backed durable queue.
BEGIN;

-- ---------------------------------------------------------------------------
-- 1. Platform-level global settings & per-agency WhatsApp feature flag
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.platform_settings (
  key TEXT PRIMARY KEY,
  value JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

INSERT INTO public.platform_settings (key, value)
VALUES ('whatsapp_enabled', '{"enabled": true}'::jsonb)
ON CONFLICT (key) DO NOTHING;

ALTER TABLE public.platform_settings ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.platform_settings FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON TABLE public.platform_settings TO authenticated;
GRANT ALL ON TABLE public.platform_settings TO service_role;

DROP POLICY IF EXISTS platform_settings_read_authenticated ON public.platform_settings;
CREATE POLICY platform_settings_read_authenticated ON public.platform_settings
  FOR SELECT TO authenticated
  USING (TRUE);

DROP POLICY IF EXISTS platform_settings_write_super_admin ON public.platform_settings;
CREATE POLICY platform_settings_write_super_admin ON public.platform_settings
  FOR ALL TO authenticated
  USING (public.realty_is_super_admin())
  WITH CHECK (public.realty_is_super_admin());

ALTER TABLE public.agencies DROP CONSTRAINT IF EXISTS agencies_features_shape;
DROP TRIGGER IF EXISTS agencies_guard_features ON public.agencies;

UPDATE public.agencies
SET features = jsonb_set(
  jsonb_set(
    jsonb_set(
      jsonb_set(
        jsonb_set(
          COALESCE(features, '{}'::jsonb),
          '{home_loans}',
          COALESCE(features->'home_loans', 'false'::jsonb),
          TRUE
        ),
        '{loans}',
        COALESCE(features->'loans', 'false'::jsonb),
        TRUE
      ),
      '{tools}',
      COALESCE(features->'tools', 'false'::jsonb),
      TRUE
    ),
    '{real_estate_guide}',
    COALESCE(features->'real_estate_guide', 'false'::jsonb),
    TRUE
  ),
  '{whatsapp}',
  COALESCE(features->'whatsapp', 'false'::jsonb),
  TRUE
);

ALTER TABLE public.agencies
  ALTER COLUMN features SET DEFAULT '{"home_loans":false,"loans":false,"tools":false,"real_estate_guide":false,"whatsapp":false}'::jsonb,
  ADD CONSTRAINT agencies_features_shape CHECK (
    jsonb_typeof(features) = 'object'
    AND jsonb_typeof(features->'home_loans') = 'boolean'
    AND jsonb_typeof(features->'loans') = 'boolean'
    AND jsonb_typeof(features->'tools') = 'boolean'
    AND jsonb_typeof(features->'real_estate_guide') = 'boolean'
    AND jsonb_typeof(features->'whatsapp') = 'boolean'
    AND features - 'home_loans' - 'loans' - 'tools' - 'real_estate_guide' - 'whatsapp' = '{}'::jsonb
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
      AND feature_key IN ('home_loans', 'loans', 'tools', 'real_estate_guide', 'whatsapp')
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

CREATE TRIGGER agencies_guard_features
  BEFORE UPDATE OF features ON public.agencies
  FOR EACH ROW EXECUTE FUNCTION public.realty_guard_agency_features();

CREATE OR REPLACE FUNCTION public.realty_whatsapp_enabled(target_agency_id TEXT)
RETURNS BOOLEAN
LANGUAGE SQL
STABLE
SECURITY DEFINER
SET search_path = ''
AS $function$
  SELECT
    COALESCE((SELECT (ps.value->>'enabled')::BOOLEAN FROM public.platform_settings ps WHERE ps.key = 'whatsapp_enabled'), TRUE)
    AND EXISTS (
      SELECT 1
      FROM public.agencies a
      WHERE a.id = target_agency_id
        AND a.status = 'approved'
        AND COALESCE(a.is_active, TRUE) = TRUE
        AND COALESCE((a.features->>'whatsapp')::BOOLEAN, FALSE) = TRUE
    )
$function$;

REVOKE ALL ON FUNCTION public.realty_whatsapp_enabled(TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.realty_whatsapp_enabled(TEXT) TO authenticated, service_role;

-- Generic updated_at stamper for WhatsApp tables
CREATE OR REPLACE FUNCTION public.realty_stamp_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = ''
AS $function$
BEGIN
  NEW.updated_at = CURRENT_TIMESTAMP;
  RETURN NEW;
END
$function$;

-- ---------------------------------------------------------------------------
-- 2. whatsapp_connections (supports multiple connections per agency)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.whatsapp_connections (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  agency_id TEXT NOT NULL REFERENCES public.agencies(id) ON DELETE RESTRICT,
  provider TEXT NOT NULL DEFAULT 'meta_cloud' CHECK (provider IN ('meta_cloud')),
  is_primary BOOLEAN NOT NULL DEFAULT FALSE,
  meta_business_id TEXT NOT NULL DEFAULT '' CHECK (length(meta_business_id) <= 64),
  waba_id TEXT NOT NULL CHECK (length(btrim(waba_id)) BETWEEN 3 AND 64),
  phone_number_id TEXT NOT NULL CHECK (length(btrim(phone_number_id)) BETWEEN 3 AND 64),
  display_phone_number TEXT NOT NULL DEFAULT '' CHECK (length(display_phone_number) <= 40),
  verified_name TEXT NOT NULL DEFAULT '' CHECK (length(verified_name) <= 150),
  encrypted_access_token TEXT NOT NULL DEFAULT '',
  token_key_version TEXT NOT NULL DEFAULT 'v1' CHECK (length(btrim(token_key_version)) BETWEEN 1 AND 16),
  token_expires_at TIMESTAMPTZ,
  connection_status TEXT NOT NULL DEFAULT 'pending' CHECK (
    connection_status IN ('pending', 'connected', 'permission_revoked', 'token_expired', 'disconnected', 'error')
  ),
  phone_number_status TEXT NOT NULL DEFAULT 'unknown' CHECK (length(phone_number_status) <= 40),
  quality_rating TEXT NOT NULL DEFAULT 'unknown' CHECK (length(quality_rating) <= 40),
  messaging_limit_tier TEXT NOT NULL DEFAULT '' CHECK (length(messaging_limit_tier) <= 64),
  webhook_subscribed BOOLEAN NOT NULL DEFAULT FALSE,
  last_sync_at TIMESTAMPTZ,
  last_error TEXT NOT NULL DEFAULT '' CHECK (length(last_error) <= 1000),
  connected_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  disconnected_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  disconnected_at TIMESTAMPTZ
);

-- Prevent duplicate active ownership of Meta WABA IDs and Phone Number IDs across agencies
CREATE UNIQUE INDEX IF NOT EXISTS whatsapp_connections_active_waba_uidx
  ON public.whatsapp_connections (waba_id)
  WHERE connection_status <> 'disconnected';

CREATE UNIQUE INDEX IF NOT EXISTS whatsapp_connections_active_phone_uidx
  ON public.whatsapp_connections (phone_number_id)
  WHERE connection_status <> 'disconnected';

CREATE UNIQUE INDEX IF NOT EXISTS whatsapp_connections_primary_agency_uidx
  ON public.whatsapp_connections (agency_id)
  WHERE is_primary = TRUE AND connection_status <> 'disconnected';

CREATE INDEX IF NOT EXISTS whatsapp_connections_agency_idx
  ON public.whatsapp_connections (agency_id, connection_status);

DROP TRIGGER IF EXISTS whatsapp_connections_updated_at ON public.whatsapp_connections;
CREATE TRIGGER whatsapp_connections_updated_at
  BEFORE UPDATE ON public.whatsapp_connections
  FOR EACH ROW EXECUTE FUNCTION public.realty_stamp_updated_at();

ALTER TABLE public.whatsapp_connections ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.whatsapp_connections FROM PUBLIC, anon, authenticated;
-- Crucial: omit encrypted_access_token from authenticated column-level SELECT grant
GRANT SELECT (
  id, agency_id, provider, is_primary, meta_business_id, waba_id, phone_number_id,
  display_phone_number, verified_name, token_key_version, token_expires_at,
  connection_status, phone_number_status, quality_rating, messaging_limit_tier,
  webhook_subscribed, last_sync_at, last_error, connected_by, disconnected_by,
  created_at, updated_at, disconnected_at
) ON TABLE public.whatsapp_connections TO authenticated;
GRANT ALL ON TABLE public.whatsapp_connections TO service_role;

DROP POLICY IF EXISTS whatsapp_connections_read_workspace ON public.whatsapp_connections;
CREATE POLICY whatsapp_connections_read_workspace ON public.whatsapp_connections
  FOR SELECT TO authenticated
  USING (
    public.realty_is_super_admin()
    OR (
      agency_id = (SELECT public.realty_current_agency_id())
      AND public.realty_current_role() IN ('agency_admin', 'agent')
      AND public.realty_agency_is_active(agency_id)
      AND public.realty_whatsapp_enabled(agency_id)
    )
  );

-- ---------------------------------------------------------------------------
-- 3. whatsapp_templates
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.whatsapp_templates (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  agency_id TEXT NOT NULL REFERENCES public.agencies(id) ON DELETE RESTRICT,
  connection_id UUID NOT NULL REFERENCES public.whatsapp_connections(id) ON DELETE CASCADE,
  meta_template_id TEXT NOT NULL DEFAULT '' CHECK (length(meta_template_id) <= 128),
  template_name TEXT NOT NULL CHECK (length(btrim(template_name)) BETWEEN 1 AND 512),
  category TEXT NOT NULL CHECK (category IN ('MARKETING', 'UTILITY', 'AUTHENTICATION')),
  language TEXT NOT NULL DEFAULT 'en' CHECK (length(btrim(language)) BETWEEN 2 AND 20),
  components JSONB NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(components) = 'array'),
  approval_status TEXT NOT NULL DEFAULT 'PENDING' CHECK (
    approval_status IN ('APPROVED', 'PENDING', 'REJECTED', 'PAUSED', 'DISABLED', 'IN_APPEAL', 'LIMIT_EXCEEDED', 'DELETED')
  ),
  rejection_reason TEXT NOT NULL DEFAULT '' CHECK (length(rejection_reason) <= 1000),
  last_synced_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT whatsapp_templates_unique_per_conn UNIQUE (connection_id, template_name, language)
);

CREATE INDEX IF NOT EXISTS whatsapp_templates_agency_idx
  ON public.whatsapp_templates (agency_id, approval_status);
CREATE INDEX IF NOT EXISTS whatsapp_templates_connection_idx
  ON public.whatsapp_templates (connection_id);

DROP TRIGGER IF EXISTS whatsapp_templates_updated_at ON public.whatsapp_templates;
CREATE TRIGGER whatsapp_templates_updated_at
  BEFORE UPDATE ON public.whatsapp_templates
  FOR EACH ROW EXECUTE FUNCTION public.realty_stamp_updated_at();

ALTER TABLE public.whatsapp_templates ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.whatsapp_templates FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.whatsapp_templates TO authenticated;
GRANT ALL ON TABLE public.whatsapp_templates TO service_role;

DROP POLICY IF EXISTS whatsapp_templates_read_workspace ON public.whatsapp_templates;
CREATE POLICY whatsapp_templates_read_workspace ON public.whatsapp_templates
  FOR SELECT TO authenticated
  USING (
    public.realty_is_super_admin()
    OR (
      agency_id = (SELECT public.realty_current_agency_id())
      AND public.realty_current_role() IN ('agency_admin', 'agent')
      AND public.realty_whatsapp_enabled(agency_id)
    )
  );

DROP POLICY IF EXISTS whatsapp_templates_write_admin ON public.whatsapp_templates;
CREATE POLICY whatsapp_templates_write_admin ON public.whatsapp_templates
  FOR ALL TO authenticated
  USING (
    public.realty_is_super_admin()
    OR (
      agency_id = (SELECT public.realty_current_agency_id())
      AND public.realty_current_role() = 'agency_admin'
      AND public.realty_whatsapp_enabled(agency_id)
    )
  )
  WITH CHECK (
    public.realty_is_super_admin()
    OR (
      agency_id = (SELECT public.realty_current_agency_id())
      AND public.realty_current_role() = 'agency_admin'
      AND public.realty_whatsapp_enabled(agency_id)
    )
  );

-- ---------------------------------------------------------------------------
-- 4. whatsapp_contacts
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.whatsapp_contacts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  agency_id TEXT NOT NULL REFERENCES public.agencies(id) ON DELETE RESTRICT,
  phone_number TEXT NOT NULL CHECK (phone_number ~ '^\+[1-9][0-9]{7,14}$'),
  name TEXT NOT NULL DEFAULT '' CHECK (length(name) <= 150),
  source TEXT NOT NULL DEFAULT 'manual' CHECK (
    source IN ('manual', 'csv_import', 'enquiry', 'inbound_whatsapp', 'qr_catalog', 'other')
  ),
  tags TEXT[] NOT NULL DEFAULT '{}'::text[],
  customer_type TEXT NOT NULL DEFAULT 'buyer' CHECK (
    customer_type IN ('buyer', 'tenant', 'seller', 'landlord', 'investor', 'other')
  ),
  preferred_locations TEXT[] NOT NULL DEFAULT '{}'::text[],
  budget_min NUMERIC(15, 2) CHECK (budget_min IS NULL OR budget_min >= 0),
  budget_max NUMERIC(15, 2) CHECK (budget_max IS NULL OR budget_max >= 0),
  property_preferences JSONB NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(property_preferences) = 'object'),
  opted_out BOOLEAN NOT NULL DEFAULT FALSE,
  opted_out_at TIMESTAMPTZ,
  linked_lead_id TEXT REFERENCES public.leads(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT whatsapp_contacts_budget_range CHECK (budget_min IS NULL OR budget_max IS NULL OR budget_max >= budget_min),
  CONSTRAINT whatsapp_contacts_unique_agency_phone UNIQUE (agency_id, phone_number)
);

CREATE INDEX IF NOT EXISTS whatsapp_contacts_agency_idx
  ON public.whatsapp_contacts (agency_id, opted_out, customer_type);

DROP TRIGGER IF EXISTS whatsapp_contacts_updated_at ON public.whatsapp_contacts;
CREATE TRIGGER whatsapp_contacts_updated_at
  BEFORE UPDATE ON public.whatsapp_contacts
  FOR EACH ROW EXECUTE FUNCTION public.realty_stamp_updated_at();

ALTER TABLE public.whatsapp_contacts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.whatsapp_contacts FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.whatsapp_contacts TO authenticated;
GRANT ALL ON TABLE public.whatsapp_contacts TO service_role;

DROP POLICY IF EXISTS whatsapp_contacts_read_workspace ON public.whatsapp_contacts;
CREATE POLICY whatsapp_contacts_read_workspace ON public.whatsapp_contacts
  FOR SELECT TO authenticated
  USING (
    public.realty_is_super_admin()
    OR (
      agency_id = (SELECT public.realty_current_agency_id())
      AND public.realty_current_role() IN ('agency_admin', 'agent')
      AND public.realty_whatsapp_enabled(agency_id)
    )
  );

DROP POLICY IF EXISTS whatsapp_contacts_insert_workspace ON public.whatsapp_contacts;
CREATE POLICY whatsapp_contacts_insert_workspace ON public.whatsapp_contacts
  FOR INSERT TO authenticated
  WITH CHECK (
    public.realty_is_super_admin()
    OR (
      agency_id = (SELECT public.realty_current_agency_id())
      AND public.realty_current_role() IN ('agency_admin', 'agent')
      AND public.realty_whatsapp_enabled(agency_id)
    )
  );

DROP POLICY IF EXISTS whatsapp_contacts_update_workspace ON public.whatsapp_contacts;
CREATE POLICY whatsapp_contacts_update_workspace ON public.whatsapp_contacts
  FOR UPDATE TO authenticated
  USING (
    public.realty_is_super_admin()
    OR (
      agency_id = (SELECT public.realty_current_agency_id())
      AND public.realty_current_role() IN ('agency_admin', 'agent')
      AND public.realty_whatsapp_enabled(agency_id)
    )
  )
  WITH CHECK (
    public.realty_is_super_admin()
    OR (
      agency_id = (SELECT public.realty_current_agency_id())
      AND public.realty_current_role() IN ('agency_admin', 'agent')
      AND public.realty_whatsapp_enabled(agency_id)
    )
  );

DROP POLICY IF EXISTS whatsapp_contacts_delete_admin ON public.whatsapp_contacts;
CREATE POLICY whatsapp_contacts_delete_admin ON public.whatsapp_contacts
  FOR DELETE TO authenticated
  USING (
    public.realty_is_super_admin()
    OR (
      agency_id = (SELECT public.realty_current_agency_id())
      AND public.realty_current_role() = 'agency_admin'
      AND public.realty_whatsapp_enabled(agency_id)
    )
  );

-- ---------------------------------------------------------------------------
-- 5. whatsapp_contact_consents (auditable opt-in / opt-out ledger)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.whatsapp_contact_consents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  agency_id TEXT NOT NULL REFERENCES public.agencies(id) ON DELETE RESTRICT,
  contact_id UUID NOT NULL REFERENCES public.whatsapp_contacts(id) ON DELETE CASCADE,
  channel TEXT NOT NULL DEFAULT 'whatsapp' CHECK (channel IN ('whatsapp')),
  purpose TEXT NOT NULL CHECK (
    purpose IN ('property_marketing', 'new_property_alerts', 'appointment_notifications', 'service_updates')
  ),
  consent_status TEXT NOT NULL CHECK (consent_status IN ('granted', 'denied', 'revoked', 'pending')),
  consent_source TEXT NOT NULL CHECK (
    consent_source IN ('web_form', 'qr_intake', 'written_form', 'whatsapp_opt_in', 'whatsapp_stop', 'admin_recorded', 'other')
  ),
  consent_text_version TEXT NOT NULL DEFAULT 'v1' CHECK (length(consent_text_version) <= 40),
  consent_timestamp TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  revoked_at TIMESTAMPTZ,
  evidence_reference TEXT NOT NULL DEFAULT '' CHECK (length(evidence_reference) <= 500),
  recorded_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS whatsapp_contact_consents_lookup_idx
  ON public.whatsapp_contact_consents (agency_id, contact_id, purpose, created_at DESC);

ALTER TABLE public.whatsapp_contact_consents ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.whatsapp_contact_consents FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT ON TABLE public.whatsapp_contact_consents TO authenticated;
GRANT ALL ON TABLE public.whatsapp_contact_consents TO service_role;

DROP POLICY IF EXISTS whatsapp_contact_consents_read_workspace ON public.whatsapp_contact_consents;
CREATE POLICY whatsapp_contact_consents_read_workspace ON public.whatsapp_contact_consents
  FOR SELECT TO authenticated
  USING (
    public.realty_is_super_admin()
    OR (
      agency_id = (SELECT public.realty_current_agency_id())
      AND public.realty_current_role() IN ('agency_admin', 'agent')
      AND public.realty_whatsapp_enabled(agency_id)
    )
  );

DROP POLICY IF EXISTS whatsapp_contact_consents_insert_workspace ON public.whatsapp_contact_consents;
CREATE POLICY whatsapp_contact_consents_insert_workspace ON public.whatsapp_contact_consents
  FOR INSERT TO authenticated
  WITH CHECK (
    public.realty_is_super_admin()
    OR (
      agency_id = (SELECT public.realty_current_agency_id())
      AND public.realty_current_role() IN ('agency_admin', 'agent')
      AND public.realty_whatsapp_enabled(agency_id)
    )
  );

-- ---------------------------------------------------------------------------
-- 6. whatsapp_campaigns & whatsapp_campaign_recipients
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.whatsapp_campaigns (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  agency_id TEXT NOT NULL REFERENCES public.agencies(id) ON DELETE RESTRICT,
  connection_id UUID NOT NULL REFERENCES public.whatsapp_connections(id) ON DELETE RESTRICT,
  name TEXT NOT NULL CHECK (length(btrim(name)) BETWEEN 2 AND 150),
  campaign_type TEXT NOT NULL DEFAULT 'property_promotion' CHECK (
    campaign_type IN ('property_promotion', 'new_listing_alert', 'follow_up', 'announcement')
  ),
  selected_template_id UUID REFERENCES public.whatsapp_templates(id) ON DELETE RESTRICT,
  property_id TEXT REFERENCES public.properties(id) ON DELETE SET NULL,
  audience_configuration JSONB NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(audience_configuration) = 'object'),
  variable_mapping JSONB NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(variable_mapping) = 'object'),
  compliance_confirmed BOOLEAN NOT NULL DEFAULT FALSE,
  compliance_confirmed_at TIMESTAMPTZ,
  scheduled_at TIMESTAMPTZ,
  started_at TIMESTAMPTZ,
  completed_at TIMESTAMPTZ,
  campaign_status TEXT NOT NULL DEFAULT 'draft' CHECK (
    campaign_status IN ('draft', 'scheduled', 'queued', 'processing', 'paused', 'completed', 'cancelled', 'failed')
  ),
  created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS whatsapp_campaigns_agency_idx
  ON public.whatsapp_campaigns (agency_id, campaign_status, scheduled_at);
CREATE INDEX IF NOT EXISTS whatsapp_campaigns_connection_idx
  ON public.whatsapp_campaigns (connection_id);

DROP TRIGGER IF EXISTS whatsapp_campaigns_updated_at ON public.whatsapp_campaigns;
CREATE TRIGGER whatsapp_campaigns_updated_at
  BEFORE UPDATE ON public.whatsapp_campaigns
  FOR EACH ROW EXECUTE FUNCTION public.realty_stamp_updated_at();

ALTER TABLE public.whatsapp_campaigns ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.whatsapp_campaigns FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.whatsapp_campaigns TO authenticated;
GRANT ALL ON TABLE public.whatsapp_campaigns TO service_role;

DROP POLICY IF EXISTS whatsapp_campaigns_read_workspace ON public.whatsapp_campaigns;
CREATE POLICY whatsapp_campaigns_read_workspace ON public.whatsapp_campaigns
  FOR SELECT TO authenticated
  USING (
    public.realty_is_super_admin()
    OR (
      agency_id = (SELECT public.realty_current_agency_id())
      AND public.realty_current_role() IN ('agency_admin', 'agent')
      AND public.realty_whatsapp_enabled(agency_id)
    )
  );

DROP POLICY IF EXISTS whatsapp_campaigns_write_workspace ON public.whatsapp_campaigns;
CREATE POLICY whatsapp_campaigns_write_workspace ON public.whatsapp_campaigns
  FOR INSERT TO authenticated
  WITH CHECK (
    public.realty_is_super_admin()
    OR (
      agency_id = (SELECT public.realty_current_agency_id())
      AND public.realty_current_role() IN ('agency_admin', 'agent')
      AND public.realty_whatsapp_enabled(agency_id)
    )
  );

DROP POLICY IF EXISTS whatsapp_campaigns_update_workspace ON public.whatsapp_campaigns;
CREATE POLICY whatsapp_campaigns_update_workspace ON public.whatsapp_campaigns
  FOR UPDATE TO authenticated
  USING (
    public.realty_is_super_admin()
    OR (
      agency_id = (SELECT public.realty_current_agency_id())
      AND public.realty_current_role() IN ('agency_admin', 'agent')
      AND public.realty_whatsapp_enabled(agency_id)
    )
  )
  WITH CHECK (
    public.realty_is_super_admin()
    OR (
      agency_id = (SELECT public.realty_current_agency_id())
      AND public.realty_current_role() IN ('agency_admin', 'agent')
      AND public.realty_whatsapp_enabled(agency_id)
    )
  );

DROP POLICY IF EXISTS whatsapp_campaigns_delete_admin ON public.whatsapp_campaigns;
CREATE POLICY whatsapp_campaigns_delete_admin ON public.whatsapp_campaigns
  FOR DELETE TO authenticated
  USING (
    public.realty_is_super_admin()
    OR (
      agency_id = (SELECT public.realty_current_agency_id())
      AND public.realty_current_role() = 'agency_admin'
      AND public.realty_whatsapp_enabled(agency_id)
    )
  );

CREATE TABLE IF NOT EXISTS public.whatsapp_campaign_recipients (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  agency_id TEXT NOT NULL REFERENCES public.agencies(id) ON DELETE RESTRICT,
  campaign_id UUID NOT NULL REFERENCES public.whatsapp_campaigns(id) ON DELETE CASCADE,
  contact_id UUID NOT NULL REFERENCES public.whatsapp_contacts(id) ON DELETE RESTRICT,
  phone_number_snapshot TEXT NOT NULL CHECK (phone_number_snapshot ~ '^\+[1-9][0-9]{7,14}$'),
  recipient_status TEXT NOT NULL DEFAULT 'pending' CHECK (
    recipient_status IN ('pending', 'queued', 'sending', 'sent', 'delivered', 'read', 'failed', 'skipped', 'cancelled')
  ),
  idempotency_key TEXT NOT NULL UNIQUE,
  meta_message_id TEXT,
  error_code TEXT NOT NULL DEFAULT '' CHECK (length(error_code) <= 64),
  error_message TEXT NOT NULL DEFAULT '' CHECK (length(error_message) <= 1000),
  sent_at TIMESTAMPTZ,
  delivered_at TIMESTAMPTZ,
  read_at TIMESTAMPTZ,
  failed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT whatsapp_campaign_recipients_unique UNIQUE (campaign_id, contact_id)
);

CREATE UNIQUE INDEX IF NOT EXISTS whatsapp_campaign_recipients_meta_id_uidx
  ON public.whatsapp_campaign_recipients (meta_message_id)
  WHERE meta_message_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS whatsapp_campaign_recipients_campaign_idx
  ON public.whatsapp_campaign_recipients (agency_id, campaign_id, recipient_status);

DROP TRIGGER IF EXISTS whatsapp_campaign_recipients_updated_at ON public.whatsapp_campaign_recipients;
CREATE TRIGGER whatsapp_campaign_recipients_updated_at
  BEFORE UPDATE ON public.whatsapp_campaign_recipients
  FOR EACH ROW EXECUTE FUNCTION public.realty_stamp_updated_at();

ALTER TABLE public.whatsapp_campaign_recipients ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.whatsapp_campaign_recipients FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON TABLE public.whatsapp_campaign_recipients TO authenticated;
GRANT ALL ON TABLE public.whatsapp_campaign_recipients TO service_role;

DROP POLICY IF EXISTS whatsapp_campaign_recipients_read_workspace ON public.whatsapp_campaign_recipients;
CREATE POLICY whatsapp_campaign_recipients_read_workspace ON public.whatsapp_campaign_recipients
  FOR SELECT TO authenticated
  USING (
    public.realty_is_super_admin()
    OR (
      agency_id = (SELECT public.realty_current_agency_id())
      AND public.realty_current_role() IN ('agency_admin', 'agent')
      AND public.realty_whatsapp_enabled(agency_id)
    )
  );

DROP POLICY IF EXISTS whatsapp_campaign_recipients_insert_workspace ON public.whatsapp_campaign_recipients;
CREATE POLICY whatsapp_campaign_recipients_insert_workspace ON public.whatsapp_campaign_recipients
  FOR INSERT TO authenticated
  WITH CHECK (
    public.realty_is_super_admin()
    OR (
      agency_id = (SELECT public.realty_current_agency_id())
      AND public.realty_current_role() IN ('agency_admin', 'agent')
      AND public.realty_whatsapp_enabled(agency_id)
    )
  );

DROP POLICY IF EXISTS whatsapp_campaign_recipients_update_workspace ON public.whatsapp_campaign_recipients;
CREATE POLICY whatsapp_campaign_recipients_update_workspace ON public.whatsapp_campaign_recipients
  FOR UPDATE TO authenticated
  USING (
    public.realty_is_super_admin()
    OR (
      agency_id = (SELECT public.realty_current_agency_id())
      AND public.realty_current_role() IN ('agency_admin', 'agent')
      AND public.realty_whatsapp_enabled(agency_id)
    )
  )
  WITH CHECK (
    public.realty_is_super_admin()
    OR (
      agency_id = (SELECT public.realty_current_agency_id())
      AND public.realty_current_role() IN ('agency_admin', 'agent')
      AND public.realty_whatsapp_enabled(agency_id)
    )
  );

-- ---------------------------------------------------------------------------
-- 7. whatsapp_messages
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.whatsapp_messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  agency_id TEXT NOT NULL REFERENCES public.agencies(id) ON DELETE RESTRICT,
  connection_id UUID NOT NULL REFERENCES public.whatsapp_connections(id) ON DELETE RESTRICT,
  contact_id UUID REFERENCES public.whatsapp_contacts(id) ON DELETE SET NULL,
  campaign_id UUID REFERENCES public.whatsapp_campaigns(id) ON DELETE SET NULL,
  direction TEXT NOT NULL CHECK (direction IN ('outbound', 'inbound')),
  meta_message_id TEXT,
  message_type TEXT NOT NULL CHECK (
    message_type IN ('template', 'text', 'image', 'document', 'interactive', 'button', 'reaction', 'unknown')
  ),
  template_name TEXT NOT NULL DEFAULT '' CHECK (length(template_name) <= 512),
  content_metadata JSONB NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(content_metadata) = 'object'),
  delivery_status TEXT NOT NULL DEFAULT 'queued' CHECK (
    delivery_status IN ('queued', 'sent', 'delivered', 'read', 'failed', 'received')
  ),
  error_code TEXT NOT NULL DEFAULT '' CHECK (length(error_code) <= 64),
  error_message TEXT NOT NULL DEFAULT '' CHECK (length(error_message) <= 1000),
  sent_at TIMESTAMPTZ,
  delivered_at TIMESTAMPTZ,
  read_at TIMESTAMPTZ,
  failed_at TIMESTAMPTZ,
  received_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE UNIQUE INDEX IF NOT EXISTS whatsapp_messages_conn_meta_id_uidx
  ON public.whatsapp_messages (connection_id, meta_message_id)
  WHERE meta_message_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS whatsapp_messages_agency_idx
  ON public.whatsapp_messages (agency_id, created_at DESC);
CREATE INDEX IF NOT EXISTS whatsapp_messages_meta_id_idx
  ON public.whatsapp_messages (meta_message_id)
  WHERE meta_message_id IS NOT NULL;

ALTER TABLE public.whatsapp_messages ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.whatsapp_messages FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.whatsapp_messages TO authenticated;
GRANT ALL ON TABLE public.whatsapp_messages TO service_role;

DROP POLICY IF EXISTS whatsapp_messages_read_workspace ON public.whatsapp_messages;
CREATE POLICY whatsapp_messages_read_workspace ON public.whatsapp_messages
  FOR SELECT TO authenticated
  USING (
    public.realty_is_super_admin()
    OR (
      agency_id = (SELECT public.realty_current_agency_id())
      AND public.realty_current_role() IN ('agency_admin', 'agent')
      AND public.realty_whatsapp_enabled(agency_id)
    )
  );

-- ---------------------------------------------------------------------------
-- 8. whatsapp_webhook_events
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.whatsapp_webhook_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  dedup_key TEXT NOT NULL UNIQUE,
  agency_id TEXT REFERENCES public.agencies(id) ON DELETE SET NULL,
  connection_id UUID REFERENCES public.whatsapp_connections(id) ON DELETE SET NULL,
  phone_number_id TEXT NOT NULL DEFAULT '' CHECK (length(phone_number_id) <= 64),
  waba_id TEXT NOT NULL DEFAULT '' CHECK (length(waba_id) <= 64),
  event_type TEXT NOT NULL CHECK (length(btrim(event_type)) BETWEEN 1 AND 80),
  event_payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  processing_status TEXT NOT NULL DEFAULT 'pending' CHECK (
    processing_status IN ('pending', 'processing', 'processed', 'failed', 'ignored')
  ),
  retry_count INTEGER NOT NULL DEFAULT 0 CHECK (retry_count >= 0),
  error_message TEXT NOT NULL DEFAULT '' CHECK (length(error_message) <= 1000),
  received_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  processed_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS whatsapp_webhook_events_agency_idx
  ON public.whatsapp_webhook_events (agency_id, received_at DESC);
CREATE INDEX IF NOT EXISTS whatsapp_webhook_events_status_idx
  ON public.whatsapp_webhook_events (processing_status, received_at);

ALTER TABLE public.whatsapp_webhook_events ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.whatsapp_webhook_events FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.whatsapp_webhook_events TO authenticated;
GRANT ALL ON TABLE public.whatsapp_webhook_events TO service_role;

DROP POLICY IF EXISTS whatsapp_webhook_events_read_admin ON public.whatsapp_webhook_events;
CREATE POLICY whatsapp_webhook_events_read_admin ON public.whatsapp_webhook_events
  FOR SELECT TO authenticated
  USING (
    public.realty_is_super_admin()
    OR (
      agency_id IS NOT NULL
      AND agency_id = (SELECT public.realty_current_agency_id())
      AND public.realty_current_role() = 'agency_admin'
      AND public.realty_whatsapp_enabled(agency_id)
    )
  );

-- ---------------------------------------------------------------------------
-- 9. whatsapp_automation_rules
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.whatsapp_automation_rules (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  agency_id TEXT NOT NULL REFERENCES public.agencies(id) ON DELETE RESTRICT,
  connection_id UUID REFERENCES public.whatsapp_connections(id) ON DELETE SET NULL,
  rule_name TEXT NOT NULL CHECK (length(btrim(rule_name)) BETWEEN 2 AND 150),
  trigger_type TEXT NOT NULL CHECK (
    trigger_type IN (
      'new_enquiry_received',
      'new_property_published',
      'new_matching_property',
      'site_visit_scheduled',
      'site_visit_completed',
      'customer_opt_out',
      'customer_reply',
      'campaign_status_update'
    )
  ),
  rule_configuration JSONB NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(rule_configuration) = 'object'),
  action_type TEXT NOT NULL CHECK (
    action_type IN (
      'send_approved_template',
      'create_campaign_draft',
      'create_follow_up_task',
      'suppress_contact',
      'assign_inbox_reply',
      'notify_agency_admin'
    )
  ),
  action_configuration JSONB NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(action_configuration) = 'object'),
  enabled BOOLEAN NOT NULL DEFAULT FALSE,
  created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS whatsapp_automation_rules_agency_idx
  ON public.whatsapp_automation_rules (agency_id, trigger_type, enabled);

DROP TRIGGER IF EXISTS whatsapp_automation_rules_updated_at ON public.whatsapp_automation_rules;
CREATE TRIGGER whatsapp_automation_rules_updated_at
  BEFORE UPDATE ON public.whatsapp_automation_rules
  FOR EACH ROW EXECUTE FUNCTION public.realty_stamp_updated_at();

ALTER TABLE public.whatsapp_automation_rules ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.whatsapp_automation_rules FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.whatsapp_automation_rules TO authenticated;
GRANT ALL ON TABLE public.whatsapp_automation_rules TO service_role;

DROP POLICY IF EXISTS whatsapp_automation_rules_read_workspace ON public.whatsapp_automation_rules;
CREATE POLICY whatsapp_automation_rules_read_workspace ON public.whatsapp_automation_rules
  FOR SELECT TO authenticated
  USING (
    public.realty_is_super_admin()
    OR (
      agency_id = (SELECT public.realty_current_agency_id())
      AND public.realty_current_role() IN ('agency_admin', 'agent')
      AND public.realty_whatsapp_enabled(agency_id)
    )
  );

DROP POLICY IF EXISTS whatsapp_automation_rules_write_admin ON public.whatsapp_automation_rules;
CREATE POLICY whatsapp_automation_rules_write_admin ON public.whatsapp_automation_rules
  FOR ALL TO authenticated
  USING (
    public.realty_is_super_admin()
    OR (
      agency_id = (SELECT public.realty_current_agency_id())
      AND public.realty_current_role() = 'agency_admin'
      AND public.realty_whatsapp_enabled(agency_id)
    )
  )
  WITH CHECK (
    public.realty_is_super_admin()
    OR (
      agency_id = (SELECT public.realty_current_agency_id())
      AND public.realty_current_role() = 'agency_admin'
      AND public.realty_whatsapp_enabled(agency_id)
    )
  );

-- ---------------------------------------------------------------------------
-- 10. whatsapp_audit_logs & PostgreSQL durable queue (whatsapp_job_queue)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.whatsapp_audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  agency_id TEXT REFERENCES public.agencies(id) ON DELETE SET NULL,
  actor_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  actor_role TEXT NOT NULL DEFAULT '' CHECK (length(actor_role) <= 40),
  event_type TEXT NOT NULL CHECK (length(btrim(event_type)) BETWEEN 1 AND 80),
  entity_type TEXT NOT NULL DEFAULT '' CHECK (length(entity_type) <= 80),
  entity_id TEXT NOT NULL DEFAULT '' CHECK (length(entity_id) <= 128),
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(metadata) = 'object'),
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS whatsapp_audit_logs_agency_idx
  ON public.whatsapp_audit_logs (agency_id, created_at DESC);

ALTER TABLE public.whatsapp_audit_logs ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.whatsapp_audit_logs FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.whatsapp_audit_logs TO authenticated;
GRANT ALL ON TABLE public.whatsapp_audit_logs TO service_role;

DROP POLICY IF EXISTS whatsapp_audit_logs_read_admin ON public.whatsapp_audit_logs;
CREATE POLICY whatsapp_audit_logs_read_admin ON public.whatsapp_audit_logs
  FOR SELECT TO authenticated
  USING (
    public.realty_is_super_admin()
    OR (
      agency_id IS NOT NULL
      AND agency_id = (SELECT public.realty_current_agency_id())
      AND public.realty_current_role() = 'agency_admin'
    )
  );

CREATE TABLE IF NOT EXISTS public.whatsapp_job_queue (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  agency_id TEXT NOT NULL REFERENCES public.agencies(id) ON DELETE RESTRICT,
  connection_id UUID NOT NULL REFERENCES public.whatsapp_connections(id) ON DELETE CASCADE,
  campaign_id UUID REFERENCES public.whatsapp_campaigns(id) ON DELETE CASCADE,
  recipient_id UUID REFERENCES public.whatsapp_campaign_recipients(id) ON DELETE CASCADE,
  job_type TEXT NOT NULL CHECK (job_type IN ('send_campaign_message', 'process_webhook_event', 'sync_templates')),
  idempotency_key TEXT NOT NULL UNIQUE,
  payload JSONB NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(payload) = 'object'),
  status TEXT NOT NULL DEFAULT 'queued' CHECK (
    status IN ('queued', 'processing', 'completed', 'failed', 'dead_letter', 'cancelled')
  ),
  attempts INTEGER NOT NULL DEFAULT 0 CHECK (attempts >= 0),
  max_attempts INTEGER NOT NULL DEFAULT 5 CHECK (max_attempts BETWEEN 1 AND 20),
  run_after TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  locked_at TIMESTAMPTZ,
  locked_by TEXT NOT NULL DEFAULT '' CHECK (length(locked_by) <= 100),
  last_error TEXT NOT NULL DEFAULT '' CHECK (length(last_error) <= 1000),
  completed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS whatsapp_job_queue_claim_idx
  ON public.whatsapp_job_queue (status, run_after, connection_id);
CREATE INDEX IF NOT EXISTS whatsapp_job_queue_agency_idx
  ON public.whatsapp_job_queue (agency_id, status, campaign_id);

DROP TRIGGER IF EXISTS whatsapp_job_queue_updated_at ON public.whatsapp_job_queue;
CREATE TRIGGER whatsapp_job_queue_updated_at
  BEFORE UPDATE ON public.whatsapp_job_queue
  FOR EACH ROW EXECUTE FUNCTION public.realty_stamp_updated_at();

ALTER TABLE public.whatsapp_job_queue ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.whatsapp_job_queue FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.whatsapp_job_queue TO authenticated;
GRANT ALL ON TABLE public.whatsapp_job_queue TO service_role;

DROP POLICY IF EXISTS whatsapp_job_queue_read_admin ON public.whatsapp_job_queue;
CREATE POLICY whatsapp_job_queue_read_admin ON public.whatsapp_job_queue
  FOR SELECT TO authenticated
  USING (
    public.realty_is_super_admin()
    OR (
      agency_id = (SELECT public.realty_current_agency_id())
      AND public.realty_current_role() = 'agency_admin'
      AND public.realty_whatsapp_enabled(agency_id)
    )
  );

-- ---------------------------------------------------------------------------
-- 11. Cross-tenant foreign-key ownership guards (prevent mismatched agency_id)
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.realty_guard_whatsapp_agency_ownership()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  row_data JSONB := to_jsonb(NEW);
  conn_id_text TEXT := row_data->>'connection_id';
  contact_id_text TEXT := row_data->>'contact_id';
  tpl_id_text TEXT := row_data->>'selected_template_id';
  prop_id_text TEXT := row_data->>'property_id';
  camp_id_text TEXT := row_data->>'campaign_id';
  ref_agency TEXT;
BEGIN
  IF conn_id_text IS NOT NULL THEN
    SELECT agency_id INTO ref_agency FROM public.whatsapp_connections WHERE id = conn_id_text::UUID;
    IF ref_agency IS NULL OR ref_agency <> NEW.agency_id THEN
      RAISE EXCEPTION 'WhatsApp connection does not belong to agency %', NEW.agency_id;
    END IF;
  END IF;

  IF contact_id_text IS NOT NULL THEN
    SELECT agency_id INTO ref_agency FROM public.whatsapp_contacts WHERE id = contact_id_text::UUID;
    IF ref_agency IS NULL OR ref_agency <> NEW.agency_id THEN
      RAISE EXCEPTION 'WhatsApp contact does not belong to agency %', NEW.agency_id;
    END IF;
  END IF;

  IF tpl_id_text IS NOT NULL THEN
    SELECT agency_id INTO ref_agency FROM public.whatsapp_templates WHERE id = tpl_id_text::UUID;
    IF ref_agency IS NULL OR ref_agency <> NEW.agency_id THEN
      RAISE EXCEPTION 'WhatsApp template does not belong to agency %', NEW.agency_id;
    END IF;
  END IF;

  IF prop_id_text IS NOT NULL THEN
    SELECT agency_id INTO ref_agency FROM public.properties WHERE id = prop_id_text;
    IF ref_agency IS NULL OR ref_agency <> NEW.agency_id THEN
      RAISE EXCEPTION 'Property does not belong to agency %', NEW.agency_id;
    END IF;
  END IF;

  IF camp_id_text IS NOT NULL THEN
    SELECT agency_id INTO ref_agency FROM public.whatsapp_campaigns WHERE id = camp_id_text::UUID;
    IF ref_agency IS NULL OR ref_agency <> NEW.agency_id THEN
      RAISE EXCEPTION 'WhatsApp campaign does not belong to agency %', NEW.agency_id;
    END IF;
  END IF;

  RETURN NEW;
END
$function$;

REVOKE ALL ON FUNCTION public.realty_guard_whatsapp_agency_ownership() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS whatsapp_templates_agency_guard ON public.whatsapp_templates;
CREATE TRIGGER whatsapp_templates_agency_guard
  BEFORE INSERT OR UPDATE ON public.whatsapp_templates
  FOR EACH ROW EXECUTE FUNCTION public.realty_guard_whatsapp_agency_ownership();

DROP TRIGGER IF EXISTS whatsapp_contact_consents_agency_guard ON public.whatsapp_contact_consents;
CREATE TRIGGER whatsapp_contact_consents_agency_guard
  BEFORE INSERT OR UPDATE ON public.whatsapp_contact_consents
  FOR EACH ROW EXECUTE FUNCTION public.realty_guard_whatsapp_agency_ownership();

DROP TRIGGER IF EXISTS whatsapp_campaigns_agency_guard ON public.whatsapp_campaigns;
CREATE TRIGGER whatsapp_campaigns_agency_guard
  BEFORE INSERT OR UPDATE ON public.whatsapp_campaigns
  FOR EACH ROW EXECUTE FUNCTION public.realty_guard_whatsapp_agency_ownership();

DROP TRIGGER IF EXISTS whatsapp_campaign_recipients_agency_guard ON public.whatsapp_campaign_recipients;
CREATE TRIGGER whatsapp_campaign_recipients_agency_guard
  BEFORE INSERT OR UPDATE ON public.whatsapp_campaign_recipients
  FOR EACH ROW EXECUTE FUNCTION public.realty_guard_whatsapp_agency_ownership();

DROP TRIGGER IF EXISTS whatsapp_messages_agency_guard ON public.whatsapp_messages;
CREATE TRIGGER whatsapp_messages_agency_guard
  BEFORE INSERT OR UPDATE ON public.whatsapp_messages
  FOR EACH ROW EXECUTE FUNCTION public.realty_guard_whatsapp_agency_ownership();

DROP TRIGGER IF EXISTS whatsapp_automation_rules_agency_guard ON public.whatsapp_automation_rules;
CREATE TRIGGER whatsapp_automation_rules_agency_guard
  BEFORE INSERT OR UPDATE ON public.whatsapp_automation_rules
  FOR EACH ROW EXECUTE FUNCTION public.realty_guard_whatsapp_agency_ownership();

DROP TRIGGER IF EXISTS whatsapp_job_queue_agency_guard ON public.whatsapp_job_queue;
CREATE TRIGGER whatsapp_job_queue_agency_guard
  BEFORE INSERT OR UPDATE ON public.whatsapp_job_queue
  FOR EACH ROW EXECUTE FUNCTION public.realty_guard_whatsapp_agency_ownership();

-- ---------------------------------------------------------------------------
-- 12. PostgreSQL durable queue claim helper (SKIP LOCKED, fair per-connection cap)
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.realty_claim_whatsapp_jobs(
  batch_size INTEGER DEFAULT 10,
  worker_id TEXT DEFAULT 'worker',
  max_per_connection INTEGER DEFAULT 5
) RETURNS SETOF public.whatsapp_job_queue
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
BEGIN
  RETURN QUERY
  WITH active_inflight AS (
    SELECT j.connection_id, count(*) AS inflight_count
    FROM public.whatsapp_job_queue AS j
    WHERE j.status = 'processing'
    GROUP BY j.connection_id
  ),
  ranked_candidates AS (
    SELECT q.id, q.run_after, q.created_at,
      row_number() OVER (PARTITION BY q.connection_id ORDER BY q.run_after ASC, q.created_at ASC) AS conn_rank,
      COALESCE(ai.inflight_count, 0) AS current_inflight
    FROM public.whatsapp_job_queue AS q
    JOIN public.whatsapp_connections AS c ON c.id = q.connection_id
    LEFT JOIN active_inflight AS ai ON ai.connection_id = q.connection_id
    WHERE q.status IN ('queued', 'failed')
      AND q.run_after <= CURRENT_TIMESTAMP
      AND q.attempts < q.max_attempts
      AND c.connection_status = 'connected'
      AND public.realty_whatsapp_enabled(q.agency_id)
  ),
  eligible AS (
    SELECT q.id
    FROM public.whatsapp_job_queue AS q
    JOIN ranked_candidates AS rc ON rc.id = q.id
    WHERE rc.current_inflight + rc.conn_rank <= GREATEST(max_per_connection, 1)
      AND q.status IN ('queued', 'failed')
    ORDER BY rc.run_after ASC, rc.created_at ASC
    LIMIT LEAST(GREATEST(batch_size, 1), 100)
    FOR UPDATE OF q SKIP LOCKED
  )
  UPDATE public.whatsapp_job_queue AS q
  SET status = 'processing',
      attempts = q.attempts + 1,
      locked_at = CURRENT_TIMESTAMP,
      locked_by = left(COALESCE(NULLIF(btrim(worker_id), ''), 'worker'), 100)
  FROM eligible
  WHERE q.id = eligible.id
  RETURNING q.*;
END
$function$;

REVOKE ALL ON FUNCTION public.realty_claim_whatsapp_jobs(INTEGER, TEXT, INTEGER) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.realty_claim_whatsapp_jobs(INTEGER, TEXT, INTEGER) TO service_role;

NOTIFY pgrst, 'reload schema';
COMMIT;
