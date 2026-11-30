-- Store each agency's business card palette and type style.
BEGIN;

ALTER TABLE public.agencies
  ADD COLUMN IF NOT EXISTS card_color TEXT NOT NULL DEFAULT '#173b30',
  ADD COLUMN IF NOT EXISTS card_accent TEXT NOT NULL DEFAULT '#b8d9bd',
  ADD COLUMN IF NOT EXISTS card_font TEXT NOT NULL DEFAULT 'modern';

DO $constraints$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = 'public.agencies'::regclass AND conname = 'agencies_business_card_style_valid') THEN
    ALTER TABLE public.agencies ADD CONSTRAINT agencies_business_card_style_valid CHECK (
      card_color ~ '^#[0-9A-Fa-f]{6}$'
      AND card_accent ~ '^#[0-9A-Fa-f]{6}$'
      AND card_font IN ('modern', 'elegant', 'classic')
    ) NOT VALID;
  END IF;
END;
$constraints$;

GRANT UPDATE (card_color, card_accent, card_font) ON TABLE public.agencies TO authenticated;

NOTIFY pgrst, 'reload schema';
COMMIT;
