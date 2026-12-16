-- =============================================================================
-- NammaBhoomi Native AI Agent Platform — Phase 4 Supabase pgvector Extension
-- Run in production Supabase SQL Editor after 20270108_ai_memory_rag.sql.
-- Enables semantic vector similarity search across agency and customer memory
-- while keeping strict agency_id and customer_key tenant isolation.
-- =============================================================================
BEGIN;

CREATE EXTENSION IF NOT EXISTS vector WITH SCHEMA extensions;

CREATE TABLE IF NOT EXISTS public.ai_memory_embeddings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  agency_id TEXT NOT NULL REFERENCES public.agencies(id) ON DELETE RESTRICT,
  memory_domain TEXT NOT NULL CHECK (memory_domain IN ('agency', 'customer')),
  memory_id UUID NOT NULL,
  customer_key TEXT NOT NULL DEFAULT '',
  embedding extensions.vector(1536) NOT NULL,
  model_key TEXT NOT NULL DEFAULT 'text-embedding-3-small',
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT ai_memory_embeddings_domain_id_uidx UNIQUE (memory_domain, memory_id)
);

CREATE INDEX IF NOT EXISTS ai_memory_embeddings_hnsw_idx
  ON public.ai_memory_embeddings
  USING hnsw (embedding extensions.vector_cosine_ops);

CREATE INDEX IF NOT EXISTS ai_memory_embeddings_agency_idx
  ON public.ai_memory_embeddings (agency_id, memory_domain, customer_key);

ALTER TABLE public.ai_memory_embeddings ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.ai_memory_embeddings FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.ai_memory_embeddings TO authenticated;
GRANT ALL ON TABLE public.ai_memory_embeddings TO service_role;

DROP POLICY IF EXISTS ai_memory_embeddings_read_workspace ON public.ai_memory_embeddings;
CREATE POLICY ai_memory_embeddings_read_workspace ON public.ai_memory_embeddings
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

CREATE OR REPLACE FUNCTION public.realty_match_ai_memory(
  target_agency_id TEXT,
  target_domain TEXT,
  query_embedding extensions.vector(1536),
  target_customer_key TEXT DEFAULT '',
  match_limit INTEGER DEFAULT 6
)
RETURNS TABLE (
  memory_id UUID,
  similarity DOUBLE PRECISION
)
LANGUAGE SQL
STABLE
SECURITY DEFINER
SET search_path = ''
AS $function$
  SELECT
    e.memory_id,
    1 - (e.embedding <=> query_embedding) AS similarity
  FROM public.ai_memory_embeddings AS e
  WHERE e.agency_id = target_agency_id
    AND e.memory_domain = target_domain
    AND (
      target_domain = 'agency'
      OR (target_customer_key <> '' AND e.customer_key = target_customer_key)
    )
  ORDER BY e.embedding <=> query_embedding
  LIMIT LEAST(GREATEST(match_limit, 1), 25)
$function$;

REVOKE ALL ON FUNCTION public.realty_match_ai_memory(TEXT, TEXT, extensions.vector, TEXT, INTEGER) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.realty_match_ai_memory(TEXT, TEXT, extensions.vector, TEXT, INTEGER) TO service_role;

NOTIFY pgrst, 'reload schema';
COMMIT;
