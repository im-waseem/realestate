-- =============================================================================
-- NammaBhoomi Native AI Agent Platform — Phase 6 Routines, Approvals & Audit
-- Additive multi-tenant schema for:
--   1. ai_routines (event-based, scheduled, and recurring routines with timezone)
--   2. ai_routine_runs (execution history & retry tracking)
--   3. ai_approval_requests (human-in-the-loop approve / modify / reject workflows)
--   4. ai_job_queue + realty_claim_ai_jobs (FOR UPDATE SKIP LOCKED + 5m stale reclaim)
-- =============================================================================
BEGIN;

-- ---------------------------------------------------------------------------
-- 1. Extend cross-tenant ownership guard for Phase 6 tables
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
  routine_id_text TEXT := row_data->>'routine_id';
  routine_run_id_text TEXT := row_data->>'routine_run_id';
  approval_id_text TEXT := row_data->>'approval_request_id';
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
      RAISE EXCEPTION 'AI record agent does not match conversation agent';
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

  IF routine_id_text IS NOT NULL THEN
    SELECT agency_id INTO ref_agency FROM public.ai_routines WHERE id = routine_id_text::UUID;
    IF ref_agency IS NULL OR ref_agency <> NEW.agency_id THEN
      RAISE EXCEPTION 'AI routine does not belong to agency %', NEW.agency_id;
    END IF;
  END IF;

  IF routine_run_id_text IS NOT NULL THEN
    SELECT agency_id INTO ref_agency FROM public.ai_routine_runs WHERE id = routine_run_id_text::UUID;
    IF ref_agency IS NULL OR ref_agency <> NEW.agency_id THEN
      RAISE EXCEPTION 'AI routine run does not belong to agency %', NEW.agency_id;
    END IF;
  END IF;

  IF approval_id_text IS NOT NULL THEN
    SELECT agency_id INTO ref_agency FROM public.ai_approval_requests WHERE id = approval_id_text::UUID;
    IF ref_agency IS NULL OR ref_agency <> NEW.agency_id THEN
      RAISE EXCEPTION 'AI approval request does not belong to agency %', NEW.agency_id;
    END IF;
  END IF;

  RETURN NEW;
END
$function$;

-- ---------------------------------------------------------------------------
-- 2. ai_routines
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.ai_routines (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  agency_id TEXT NOT NULL REFERENCES public.agencies(id) ON DELETE RESTRICT,
  agent_id UUID NOT NULL REFERENCES public.ai_agents(id) ON DELETE RESTRICT,
  routine_key TEXT NOT NULL DEFAULT '' CHECK (length(routine_key) <= 64),
  name TEXT NOT NULL CHECK (length(btrim(name)) BETWEEN 2 AND 120),
  description TEXT NOT NULL DEFAULT '' CHECK (length(description) <= 600),
  trigger_type TEXT NOT NULL CHECK (trigger_type IN ('event', 'scheduled', 'recurring')),
  event_name TEXT CHECK (
    event_name IS NULL OR event_name IN (
      'lead.created',
      'whatsapp.after_hours',
      'followup.due',
      'lead.inactive',
      'site_visit.upcoming',
      'agent.notify'
    )
  ),
  cron_expression TEXT CHECK (
    cron_expression IS NULL OR length(btrim(cron_expression)) BETWEEN 9 AND 64
  ),
  scheduled_at TIMESTAMPTZ,
  timezone TEXT NOT NULL DEFAULT 'Asia/Kolkata' CHECK (length(btrim(timezone)) BETWEEN 2 AND 64),
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'paused')),
  max_retries SMALLINT NOT NULL DEFAULT 3 CHECK (max_retries BETWEEN 0 AND 10),
  config JSONB NOT NULL DEFAULT '{}'::jsonb,
  last_run_at TIMESTAMPTZ,
  next_run_at TIMESTAMPTZ,
  failure_count INTEGER NOT NULL DEFAULT 0 CHECK (failure_count >= 0),
  created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  updated_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS ai_routines_agency_status_idx
  ON public.ai_routines (agency_id, status, trigger_type, next_run_at);

CREATE INDEX IF NOT EXISTS ai_routines_event_idx
  ON public.ai_routines (agency_id, event_name)
  WHERE status = 'active' AND trigger_type = 'event';

DROP TRIGGER IF EXISTS ai_routines_updated_at ON public.ai_routines;
CREATE TRIGGER ai_routines_updated_at
  BEFORE UPDATE ON public.ai_routines
  FOR EACH ROW EXECUTE FUNCTION public.realty_stamp_updated_at();

DROP TRIGGER IF EXISTS ai_routines_agency_guard ON public.ai_routines;
CREATE TRIGGER ai_routines_agency_guard
  BEFORE INSERT OR UPDATE ON public.ai_routines
  FOR EACH ROW EXECUTE FUNCTION public.realty_guard_ai_agency_ownership();

ALTER TABLE public.ai_routines ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.ai_routines FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.ai_routines TO authenticated;
GRANT ALL ON TABLE public.ai_routines TO service_role;

DROP POLICY IF EXISTS ai_routines_select_workspace ON public.ai_routines;
CREATE POLICY ai_routines_select_workspace ON public.ai_routines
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

DROP POLICY IF EXISTS ai_routines_manage_admin ON public.ai_routines;
CREATE POLICY ai_routines_manage_admin ON public.ai_routines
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
-- 3. ai_routine_runs
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.ai_routine_runs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  agency_id TEXT NOT NULL REFERENCES public.agencies(id) ON DELETE RESTRICT,
  routine_id UUID NOT NULL REFERENCES public.ai_routines(id) ON DELETE CASCADE,
  trigger_source TEXT NOT NULL CHECK (trigger_source IN ('event', 'schedule', 'manual', 'retry')),
  idempotency_key TEXT NOT NULL DEFAULT '' CHECK (length(idempotency_key) <= 160),
  status TEXT NOT NULL DEFAULT 'queued' CHECK (
    status IN ('queued', 'running', 'completed', 'failed', 'skipped')
  ),
  attempt SMALLINT NOT NULL DEFAULT 1 CHECK (attempt >= 1),
  target_entity_type TEXT NOT NULL DEFAULT '' CHECK (length(target_entity_type) <= 48),
  target_entity_id TEXT NOT NULL DEFAULT '' CHECK (length(target_entity_id) <= 128),
  summary TEXT NOT NULL DEFAULT '' CHECK (length(summary) <= 1000),
  error_message TEXT NOT NULL DEFAULT '' CHECK (length(error_message) <= 1000),
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  started_at TIMESTAMPTZ,
  completed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS ai_routine_runs_agency_created_idx
  ON public.ai_routine_runs (agency_id, created_at DESC);

CREATE INDEX IF NOT EXISTS ai_routine_runs_routine_idx
  ON public.ai_routine_runs (routine_id, created_at DESC);

CREATE UNIQUE INDEX IF NOT EXISTS ai_routine_runs_idempotency_uidx
  ON public.ai_routine_runs (agency_id, idempotency_key)
  WHERE idempotency_key <> '';

DROP TRIGGER IF EXISTS ai_routine_runs_agency_guard ON public.ai_routine_runs;
CREATE TRIGGER ai_routine_runs_agency_guard
  BEFORE INSERT OR UPDATE ON public.ai_routine_runs
  FOR EACH ROW EXECUTE FUNCTION public.realty_guard_ai_agency_ownership();

ALTER TABLE public.ai_routine_runs ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.ai_routine_runs FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.ai_routine_runs TO authenticated;
GRANT ALL ON TABLE public.ai_routine_runs TO service_role;

DROP POLICY IF EXISTS ai_routine_runs_select_workspace ON public.ai_routine_runs;
CREATE POLICY ai_routine_runs_select_workspace ON public.ai_routine_runs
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
-- 4. ai_approval_requests
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.ai_approval_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  agency_id TEXT NOT NULL REFERENCES public.agencies(id) ON DELETE RESTRICT,
  agent_id UUID NOT NULL REFERENCES public.ai_agents(id) ON DELETE RESTRICT,
  conversation_id UUID REFERENCES public.ai_conversations(id) ON DELETE SET NULL,
  routine_run_id UUID REFERENCES public.ai_routine_runs(id) ON DELETE SET NULL,
  tool_execution_id UUID REFERENCES public.ai_tool_executions(id) ON DELETE SET NULL,
  skill_key TEXT NOT NULL CHECK (length(btrim(skill_key)) BETWEEN 1 AND 80),
  action_category TEXT NOT NULL DEFAULT 'crm_record_change' CHECK (
    action_category IN (
      'sensitive_message',
      'booking_confirmation',
      'commercial_commitment',
      'discount',
      'crm_record_change'
    )
  ),
  title TEXT NOT NULL CHECK (length(btrim(title)) BETWEEN 2 AND 160),
  proposed_payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  modified_payload JSONB,
  rationale TEXT NOT NULL DEFAULT '' CHECK (length(rationale) <= 1000),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (
    status IN (
      'pending',
      'approved',
      'modified_and_approved',
      'rejected',
      'executed',
      'failed',
      'expired'
    )
  ),
  reviewed_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  review_notes TEXT NOT NULL DEFAULT '' CHECK (length(review_notes) <= 1000),
  reviewed_at TIMESTAMPTZ,
  executed_at TIMESTAMPTZ,
  execution_result JSONB NOT NULL DEFAULT '{}'::jsonb,
  expires_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS ai_approval_requests_agency_status_idx
  ON public.ai_approval_requests (agency_id, status, created_at DESC);

DROP TRIGGER IF EXISTS ai_approval_requests_updated_at ON public.ai_approval_requests;
CREATE TRIGGER ai_approval_requests_updated_at
  BEFORE UPDATE ON public.ai_approval_requests
  FOR EACH ROW EXECUTE FUNCTION public.realty_stamp_updated_at();

DROP TRIGGER IF EXISTS ai_approval_requests_agency_guard ON public.ai_approval_requests;
CREATE TRIGGER ai_approval_requests_agency_guard
  BEFORE INSERT OR UPDATE ON public.ai_approval_requests
  FOR EACH ROW EXECUTE FUNCTION public.realty_guard_ai_agency_ownership();

ALTER TABLE public.ai_approval_requests ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.ai_approval_requests FROM PUBLIC, anon, authenticated;
GRANT SELECT, UPDATE ON TABLE public.ai_approval_requests TO authenticated;
GRANT ALL ON TABLE public.ai_approval_requests TO service_role;

DROP POLICY IF EXISTS ai_approval_requests_select_workspace ON public.ai_approval_requests;
CREATE POLICY ai_approval_requests_select_workspace ON public.ai_approval_requests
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

DROP POLICY IF EXISTS ai_approval_requests_review_admin ON public.ai_approval_requests;
CREATE POLICY ai_approval_requests_review_admin ON public.ai_approval_requests
  FOR UPDATE TO authenticated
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
-- 5. ai_job_queue + realty_claim_ai_jobs
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.ai_job_queue (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  agency_id TEXT NOT NULL REFERENCES public.agencies(id) ON DELETE RESTRICT,
  routine_id UUID REFERENCES public.ai_routines(id) ON DELETE CASCADE,
  routine_run_id UUID REFERENCES public.ai_routine_runs(id) ON DELETE SET NULL,
  approval_request_id UUID REFERENCES public.ai_approval_requests(id) ON DELETE CASCADE,
  job_type TEXT NOT NULL CHECK (job_type IN ('run_routine', 'execute_approved_action')),
  idempotency_key TEXT NOT NULL DEFAULT '' CHECK (length(idempotency_key) <= 160),
  payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  status TEXT NOT NULL DEFAULT 'queued' CHECK (
    status IN ('queued', 'processing', 'completed', 'failed', 'dead_letter')
  ),
  attempts SMALLINT NOT NULL DEFAULT 0 CHECK (attempts >= 0),
  max_attempts SMALLINT NOT NULL DEFAULT 5 CHECK (max_attempts BETWEEN 1 AND 20),
  run_after TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  locked_at TIMESTAMPTZ,
  locked_by TEXT NOT NULL DEFAULT '' CHECK (length(locked_by) <= 100),
  last_error TEXT NOT NULL DEFAULT '' CHECK (length(last_error) <= 1000),
  completed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS ai_job_queue_claim_idx
  ON public.ai_job_queue (status, run_after, created_at);

CREATE INDEX IF NOT EXISTS ai_job_queue_agency_status_idx
  ON public.ai_job_queue (agency_id, status, created_at DESC);

CREATE UNIQUE INDEX IF NOT EXISTS ai_job_queue_idempotency_uidx
  ON public.ai_job_queue (agency_id, idempotency_key)
  WHERE idempotency_key <> '';

DROP TRIGGER IF EXISTS ai_job_queue_updated_at ON public.ai_job_queue;
CREATE TRIGGER ai_job_queue_updated_at
  BEFORE UPDATE ON public.ai_job_queue
  FOR EACH ROW EXECUTE FUNCTION public.realty_stamp_updated_at();

DROP TRIGGER IF EXISTS ai_job_queue_agency_guard ON public.ai_job_queue;
CREATE TRIGGER ai_job_queue_agency_guard
  BEFORE INSERT OR UPDATE ON public.ai_job_queue
  FOR EACH ROW EXECUTE FUNCTION public.realty_guard_ai_agency_ownership();

ALTER TABLE public.ai_job_queue ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.ai_job_queue FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.ai_job_queue TO authenticated;
GRANT ALL ON TABLE public.ai_job_queue TO service_role;

DROP POLICY IF EXISTS ai_job_queue_select_workspace ON public.ai_job_queue;
CREATE POLICY ai_job_queue_select_workspace ON public.ai_job_queue
  FOR SELECT TO authenticated
  USING (
    public.realty_is_super_admin()
    OR (
      agency_id = (SELECT public.realty_current_agency_id())
      AND public.realty_current_role() = 'agency_admin'
      AND public.realty_agency_is_active(agency_id)
      AND public.realty_ai_enabled(agency_id)
    )
  );

CREATE OR REPLACE FUNCTION public.realty_claim_ai_jobs(
  batch_size INTEGER DEFAULT 25,
  worker_id TEXT DEFAULT 'worker'
) RETURNS SETOF public.ai_job_queue
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
BEGIN
  RETURN QUERY
  WITH eligible AS (
    SELECT q.id
    FROM public.ai_job_queue AS q
    WHERE (
        (q.status IN ('queued', 'failed') AND q.run_after <= CURRENT_TIMESTAMP)
        OR (q.status = 'processing' AND q.locked_at < CURRENT_TIMESTAMP - INTERVAL '5 minutes')
      )
      AND q.attempts < q.max_attempts
      AND public.realty_ai_enabled(q.agency_id)
    ORDER BY q.run_after ASC, q.created_at ASC
    LIMIT LEAST(GREATEST(batch_size, 1), 100)
    FOR UPDATE OF q SKIP LOCKED
  )
  UPDATE public.ai_job_queue AS q
  SET status = 'processing',
      attempts = q.attempts + 1,
      locked_at = CURRENT_TIMESTAMP,
      locked_by = left(COALESCE(NULLIF(btrim(worker_id), ''), 'worker'), 100)
  FROM eligible
  WHERE q.id = eligible.id
  RETURNING q.*;
END
$function$;

REVOKE ALL ON FUNCTION public.realty_claim_ai_jobs(INTEGER, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.realty_claim_ai_jobs(INTEGER, TEXT) TO service_role;

NOTIFY pgrst, 'reload schema';
COMMIT;
