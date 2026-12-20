-- =============================================================================
-- NammaBhoomi Multi-Provider WhatsApp Architecture (Phase 1)
-- Extends existing `whatsapp_connections` cleanly to support Meta Cloud API
-- plus Indian WhatsApp BSPs (Interakt in Phase 1; AiSensy, WATI, Gupshup,
-- MSG91, Gallabox prepared in capability registry for Phases 2-3).
-- Preserves single unified inbox, contacts, messages, templates, consents & RLS.
-- =============================================================================

BEGIN;

-- 1. Safely drop existing inline provider CHECK constraint and expand allowed providers
ALTER TABLE public.whatsapp_connections
  DROP CONSTRAINT IF EXISTS whatsapp_connections_provider_check;

DO $$
DECLARE
  rec RECORD;
BEGIN
  FOR rec IN
    SELECT con.conname
    FROM pg_constraint con
    JOIN pg_class rel ON rel.oid = con.conrelid
    JOIN pg_namespace nsp ON nsp.oid = rel.relnamespace
    WHERE nsp.nspname = 'public'
      AND rel.relname = 'whatsapp_connections'
      AND con.contype = 'c'
      AND con.conname NOT IN ('whatsapp_connections_provider_acct_len', 'whatsapp_connections_provider_cfg_obj')
      AND pg_get_constraintdef(con.oid) ~* '\yprovider\y'
  LOOP
    EXECUTE format('ALTER TABLE public.whatsapp_connections DROP CONSTRAINT IF EXISTS %I', rec.conname);
  END LOOP;
END $$;

ALTER TABLE public.whatsapp_connections
  ADD CONSTRAINT whatsapp_connections_provider_check CHECK (
    provider IN ('meta_cloud', 'interakt', 'aisensy', 'wati', 'gupshup', 'msg91', 'gallabox')
  );

-- 2. Add multi-provider metadata and encrypted webhook secret storage
ALTER TABLE public.whatsapp_connections
  ADD COLUMN IF NOT EXISTS connection_label TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS provider_account_id TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS encrypted_webhook_secret TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS webhook_secret_key_version TEXT NOT NULL DEFAULT 'v1',
  ADD COLUMN IF NOT EXISTS webhook_path_token TEXT,
  ADD COLUMN IF NOT EXISTS provider_config JSONB NOT NULL DEFAULT '{}'::jsonb;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'whatsapp_connections_label_len'
      AND conrelid = 'public.whatsapp_connections'::regclass
  ) THEN
    ALTER TABLE public.whatsapp_connections
      ADD CONSTRAINT whatsapp_connections_label_len CHECK (length(connection_label) <= 100);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'whatsapp_connections_provider_acct_len'
      AND conrelid = 'public.whatsapp_connections'::regclass
  ) THEN
    ALTER TABLE public.whatsapp_connections
      ADD CONSTRAINT whatsapp_connections_provider_acct_len CHECK (length(provider_account_id) <= 128);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'whatsapp_connections_wh_key_ver_len'
      AND conrelid = 'public.whatsapp_connections'::regclass
  ) THEN
    ALTER TABLE public.whatsapp_connections
      ADD CONSTRAINT whatsapp_connections_wh_key_ver_len CHECK (length(btrim(webhook_secret_key_version)) BETWEEN 1 AND 16);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'whatsapp_connections_provider_cfg_obj'
      AND conrelid = 'public.whatsapp_connections'::regclass
  ) THEN
    ALTER TABLE public.whatsapp_connections
      ADD CONSTRAINT whatsapp_connections_provider_cfg_obj CHECK (jsonb_typeof(provider_config) = 'object');
  END IF;
END $$;

CREATE UNIQUE INDEX IF NOT EXISTS whatsapp_connections_webhook_token_uidx
  ON public.whatsapp_connections (webhook_path_token)
  WHERE webhook_path_token IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS whatsapp_connections_active_display_phone_uidx
  ON public.whatsapp_connections (display_phone_number)
  WHERE connection_status <> 'disconnected' AND length(btrim(display_phone_number)) >= 8;

-- 3. Grant authenticated SELECT ONLY on non-secret columns
--    NEVER grant encrypted_access_token or encrypted_webhook_secret to authenticated!
GRANT SELECT (
  connection_label,
  provider_account_id,
  webhook_secret_key_version,
  webhook_path_token,
  provider_config
) ON TABLE public.whatsapp_connections TO authenticated;

NOTIFY pgrst, 'reload schema';

COMMIT;
