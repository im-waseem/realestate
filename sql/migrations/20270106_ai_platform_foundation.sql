-- =============================================================================
-- NammaBhoomi Native AI Agent Platform — Phase 2 Foundation
-- Additive multi-tenant schema for AI feature gating, encrypted provider
-- registry, approved model catalog, agency-isolated agent profiles, and
-- persistent runtime conversations/messages.
-- =============================================================================
BEGIN;

-- ---------------------------------------------------------------------------
-- 1. Platform-level AI kill switch & per-agency ai_agents feature flag
-- ---------------------------------------------------------------------------
INSERT INTO public.platform_settings (key, value)
VALUES ('ai_platform_enabled', '{"enabled": true}'::jsonb)
ON CONFLICT (key) DO NOTHING;

ALTER TABLE public.agencies DROP CONSTRAINT IF EXISTS agencies_features_shape;
DROP TRIGGER IF EXISTS agencies_guard_features ON public.agencies;

UPDATE public.agencies
SET features = jsonb_set(
  jsonb_set(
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
  ),
  '{ai_agents}',
  COALESCE(features->'ai_agents', 'false'::jsonb),
  TRUE
);

ALTER TABLE public.agencies
  ALTER COLUMN features SET DEFAULT '{"home_loans":false,"loans":false,"tools":false,"real_estate_guide":false,"whatsapp":false,"ai_agents":false}'::jsonb,
  ADD CONSTRAINT agencies_features_shape CHECK (
    jsonb_typeof(features) = 'object'
    AND jsonb_typeof(features->'home_loans') = 'boolean'
    AND jsonb_typeof(features->'loans') = 'boolean'
    AND jsonb_typeof(features->'tools') = 'boolean'
    AND jsonb_typeof(features->'real_estate_guide') = 'boolean'
    AND jsonb_typeof(features->'whatsapp') = 'boolean'
    AND jsonb_typeof(features->'ai_agents') = 'boolean'
    AND features - 'home_loans' - 'loans' - 'tools' - 'real_estate_guide' - 'whatsapp' - 'ai_agents' = '{}'::jsonb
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
      AND feature_key IN ('home_loans', 'loans', 'tools', 'real_estate_guide', 'whatsapp', 'ai_agents')
      AND (target_agency_id = (SELECT public.realty_current_agency_id()) OR public.realty_is_super_admin())
  ), FALSE)
$function$;

CREATE TRIGGER agencies_guard_features
  BEFORE UPDATE OF features ON public.agencies
  FOR EACH ROW EXECUTE FUNCTION public.realty_guard_agency_features();

CREATE OR REPLACE FUNCTION public.realty_ai_enabled(target_agency_id TEXT)
RETURNS BOOLEAN
LANGUAGE SQL
STABLE
SECURITY DEFINER
SET search_path = ''
AS $function$
  SELECT
    COALESCE((SELECT (ps.value->>'enabled')::BOOLEAN FROM public.platform_settings ps WHERE ps.key = 'ai_platform_enabled'), TRUE)
    AND EXISTS (
      SELECT 1
      FROM public.agencies a
      WHERE a.id = target_agency_id
        AND a.status = 'approved'
        AND COALESCE(a.is_active, TRUE) = TRUE
        AND COALESCE((a.features->>'ai_agents')::BOOLEAN, FALSE) = TRUE
    )
$function$;

REVOKE ALL ON FUNCTION public.realty_ai_enabled(TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.realty_ai_enabled(TEXT) TO authenticated, service_role;

-- ---------------------------------------------------------------------------
-- 2. ai_providers (server-side encrypted credentials, column-level SELECT)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.ai_providers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  provider_key TEXT NOT NULL UNIQUE CHECK (
    provider_key IN ('openai', 'anthropic', 'gemini', 'openrouter', 'openai_compatible')
  ),
  display_name TEXT NOT NULL CHECK (length(btrim(display_name)) BETWEEN 2 AND 100),
  base_url TEXT NOT NULL DEFAULT '' CHECK (length(base_url) <= 500),
  encrypted_api_key TEXT NOT NULL DEFAULT '',
  key_version TEXT NOT NULL DEFAULT 'v1' CHECK (length(btrim(key_version)) BETWEEN 1 AND 16),
  is_enabled BOOLEAN NOT NULL DEFAULT FALSE,
  config JSONB NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(config) = 'object'),
  created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  updated_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

DROP TRIGGER IF EXISTS ai_providers_updated_at ON public.ai_providers;
CREATE TRIGGER ai_providers_updated_at
  BEFORE UPDATE ON public.ai_providers
  FOR EACH ROW EXECUTE FUNCTION public.realty_stamp_updated_at();

ALTER TABLE public.ai_providers ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.ai_providers FROM PUBLIC, anon, authenticated;
-- Crucial: never expose encrypted_api_key to authenticated clients (including super_admin).
GRANT SELECT (
  id, provider_key, display_name, base_url, key_version, is_enabled,
  config, created_by, updated_by, created_at, updated_at
) ON TABLE public.ai_providers TO authenticated;
GRANT ALL ON TABLE public.ai_providers TO service_role;

DROP POLICY IF EXISTS ai_providers_read_authenticated ON public.ai_providers;
CREATE POLICY ai_providers_read_authenticated ON public.ai_providers
  FOR SELECT TO authenticated
  USING (
    public.realty_is_super_admin()
    OR (
      is_enabled = TRUE
      AND public.realty_current_role() IN ('agency_admin', 'agent')
    )
  );

-- ---------------------------------------------------------------------------
-- 3. ai_models (approved global model catalog)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.ai_models (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  provider_id UUID NOT NULL REFERENCES public.ai_providers(id) ON DELETE CASCADE,
  model_key TEXT NOT NULL CHECK (length(btrim(model_key)) BETWEEN 1 AND 120),
  display_name TEXT NOT NULL CHECK (length(btrim(display_name)) BETWEEN 1 AND 120),
  capabilities JSONB NOT NULL DEFAULT '{"tool_calling":true,"json_mode":true,"streaming":false}'::jsonb
    CHECK (jsonb_typeof(capabilities) = 'object'),
  context_window INTEGER NOT NULL DEFAULT 128000 CHECK (context_window > 0),
  max_output_tokens INTEGER NOT NULL DEFAULT 4096 CHECK (max_output_tokens > 0),
  input_cost_per_1m NUMERIC(12, 6) NOT NULL DEFAULT 0 CHECK (input_cost_per_1m >= 0),
  output_cost_per_1m NUMERIC(12, 6) NOT NULL DEFAULT 0 CHECK (output_cost_per_1m >= 0),
  credits_per_1k_tokens NUMERIC(10, 4) NOT NULL DEFAULT 1 CHECK (credits_per_1k_tokens >= 0),
  is_enabled BOOLEAN NOT NULL DEFAULT FALSE,
  is_default BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT ai_models_provider_model_uidx UNIQUE (provider_id, model_key)
);

CREATE UNIQUE INDEX IF NOT EXISTS ai_models_single_default_uidx
  ON public.ai_models (is_default)
  WHERE is_default = TRUE;

CREATE INDEX IF NOT EXISTS ai_models_provider_enabled_idx
  ON public.ai_models (provider_id, is_enabled);

DROP TRIGGER IF EXISTS ai_models_updated_at ON public.ai_models;
CREATE TRIGGER ai_models_updated_at
  BEFORE UPDATE ON public.ai_models
  FOR EACH ROW EXECUTE FUNCTION public.realty_stamp_updated_at();

ALTER TABLE public.ai_models ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.ai_models FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.ai_models TO authenticated;
GRANT INSERT, UPDATE, DELETE ON TABLE public.ai_models TO authenticated;
GRANT ALL ON TABLE public.ai_models TO service_role;

DROP POLICY IF EXISTS ai_models_read_authenticated ON public.ai_models;
CREATE POLICY ai_models_read_authenticated ON public.ai_models
  FOR SELECT TO authenticated
  USING (
    public.realty_is_super_admin()
    OR (
      is_enabled = TRUE
      AND EXISTS (
        SELECT 1 FROM public.ai_providers p
        WHERE p.id = provider_id AND p.is_enabled = TRUE
      )
      AND public.realty_current_role() IN ('agency_admin', 'agent')
    )
  );

DROP POLICY IF EXISTS ai_models_write_super_admin ON public.ai_models;
CREATE POLICY ai_models_write_super_admin ON public.ai_models
  FOR ALL TO authenticated
  USING (public.realty_is_super_admin())
  WITH CHECK (public.realty_is_super_admin());

-- ---------------------------------------------------------------------------
-- 4. ai_agents (agency-isolated agent profiles)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.ai_agents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  agency_id TEXT NOT NULL REFERENCES public.agencies(id) ON DELETE RESTRICT,
  name TEXT NOT NULL CHECK (length(btrim(name)) BETWEEN 2 AND 80),
  avatar TEXT NOT NULL DEFAULT 'compass' CHECK (length(btrim(avatar)) BETWEEN 1 AND 64),
  personality TEXT NOT NULL DEFAULT 'warm_professional' CHECK (length(btrim(personality)) BETWEEN 2 AND 80),
  system_instructions TEXT NOT NULL DEFAULT '' CHECK (length(system_instructions) <= 8000),
  language_preferences TEXT[] NOT NULL DEFAULT ARRAY['en']::text[],
  model_id UUID REFERENCES public.ai_models(id) ON DELETE SET NULL,
  channel_scope TEXT[] NOT NULL DEFAULT ARRAY['studio']::text[],
  memory_config JSONB NOT NULL DEFAULT '{"agency_memory_enabled":true,"customer_memory_enabled":true,"transcript_retention_enabled":false,"retention_days":30}'::jsonb
    CHECK (jsonb_typeof(memory_config) = 'object'),
  temperature NUMERIC(3, 2) NOT NULL DEFAULT 0.40 CHECK (temperature >= 0 AND temperature <= 2),
  max_tokens INTEGER NOT NULL DEFAULT 1024 CHECK (max_tokens BETWEEN 64 AND 16384),
  status TEXT NOT NULL DEFAULT 'paused' CHECK (status IN ('draft', 'active', 'paused', 'archived')),
  is_default_whatsapp BOOLEAN NOT NULL DEFAULT FALSE,
  created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  updated_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE UNIQUE INDEX IF NOT EXISTS ai_agents_default_whatsapp_uidx
  ON public.ai_agents (agency_id)
  WHERE is_default_whatsapp = TRUE AND status <> 'archived';

CREATE INDEX IF NOT EXISTS ai_agents_agency_status_idx
  ON public.ai_agents (agency_id, status, updated_at DESC);

DROP TRIGGER IF EXISTS ai_agents_updated_at ON public.ai_agents;
CREATE TRIGGER ai_agents_updated_at
  BEFORE UPDATE ON public.ai_agents
  FOR EACH ROW EXECUTE FUNCTION public.realty_stamp_updated_at();

ALTER TABLE public.ai_agents ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.ai_agents FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.ai_agents TO authenticated;
GRANT ALL ON TABLE public.ai_agents TO service_role;

DROP POLICY IF EXISTS ai_agents_read_workspace ON public.ai_agents;
CREATE POLICY ai_agents_read_workspace ON public.ai_agents
  FOR SELECT TO authenticated
  USING (
    public.realty_is_super_admin()
    OR (
      agency_id = (SELECT public.realty_current_agency_id())
      AND public.realty_current_role() IN ('agency_admin', 'agent')
      AND public.realty_agency_is_active(agency_id)
      AND public.realty_ai_enabled(agency_id)
    )
  );

DROP POLICY IF EXISTS ai_agents_write_admin ON public.ai_agents;
CREATE POLICY ai_agents_write_admin ON public.ai_agents
  FOR ALL TO authenticated
  USING (
    public.realty_is_super_admin()
    OR (
      agency_id = (SELECT public.realty_current_agency_id())
      AND public.realty_current_role() = 'agency_admin'
      AND public.realty_agency_is_active(agency_id)
      AND public.realty_ai_enabled(agency_id)
    )
  )
  WITH CHECK (
    public.realty_is_super_admin()
    OR (
      agency_id = (SELECT public.realty_current_agency_id())
      AND public.realty_current_role() = 'agency_admin'
      AND public.realty_agency_is_active(agency_id)
      AND public.realty_ai_enabled(agency_id)
    )
  );

-- ---------------------------------------------------------------------------
-- 5. ai_conversations & ai_messages (persistent agency-scoped runtime state)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.ai_conversations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  agency_id TEXT NOT NULL REFERENCES public.agencies(id) ON DELETE RESTRICT,
  agent_id UUID NOT NULL REFERENCES public.ai_agents(id) ON DELETE CASCADE,
  channel TEXT NOT NULL DEFAULT 'studio' CHECK (channel IN ('studio', 'whatsapp', 'routine')),
  whatsapp_contact_id UUID REFERENCES public.whatsapp_contacts(id) ON DELETE SET NULL,
  lead_id TEXT REFERENCES public.leads(id) ON DELETE SET NULL,
  started_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  title TEXT NOT NULL DEFAULT '' CHECK (length(title) <= 160),
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'paused_for_human', 'closed')),
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(metadata) = 'object'),
  last_message_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS ai_conversations_agency_idx
  ON public.ai_conversations (agency_id, channel, status, updated_at DESC);

CREATE INDEX IF NOT EXISTS ai_conversations_agent_idx
  ON public.ai_conversations (agent_id, updated_at DESC);

CREATE INDEX IF NOT EXISTS ai_conversations_contact_idx
  ON public.ai_conversations (agency_id, whatsapp_contact_id)
  WHERE whatsapp_contact_id IS NOT NULL;

DROP TRIGGER IF EXISTS ai_conversations_updated_at ON public.ai_conversations;
CREATE TRIGGER ai_conversations_updated_at
  BEFORE UPDATE ON public.ai_conversations
  FOR EACH ROW EXECUTE FUNCTION public.realty_stamp_updated_at();

ALTER TABLE public.ai_conversations ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.ai_conversations FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON TABLE public.ai_conversations TO authenticated;
GRANT ALL ON TABLE public.ai_conversations TO service_role;

DROP POLICY IF EXISTS ai_conversations_read_workspace ON public.ai_conversations;
CREATE POLICY ai_conversations_read_workspace ON public.ai_conversations
  FOR SELECT TO authenticated
  USING (
    public.realty_is_super_admin()
    OR (
      agency_id = (SELECT public.realty_current_agency_id())
      AND public.realty_current_role() IN ('agency_admin', 'agent')
      AND public.realty_agency_is_active(agency_id)
      AND public.realty_ai_enabled(agency_id)
    )
  );

DROP POLICY IF EXISTS ai_conversations_write_workspace ON public.ai_conversations;
CREATE POLICY ai_conversations_write_workspace ON public.ai_conversations
  FOR INSERT TO authenticated
  WITH CHECK (
    public.realty_is_super_admin()
    OR (
      agency_id = (SELECT public.realty_current_agency_id())
      AND public.realty_current_role() IN ('agency_admin', 'agent')
      AND public.realty_agency_is_active(agency_id)
      AND public.realty_ai_enabled(agency_id)
    )
  );

DROP POLICY IF EXISTS ai_conversations_update_workspace ON public.ai_conversations;
CREATE POLICY ai_conversations_update_workspace ON public.ai_conversations
  FOR UPDATE TO authenticated
  USING (
    public.realty_is_super_admin()
    OR (
      agency_id = (SELECT public.realty_current_agency_id())
      AND public.realty_current_role() IN ('agency_admin', 'agent')
      AND public.realty_agency_is_active(agency_id)
      AND public.realty_ai_enabled(agency_id)
    )
  )
  WITH CHECK (
    public.realty_is_super_admin()
    OR (
      agency_id = (SELECT public.realty_current_agency_id())
      AND public.realty_current_role() IN ('agency_admin', 'agent')
      AND public.realty_agency_is_active(agency_id)
      AND public.realty_ai_enabled(agency_id)
    )
  );

CREATE TABLE IF NOT EXISTS public.ai_messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  agency_id TEXT NOT NULL REFERENCES public.agencies(id) ON DELETE RESTRICT,
  conversation_id UUID NOT NULL REFERENCES public.ai_conversations(id) ON DELETE CASCADE,
  agent_id UUID NOT NULL REFERENCES public.ai_agents(id) ON DELETE CASCADE,
  role TEXT NOT NULL CHECK (role IN ('system', 'user', 'assistant', 'tool')),
  content TEXT NOT NULL DEFAULT '' CHECK (length(content) <= 32000),
  encrypted_content TEXT NOT NULL DEFAULT '',
  key_version TEXT NOT NULL DEFAULT '' CHECK (length(key_version) <= 16),
  is_encrypted BOOLEAN NOT NULL DEFAULT FALSE,
  model_key TEXT NOT NULL DEFAULT '' CHECK (length(model_key) <= 120),
  token_usage JSONB NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(token_usage) = 'object'),
  latency_ms INTEGER CHECK (latency_ms IS NULL OR latency_ms >= 0),
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(metadata) = 'object'),
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS ai_messages_conversation_idx
  ON public.ai_messages (conversation_id, created_at ASC);

CREATE INDEX IF NOT EXISTS ai_messages_agency_idx
  ON public.ai_messages (agency_id, created_at DESC);

ALTER TABLE public.ai_messages ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.ai_messages FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT ON TABLE public.ai_messages TO authenticated;
GRANT ALL ON TABLE public.ai_messages TO service_role;

DROP POLICY IF EXISTS ai_messages_read_workspace ON public.ai_messages;
CREATE POLICY ai_messages_read_workspace ON public.ai_messages
  FOR SELECT TO authenticated
  USING (
    public.realty_is_super_admin()
    OR (
      agency_id = (SELECT public.realty_current_agency_id())
      AND public.realty_current_role() IN ('agency_admin', 'agent')
      AND public.realty_agency_is_active(agency_id)
      AND public.realty_ai_enabled(agency_id)
    )
  );

DROP POLICY IF EXISTS ai_messages_insert_workspace ON public.ai_messages;
CREATE POLICY ai_messages_insert_workspace ON public.ai_messages
  FOR INSERT TO authenticated
  WITH CHECK (
    public.realty_is_super_admin()
    OR (
      agency_id = (SELECT public.realty_current_agency_id())
      AND public.realty_current_role() IN ('agency_admin', 'agent')
      AND public.realty_agency_is_active(agency_id)
      AND public.realty_ai_enabled(agency_id)
    )
  );

-- ---------------------------------------------------------------------------
-- 6. Cross-tenant ownership guard triggers (defense-in-depth for service_role)
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.realty_guard_ai_agency_ownership()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  row_data JSONB := to_jsonb(NEW);
  agent_id_text TEXT := row_data->>'agent_id';
  conv_id_text TEXT := row_data->>'conversation_id';
  contact_id_text TEXT := row_data->>'whatsapp_contact_id';
  lead_id_text TEXT := row_data->>'lead_id';
  ref_agency TEXT;
  conv_agent UUID;
BEGIN
  IF agent_id_text IS NOT NULL THEN
    SELECT agency_id INTO ref_agency FROM public.ai_agents WHERE id = agent_id_text::UUID;
    IF ref_agency IS NULL OR ref_agency <> NEW.agency_id THEN
      RAISE EXCEPTION 'AI agent does not belong to agency %', NEW.agency_id;
    END IF;
  END IF;

  IF conv_id_text IS NOT NULL THEN
    SELECT agency_id, agent_id INTO ref_agency, conv_agent
      FROM public.ai_conversations WHERE id = conv_id_text::UUID;
    IF ref_agency IS NULL OR ref_agency <> NEW.agency_id THEN
      RAISE EXCEPTION 'AI conversation does not belong to agency %', NEW.agency_id;
    END IF;
    IF agent_id_text IS NOT NULL AND conv_agent <> agent_id_text::UUID THEN
      RAISE EXCEPTION 'AI message agent does not match conversation agent';
    END IF;
  END IF;

  IF contact_id_text IS NOT NULL THEN
    SELECT agency_id INTO ref_agency FROM public.whatsapp_contacts WHERE id = contact_id_text::UUID;
    IF ref_agency IS NULL OR ref_agency <> NEW.agency_id THEN
      RAISE EXCEPTION 'WhatsApp contact does not belong to agency %', NEW.agency_id;
    END IF;
  END IF;

  IF lead_id_text IS NOT NULL THEN
    SELECT agency_id INTO ref_agency FROM public.leads WHERE id = lead_id_text;
    IF ref_agency IS NULL OR ref_agency <> NEW.agency_id THEN
      RAISE EXCEPTION 'CRM enquiry does not belong to agency %', NEW.agency_id;
    END IF;
  END IF;

  RETURN NEW;
END
$function$;

REVOKE ALL ON FUNCTION public.realty_guard_ai_agency_ownership() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS ai_conversations_agency_guard ON public.ai_conversations;
CREATE TRIGGER ai_conversations_agency_guard
  BEFORE INSERT OR UPDATE ON public.ai_conversations
  FOR EACH ROW EXECUTE FUNCTION public.realty_guard_ai_agency_ownership();

DROP TRIGGER IF EXISTS ai_messages_agency_guard ON public.ai_messages;
CREATE TRIGGER ai_messages_agency_guard
  BEFORE INSERT OR UPDATE ON public.ai_messages
  FOR EACH ROW EXECUTE FUNCTION public.realty_guard_ai_agency_ownership();

NOTIFY pgrst, 'reload schema';
COMMIT;
