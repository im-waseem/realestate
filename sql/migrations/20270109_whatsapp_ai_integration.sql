-- =============================================================================
-- NammaBhoomi Native AI Agent Platform — Phase 5 WhatsApp AI Integration
-- Additive migration extending the existing single WhatsApp integration:
--   1. Adds last_inbound_at (24-hour window tracking) & ai_paused (pause/resume)
--      to public.whatsapp_contacts.
--   2. Extends whatsapp_job_queue.job_type to support 'send_ai_reply'.
-- =============================================================================
BEGIN;

ALTER TABLE public.whatsapp_contacts
  ADD COLUMN IF NOT EXISTS last_inbound_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS ai_paused BOOLEAN NOT NULL DEFAULT FALSE;

CREATE INDEX IF NOT EXISTS whatsapp_contacts_ai_window_idx
  ON public.whatsapp_contacts (agency_id, ai_paused, last_inbound_at DESC);

ALTER TABLE public.whatsapp_job_queue
  DROP CONSTRAINT IF EXISTS whatsapp_job_queue_job_type_check;

ALTER TABLE public.whatsapp_job_queue
  ADD CONSTRAINT whatsapp_job_queue_job_type_check CHECK (
    job_type IN ('send_campaign_message', 'process_webhook_event', 'sync_templates', 'send_ai_reply')
  );

NOTIFY pgrst, 'reload schema';
COMMIT;
