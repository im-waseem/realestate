-- =============================================================================
-- NammaBhoomi WhatsApp Production Hardening (Phase F)
-- 1. Reclaim stale 'processing' queue locks after 5 minutes if a worker crashes.
-- 2. Add operational lookup indexes for onboarding replay guards and inbox timelines.
-- =============================================================================

BEGIN;

CREATE INDEX IF NOT EXISTS whatsapp_audit_logs_entity_idx
  ON public.whatsapp_audit_logs (entity_type, entity_id, event_type);

CREATE INDEX IF NOT EXISTS whatsapp_messages_agency_contact_idx
  ON public.whatsapp_messages (agency_id, contact_id, created_at DESC);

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
      AND (j.locked_at IS NULL OR j.locked_at >= CURRENT_TIMESTAMP - INTERVAL '5 minutes')
    GROUP BY j.connection_id
  ),
  ranked_candidates AS (
    SELECT q.id, q.run_after, q.created_at,
      row_number() OVER (PARTITION BY q.connection_id ORDER BY q.run_after ASC, q.created_at ASC) AS conn_rank,
      COALESCE(ai.inflight_count, 0) AS current_inflight
    FROM public.whatsapp_job_queue AS q
    JOIN public.whatsapp_connections AS c ON c.id = q.connection_id
    LEFT JOIN active_inflight AS ai ON ai.connection_id = q.connection_id
    WHERE (
        (q.status IN ('queued', 'failed') AND q.run_after <= CURRENT_TIMESTAMP)
        OR (q.status = 'processing' AND q.locked_at < CURRENT_TIMESTAMP - INTERVAL '5 minutes')
      )
      AND q.attempts < q.max_attempts
      AND c.connection_status = 'connected'
      AND public.realty_whatsapp_enabled(q.agency_id)
  ),
  eligible AS (
    SELECT q.id
    FROM public.whatsapp_job_queue AS q
    JOIN ranked_candidates AS rc ON rc.id = q.id
    WHERE rc.current_inflight + rc.conn_rank <= GREATEST(max_per_connection, 1)
      AND (
        q.status IN ('queued', 'failed')
        OR (q.status = 'processing' AND q.locked_at < CURRENT_TIMESTAMP - INTERVAL '5 minutes')
      )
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
