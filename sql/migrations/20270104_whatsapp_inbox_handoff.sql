-- =============================================================================
-- NammaBhoomi WhatsApp Inbox Foundation & Human Handoff (Phase E)
-- Additive migration extending whatsapp_contacts for agency-scoped agent
-- assignment and human handoff tracking.
-- =============================================================================

BEGIN;

ALTER TABLE public.whatsapp_contacts
  ADD COLUMN IF NOT EXISTS assigned_to UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS handoff_status TEXT NOT NULL DEFAULT 'none',
  ADD COLUMN IF NOT EXISTS handoff_requested_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS handoff_resolved_at TIMESTAMPTZ;

ALTER TABLE public.whatsapp_contacts
  DROP CONSTRAINT IF EXISTS whatsapp_contacts_handoff_status_check;

ALTER TABLE public.whatsapp_contacts
  ADD CONSTRAINT whatsapp_contacts_handoff_status_check CHECK (
    handoff_status IN ('none', 'needs_human', 'assigned', 'resolved')
  );

CREATE INDEX IF NOT EXISTS whatsapp_contacts_inbox_idx
  ON public.whatsapp_contacts (agency_id, handoff_status, assigned_to, updated_at DESC);

-- Prevent cross-agency profile assignment or cross-agency lead linking on whatsapp_contacts
CREATE OR REPLACE FUNCTION public.realty_guard_whatsapp_contact_links()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  assignee_agency TEXT;
  assignee_active BOOLEAN;
  assignee_role TEXT;
  lead_agency TEXT;
BEGIN
  IF NEW.assigned_to IS NOT NULL THEN
    SELECT agency_id, is_active, role
      INTO assignee_agency, assignee_active, assignee_role
      FROM public.profiles
      WHERE id = NEW.assigned_to;

    IF assignee_agency IS NULL
      OR assignee_agency <> NEW.agency_id
      OR COALESCE(assignee_active, FALSE) = FALSE
      OR assignee_role NOT IN ('agency_admin', 'agent') THEN
      RAISE EXCEPTION 'Assigned staff member does not belong to active agency %', NEW.agency_id;
    END IF;
  END IF;

  IF NEW.linked_lead_id IS NOT NULL THEN
    SELECT agency_id INTO lead_agency FROM public.leads WHERE id = NEW.linked_lead_id;
    IF lead_agency IS NULL OR lead_agency <> NEW.agency_id THEN
      RAISE EXCEPTION 'Linked CRM enquiry does not belong to agency %', NEW.agency_id;
    END IF;
  END IF;

  RETURN NEW;
END
$function$;

REVOKE ALL ON FUNCTION public.realty_guard_whatsapp_contact_links() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS whatsapp_contacts_links_guard ON public.whatsapp_contacts;
CREATE TRIGGER whatsapp_contacts_links_guard
  BEFORE INSERT OR UPDATE ON public.whatsapp_contacts
  FOR EACH ROW EXECUTE FUNCTION public.realty_guard_whatsapp_contact_links();

NOTIFY pgrst, 'reload schema';
COMMIT;
