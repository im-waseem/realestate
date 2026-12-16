-- =============================================================================
-- NammaBhoomi Native AI Agent Platform — Add OpenRouter provider support
-- Safe additive migration updating ai_providers.provider_key CHECK constraint
-- for existing databases that already ran 20270106_ai_platform_foundation.sql.
-- =============================================================================
BEGIN;

DO $$
DECLARE
  rec RECORD;
BEGIN
  FOR rec IN
    SELECT c.conname
    FROM pg_constraint c
    JOIN pg_class t ON c.conrelid = t.oid
    JOIN pg_namespace n ON t.relnamespace = n.oid
    WHERE n.nspname = 'public'
      AND t.relname = 'ai_providers'
      AND c.contype = 'c'
      AND pg_get_constraintdef(c.oid) LIKE '%provider_key%'
  LOOP
    EXECUTE format('ALTER TABLE public.ai_providers DROP CONSTRAINT %I', rec.conname);
  END LOOP;
END $$;

ALTER TABLE public.ai_providers
  ADD CONSTRAINT ai_providers_provider_key_check CHECK (
    provider_key IN ('openai', 'anthropic', 'gemini', 'openrouter', 'openai_compatible')
  );

NOTIFY pgrst, 'reload schema';
COMMIT;
