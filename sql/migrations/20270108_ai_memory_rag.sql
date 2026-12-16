-- =============================================================================
-- NammaBhoomi Native AI Agent Platform — Phase 4 Persistent Memory & RAG
-- Additive multi-tenant schema for:
--   1. ai_agency_memory (agency info, instructions, FAQs, property knowledge,
--      communication preferences, approved policies)
--   2. ai_customer_memory (requirements, budget, preferred locations, property
--      type, language, recommendations, conversation summaries, pending follow-ups)
-- Compatible with both local PGlite tests and production Supabase PostgreSQL.
-- Vector embeddings + HNSW indexes live in 20270108b_ai_memory_pgvector.sql.
-- =============================================================================
BEGIN;

-- ---------------------------------------------------------------------------
-- 1. Extend cross-tenant ownership guard for Phase 4 memory tables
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
  source_conv_id_text TEXT := row_data->>'source_conversation_id';
  contact_id_text TEXT := row_data->>'whatsapp_contact_id';
  lead_id_text TEXT := row_data->>'lead_id';
  prop_id_text TEXT := row_data->>'property_id';
  ref_agency TEXT;
  conv_agent UUID;
  contact_lead_id TEXT;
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

  IF source_conv_id_text IS NOT NULL THEN
    SELECT agency_id INTO ref_agency FROM public.ai_conversations WHERE id = source_conv_id_text::UUID;
    IF ref_agency IS NULL OR ref_agency <> NEW.agency_id THEN
      RAISE EXCEPTION 'Source conversation does not belong to agency %', NEW.agency_id;
    END IF;
  END IF;

  IF contact_id_text IS NOT NULL THEN
    SELECT agency_id, linked_lead_id INTO ref_agency, contact_lead_id
      FROM public.whatsapp_contacts WHERE id = contact_id_text::UUID;
    IF ref_agency IS NULL OR ref_agency <> NEW.agency_id THEN
      RAISE EXCEPTION 'WhatsApp contact does not belong to agency %', NEW.agency_id;
    END IF;
    IF lead_id_text IS NOT NULL AND contact_lead_id IS NOT NULL AND contact_lead_id <> lead_id_text THEN
      RAISE EXCEPTION 'Customer memory cannot mix mismatched WhatsApp contact and CRM enquiry';
    END IF;
  END IF;

  IF lead_id_text IS NOT NULL THEN
    SELECT agency_id INTO ref_agency FROM public.leads WHERE id = lead_id_text;
    IF ref_agency IS NULL OR ref_agency <> NEW.agency_id THEN
      RAISE EXCEPTION 'CRM enquiry does not belong to agency %', NEW.agency_id;
    END IF;
  END IF;

  IF prop_id_text IS NOT NULL THEN
    SELECT agency_id INTO ref_agency FROM public.properties WHERE id = prop_id_text;
    IF ref_agency IS NULL OR ref_agency <> NEW.agency_id THEN
      RAISE EXCEPTION 'Property does not belong to agency %', NEW.agency_id;
    END IF;
  END IF;

  RETURN NEW;
END
$function$;

-- ---------------------------------------------------------------------------
-- 2. ai_agency_memory (agency-scoped knowledge base & policies)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.ai_agency_memory (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  agency_id TEXT NOT NULL REFERENCES public.agencies(id) ON DELETE RESTRICT,
  memory_type TEXT NOT NULL CHECK (
    memory_type IN (
      'agency_info',
      'business_instructions',
      'faq',
      'property_knowledge',
      'communication_preferences',
      'approved_policy'
    )
  ),
  title TEXT NOT NULL CHECK (length(btrim(title)) BETWEEN 2 AND 160),
  content TEXT NOT NULL CHECK (length(btrim(content)) BETWEEN 2 AND 12000),
  tags TEXT[] NOT NULL DEFAULT '{}'::text[],
  property_id TEXT REFERENCES public.properties(id) ON DELETE SET NULL,
  provenance TEXT NOT NULL DEFAULT 'manual' CHECK (
    provenance IN ('manual', 'agency_profile_sync', 'property_sync', 'imported')
  ),
  source_ref TEXT NOT NULL DEFAULT '' CHECK (length(source_ref) <= 160),
  confidence NUMERIC(4, 3) NOT NULL DEFAULT 1.000 CHECK (confidence >= 0 AND confidence <= 1),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  updated_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS ai_agency_memory_agency_type_idx
  ON public.ai_agency_memory (agency_id, memory_type, is_active, updated_at DESC);

CREATE UNIQUE INDEX IF NOT EXISTS ai_agency_memory_source_uidx
  ON public.ai_agency_memory (agency_id, source_ref)
  WHERE source_ref <> '';

CREATE INDEX IF NOT EXISTS ai_agency_memory_fts_idx
  ON public.ai_agency_memory
  USING GIN (to_tsvector('english', title || ' ' || content));

DROP TRIGGER IF EXISTS ai_agency_memory_updated_at ON public.ai_agency_memory;
CREATE TRIGGER ai_agency_memory_updated_at
  BEFORE UPDATE ON public.ai_agency_memory
  FOR EACH ROW EXECUTE FUNCTION public.realty_stamp_updated_at();

DROP TRIGGER IF EXISTS ai_agency_memory_agency_guard ON public.ai_agency_memory;
CREATE TRIGGER ai_agency_memory_agency_guard
  BEFORE INSERT OR UPDATE ON public.ai_agency_memory
  FOR EACH ROW EXECUTE FUNCTION public.realty_guard_ai_agency_ownership();

ALTER TABLE public.ai_agency_memory ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.ai_agency_memory FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.ai_agency_memory TO authenticated;
GRANT ALL ON TABLE public.ai_agency_memory TO service_role;

DROP POLICY IF EXISTS ai_agency_memory_read_workspace ON public.ai_agency_memory;
CREATE POLICY ai_agency_memory_read_workspace ON public.ai_agency_memory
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

DROP POLICY IF EXISTS ai_agency_memory_write_admin ON public.ai_agency_memory;
CREATE POLICY ai_agency_memory_write_admin ON public.ai_agency_memory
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
-- 3. ai_customer_memory (strictly scoped by agency_id AND customer identity)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.ai_customer_memory (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  agency_id TEXT NOT NULL REFERENCES public.agencies(id) ON DELETE RESTRICT,
  customer_key TEXT NOT NULL CHECK (length(btrim(customer_key)) BETWEEN 2 AND 160),
  whatsapp_contact_id UUID REFERENCES public.whatsapp_contacts(id) ON DELETE CASCADE,
  lead_id TEXT REFERENCES public.leads(id) ON DELETE CASCADE,
  memory_type TEXT NOT NULL CHECK (
    memory_type IN (
      'requirements',
      'budget',
      'preferred_locations',
      'property_type',
      'language',
      'recommendation',
      'conversation_summary',
      'pending_followup'
    )
  ),
  summary TEXT NOT NULL CHECK (length(btrim(summary)) BETWEEN 1 AND 4000),
  structured_value JSONB NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(structured_value) = 'object'),
  provenance TEXT NOT NULL DEFAULT 'conversation_extraction' CHECK (
    provenance IN ('conversation_extraction', 'manual', 'crm_sync', 'tool_execution')
  ),
  source_conversation_id UUID REFERENCES public.ai_conversations(id) ON DELETE SET NULL,
  confidence NUMERIC(4, 3) NOT NULL DEFAULT 0.850 CHECK (confidence >= 0 AND confidence <= 1),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  expires_at TIMESTAMPTZ,
  created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  updated_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS ai_customer_memory_agency_customer_idx
  ON public.ai_customer_memory (agency_id, customer_key, is_active, updated_at DESC);

CREATE INDEX IF NOT EXISTS ai_customer_memory_contact_idx
  ON public.ai_customer_memory (agency_id, whatsapp_contact_id)
  WHERE whatsapp_contact_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS ai_customer_memory_lead_idx
  ON public.ai_customer_memory (agency_id, lead_id)
  WHERE lead_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS ai_customer_memory_fts_idx
  ON public.ai_customer_memory
  USING GIN (to_tsvector('english', summary));

DROP TRIGGER IF EXISTS ai_customer_memory_updated_at ON public.ai_customer_memory;
CREATE TRIGGER ai_customer_memory_updated_at
  BEFORE UPDATE ON public.ai_customer_memory
  FOR EACH ROW EXECUTE FUNCTION public.realty_stamp_updated_at();

DROP TRIGGER IF EXISTS ai_customer_memory_agency_guard ON public.ai_customer_memory;
CREATE TRIGGER ai_customer_memory_agency_guard
  BEFORE INSERT OR UPDATE ON public.ai_customer_memory
  FOR EACH ROW EXECUTE FUNCTION public.realty_guard_ai_agency_ownership();

ALTER TABLE public.ai_customer_memory ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.ai_customer_memory FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.ai_customer_memory TO authenticated;
GRANT ALL ON TABLE public.ai_customer_memory TO service_role;

DROP POLICY IF EXISTS ai_customer_memory_read_workspace ON public.ai_customer_memory;
CREATE POLICY ai_customer_memory_read_workspace ON public.ai_customer_memory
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

DROP POLICY IF EXISTS ai_customer_memory_write_workspace ON public.ai_customer_memory;
CREATE POLICY ai_customer_memory_write_workspace ON public.ai_customer_memory
  FOR ALL TO authenticated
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

NOTIFY pgrst, 'reload schema';
COMMIT;
