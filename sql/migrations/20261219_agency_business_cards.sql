-- Add editable, agency-scoped business card copy for dashboard profile settings.
BEGIN;

ALTER TABLE public.agencies
  ADD COLUMN IF NOT EXISTS card_title TEXT NOT NULL DEFAULT '' CHECK (length(card_title) <= 80),
  ADD COLUMN IF NOT EXISTS card_tagline TEXT NOT NULL DEFAULT '' CHECK (length(card_tagline) <= 160);

GRANT UPDATE (card_title, card_tagline) ON TABLE public.agencies TO authenticated;

NOTIFY pgrst, 'reload schema';
COMMIT;
