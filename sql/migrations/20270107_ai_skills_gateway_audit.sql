-- =============================================================================
-- NammaBhoomi Native AI Agent Platform — Phase 3 Skills, Tool Gateway & Audit
-- Additive multi-tenant schema for versioned real estate skills registry,
-- per-agent skill grants, idempotent tool executions, and immutable audit log.
-- =============================================================================
BEGIN;

-- ---------------------------------------------------------------------------
-- 1. Extend cross-tenant ownership guard for Phase 3 tables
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
  IF NEW.agency_id IS NULL THEN
    RETURN NEW;
  END IF;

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

-- ---------------------------------------------------------------------------
-- 2. ai_skills (global versioned skill registry)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.ai_skills (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  skill_key TEXT NOT NULL UNIQUE CHECK (skill_key ~ '^[a-z][a-z0-9_]{1,63}$'),
  name TEXT NOT NULL CHECK (length(btrim(name)) BETWEEN 2 AND 100),
  description TEXT NOT NULL CHECK (length(btrim(description)) BETWEEN 5 AND 1000),
  version TEXT NOT NULL DEFAULT '1.0.0' CHECK (length(btrim(version)) BETWEEN 1 AND 32),
  input_schema JSONB NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(input_schema) = 'object'),
  output_schema JSONB NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(output_schema) = 'object'),
  required_permissions TEXT[] NOT NULL DEFAULT '{}'::text[],
  risk_level TEXT NOT NULL DEFAULT 'low' CHECK (risk_level IN ('low', 'medium', 'high')),
  requires_approval BOOLEAN NOT NULL DEFAULT FALSE,
  is_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

DROP TRIGGER IF EXISTS ai_skills_updated_at ON public.ai_skills;
CREATE TRIGGER ai_skills_updated_at
  BEFORE UPDATE ON public.ai_skills
  FOR EACH ROW EXECUTE FUNCTION public.realty_stamp_updated_at();

ALTER TABLE public.ai_skills ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.ai_skills FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.ai_skills TO authenticated;
GRANT ALL ON TABLE public.ai_skills TO service_role;

DROP POLICY IF EXISTS ai_skills_read_authenticated ON public.ai_skills;
CREATE POLICY ai_skills_read_authenticated ON public.ai_skills
  FOR SELECT TO authenticated
  USING (
    public.realty_is_super_admin()
    OR (
      is_enabled = TRUE
      AND public.realty_current_role() IN ('agency_admin', 'agent')
    )
  );

DROP POLICY IF EXISTS ai_skills_write_super_admin ON public.ai_skills;
CREATE POLICY ai_skills_write_super_admin ON public.ai_skills
  FOR ALL TO authenticated
  USING (public.realty_is_super_admin())
  WITH CHECK (public.realty_is_super_admin());

-- Seed initial 10 real estate skills
INSERT INTO public.ai_skills (
  skill_key, name, description, version, input_schema, output_schema,
  required_permissions, risk_level, requires_approval, is_enabled
)
VALUES
  (
    'lead_qualification',
    'Lead Qualification',
    'Evaluate buyer or tenant readiness, budget clarity, timeline, and missing qualifying questions.',
    '1.0.0',
    '{"type":"object","properties":{"lead_id":{"type":"string"},"message_text":{"type":"string"},"budget":{"type":"number"},"timeline_days":{"type":"number"}},"required":["message_text"]}'::jsonb,
    '{"type":"object","properties":{"tier":{"type":"string"},"score":{"type":"number"},"missing_fields":{"type":"array"},"recommended_questions":{"type":"array"}}}'::jsonb,
    ARRAY['leads:read']::text[],
    'low',
    FALSE,
    TRUE
  ),
  (
    'property_search',
    'Property Search',
    'Search agency property listings by intent, category, type, city, locality, price, and bedrooms.',
    '1.0.0',
    '{"type":"object","properties":{"query":{"type":"string"},"intent":{"type":"string"},"city":{"type":"string"},"locality":{"type":"string"},"max_price":{"type":"number"},"min_beds":{"type":"number"},"limit":{"type":"number"}}}'::jsonb,
    '{"type":"object","properties":{"matches":{"type":"array"},"total":{"type":"number"}}}'::jsonb,
    ARRAY['properties:read']::text[],
    'low',
    FALSE,
    TRUE
  ),
  (
    'property_matching',
    'Property Matching',
    'Score and rank agency properties against customer budget, location, and bedroom preferences.',
    '1.0.0',
    '{"type":"object","properties":{"intent":{"type":"string"},"city":{"type":"string"},"locality":{"type":"string"},"budget_max":{"type":"number"},"min_beds":{"type":"number"},"property_type":{"type":"string"},"limit":{"type":"number"}}}'::jsonb,
    '{"type":"object","properties":{"recommendations":{"type":"array"}}}'::jsonb,
    ARRAY['properties:read','leads:read']::text[],
    'low',
    FALSE,
    TRUE
  ),
  (
    'customer_requirement_extraction',
    'Customer Requirement Extraction',
    'Extract structured real estate requirements (intent, budget, localities, property type, bedrooms) from text.',
    '1.0.0',
    '{"type":"object","properties":{"text":{"type":"string"}},"required":["text"]}'::jsonb,
    '{"type":"object","properties":{"intent":{"type":"string"},"budget_max":{"type":"number"},"locations":{"type":"array"},"property_type":{"type":"string"},"bedrooms":{"type":"number"}}}'::jsonb,
    ARRAY['leads:read']::text[],
    'low',
    FALSE,
    TRUE
  ),
  (
    'enquiry_creation',
    'Enquiry Creation',
    'Create a new CRM customer enquiry for the active agency using validated contact and requirement details.',
    '1.0.0',
    '{"type":"object","properties":{"name":{"type":"string"},"phone":{"type":"string"},"email":{"type":"string"},"intent":{"type":"string"},"requirements":{"type":"string"},"property_id":{"type":"string"},"source":{"type":"string"}},"required":["name","phone","intent","requirements"]}'::jsonb,
    '{"type":"object","properties":{"lead_id":{"type":"string"},"status":{"type":"string"}}}'::jsonb,
    ARRAY['leads:write']::text[],
    'medium',
    FALSE,
    TRUE
  ),
  (
    'enquiry_updates',
    'Enquiry Updates',
    'Update stage, notes, requirements, or property link on an existing agency CRM enquiry.',
    '1.0.0',
    '{"type":"object","properties":{"lead_id":{"type":"string"},"status":{"type":"string"},"notes":{"type":"string"},"requirements":{"type":"string"},"property_id":{"type":"string"}},"required":["lead_id"]}'::jsonb,
    '{"type":"object","properties":{"lead_id":{"type":"string"},"status":{"type":"string"},"updated":{"type":"boolean"}}}'::jsonb,
    ARRAY['leads:write']::text[],
    'medium',
    FALSE,
    TRUE
  ),
  (
    'follow_up_generation',
    'Follow-up Generation',
    'Generate a polite, policy-compliant follow-up message draft and recommended timing for a lead.',
    '1.0.0',
    '{"type":"object","properties":{"customer_name":{"type":"string"},"intent":{"type":"string"},"stage":{"type":"string"},"context":{"type":"string"},"language":{"type":"string"}},"required":["customer_name"]}'::jsonb,
    '{"type":"object","properties":{"draft_message":{"type":"string"},"suggested_channel":{"type":"string"},"recommended_delay_hours":{"type":"number"}}}'::jsonb,
    ARRAY['leads:read','properties:read']::text[],
    'low',
    FALSE,
    TRUE
  ),
  (
    'site_visit_requests',
    'Site Visit Requests',
    'Propose and schedule a property site visit for a CRM enquiry (requires human approval before committing).',
    '1.0.0',
    '{"type":"object","properties":{"lead_id":{"type":"string"},"property_id":{"type":"string"},"preferred_date":{"type":"string"},"preferred_time":{"type":"string"},"notes":{"type":"string"}},"required":["lead_id","preferred_date"]}'::jsonb,
    '{"type":"object","properties":{"lead_id":{"type":"string"},"status":{"type":"string"},"scheduled_for":{"type":"string"}}}'::jsonb,
    ARRAY['leads:write','visits:schedule']::text[],
    'high',
    TRUE,
    TRUE
  ),
  (
    'conversation_summarization',
    'Conversation Summarization',
    'Summarize customer goals, preferences, objections, and next actions from a conversation transcript.',
    '1.0.0',
    '{"type":"object","properties":{"transcript":{"type":"string"}},"required":["transcript"]}'::jsonb,
    '{"type":"object","properties":{"summary":{"type":"string"},"key_points":{"type":"array"},"next_step":{"type":"string"}}}'::jsonb,
    ARRAY['conversations:read']::text[],
    'low',
    FALSE,
    TRUE
  ),
  (
    'lead_priority_assessment',
    'Lead Priority Assessment',
    'Assess lead urgency and priority tier based on stage, budget readiness, and engagement.',
    '1.0.0',
    '{"type":"object","properties":{"lead_id":{"type":"string"},"stage":{"type":"string"},"requirements":{"type":"string"},"has_budget":{"type":"boolean"},"requested_visit":{"type":"boolean"}},"required":["requirements"]}'::jsonb,
    '{"type":"object","properties":{"priority":{"type":"string"},"score":{"type":"number"},"rationale":{"type":"string"}}}'::jsonb,
    ARRAY['leads:read']::text[],
    'low',
    FALSE,
    TRUE
  )
ON CONFLICT (skill_key) DO NOTHING;

-- ---------------------------------------------------------------------------
-- 3. ai_agent_skills (per-agent skill grants & approval overrides)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.ai_agent_skills (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  agency_id TEXT NOT NULL REFERENCES public.agencies(id) ON DELETE RESTRICT,
  agent_id UUID NOT NULL REFERENCES public.ai_agents(id) ON DELETE CASCADE,
  skill_id UUID NOT NULL REFERENCES public.ai_skills(id) ON DELETE CASCADE,
  is_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  require_approval_override BOOLEAN,
  granted_permissions TEXT[] NOT NULL DEFAULT '{}'::text[],
  config JSONB NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(config) = 'object'),
  granted_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT ai_agent_skills_unique UNIQUE (agent_id, skill_id)
);

CREATE INDEX IF NOT EXISTS ai_agent_skills_agency_agent_idx
  ON public.ai_agent_skills (agency_id, agent_id, is_enabled);

DROP TRIGGER IF EXISTS ai_agent_skills_updated_at ON public.ai_agent_skills;
CREATE TRIGGER ai_agent_skills_updated_at
  BEFORE UPDATE ON public.ai_agent_skills
  FOR EACH ROW EXECUTE FUNCTION public.realty_stamp_updated_at();

DROP TRIGGER IF EXISTS ai_agent_skills_agency_guard ON public.ai_agent_skills;
CREATE TRIGGER ai_agent_skills_agency_guard
  BEFORE INSERT OR UPDATE ON public.ai_agent_skills
  FOR EACH ROW EXECUTE FUNCTION public.realty_guard_ai_agency_ownership();

ALTER TABLE public.ai_agent_skills ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.ai_agent_skills FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.ai_agent_skills TO authenticated;
GRANT ALL ON TABLE public.ai_agent_skills TO service_role;

DROP POLICY IF EXISTS ai_agent_skills_read_workspace ON public.ai_agent_skills;
CREATE POLICY ai_agent_skills_read_workspace ON public.ai_agent_skills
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

DROP POLICY IF EXISTS ai_agent_skills_write_admin ON public.ai_agent_skills;
CREATE POLICY ai_agent_skills_write_admin ON public.ai_agent_skills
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
-- 4. ai_tool_executions (idempotent tool invocation ledger)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.ai_tool_executions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  agency_id TEXT NOT NULL REFERENCES public.agencies(id) ON DELETE RESTRICT,
  agent_id UUID NOT NULL REFERENCES public.ai_agents(id) ON DELETE CASCADE,
  conversation_id UUID REFERENCES public.ai_conversations(id) ON DELETE SET NULL,
  skill_key TEXT NOT NULL CHECK (length(btrim(skill_key)) BETWEEN 2 AND 80),
  idempotency_key TEXT NOT NULL CHECK (length(btrim(idempotency_key)) BETWEEN 4 AND 160),
  status TEXT NOT NULL CHECK (status IN ('executed', 'approval_required', 'denied', 'failed')),
  arguments JSONB NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(arguments) = 'object'),
  result JSONB NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(result) = 'object'),
  error_message TEXT NOT NULL DEFAULT '' CHECK (length(error_message) <= 1000),
  latency_ms INTEGER CHECK (latency_ms IS NULL OR latency_ms >= 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT ai_tool_executions_agency_idempotency_uidx UNIQUE (agency_id, idempotency_key)
);

CREATE INDEX IF NOT EXISTS ai_tool_executions_agency_idx
  ON public.ai_tool_executions (agency_id, agent_id, created_at DESC);

DROP TRIGGER IF EXISTS ai_tool_executions_agency_guard ON public.ai_tool_executions;
CREATE TRIGGER ai_tool_executions_agency_guard
  BEFORE INSERT OR UPDATE ON public.ai_tool_executions
  FOR EACH ROW EXECUTE FUNCTION public.realty_guard_ai_agency_ownership();

ALTER TABLE public.ai_tool_executions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.ai_tool_executions FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.ai_tool_executions TO authenticated;
GRANT ALL ON TABLE public.ai_tool_executions TO service_role;

DROP POLICY IF EXISTS ai_tool_executions_read_workspace ON public.ai_tool_executions;
CREATE POLICY ai_tool_executions_read_workspace ON public.ai_tool_executions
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

-- ---------------------------------------------------------------------------
-- 5. ai_audit_events (immutable agency & platform audit trail)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.ai_audit_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  agency_id TEXT REFERENCES public.agencies(id) ON DELETE SET NULL,
  agent_id UUID REFERENCES public.ai_agents(id) ON DELETE SET NULL,
  actor_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  actor_role TEXT NOT NULL DEFAULT '' CHECK (length(actor_role) <= 40),
  event_type TEXT NOT NULL CHECK (length(btrim(event_type)) BETWEEN 1 AND 80),
  tool_name TEXT NOT NULL DEFAULT '' CHECK (length(tool_name) <= 80),
  decision TEXT NOT NULL DEFAULT '' CHECK (decision IN ('', 'allow', 'deny', 'approval_required', 'error')),
  entity_type TEXT NOT NULL DEFAULT '' CHECK (length(entity_type) <= 80),
  entity_id TEXT NOT NULL DEFAULT '' CHECK (length(entity_id) <= 128),
  idempotency_key TEXT NOT NULL DEFAULT '' CHECK (length(idempotency_key) <= 160),
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(metadata) = 'object'),
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS ai_audit_events_agency_idx
  ON public.ai_audit_events (agency_id, created_at DESC);

CREATE INDEX IF NOT EXISTS ai_audit_events_tool_idx
  ON public.ai_audit_events (tool_name, decision, created_at DESC);

DROP TRIGGER IF EXISTS ai_audit_events_agency_guard ON public.ai_audit_events;
CREATE TRIGGER ai_audit_events_agency_guard
  BEFORE INSERT OR UPDATE ON public.ai_audit_events
  FOR EACH ROW EXECUTE FUNCTION public.realty_guard_ai_agency_ownership();

ALTER TABLE public.ai_audit_events ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.ai_audit_events FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.ai_audit_events TO authenticated;
GRANT ALL ON TABLE public.ai_audit_events TO service_role;

DROP POLICY IF EXISTS ai_audit_events_read_admin ON public.ai_audit_events;
CREATE POLICY ai_audit_events_read_admin ON public.ai_audit_events
  FOR SELECT TO authenticated
  USING (
    public.realty_is_super_admin()
    OR (
      agency_id IS NOT NULL
      AND agency_id = (SELECT public.realty_current_agency_id())
      AND public.realty_current_role() = 'agency_admin'
    )
  );

NOTIFY pgrst, 'reload schema';
COMMIT;
