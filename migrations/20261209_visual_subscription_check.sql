-- Non-destructive record of screenshot-only visual inspection.
-- A screenshot is not independent proof of a YouTube subscription.
ALTER TABLE keyfree_private.requests
  ADD COLUMN IF NOT EXISTS visual_check text NOT NULL DEFAULT 'unavailable';
ALTER TABLE keyfree_private.requests
  ADD COLUMN IF NOT EXISTS visual_checked_at timestamptz;
DO $$
BEGIN
  IF NOT EXISTS(
    SELECT 1 FROM pg_constraint
    WHERE conrelid='keyfree_private.requests'::regclass
      AND conname='requests_visual_check_check'
  ) THEN
    ALTER TABLE keyfree_private.requests
    ADD CONSTRAINT requests_visual_check_check
      CHECK(visual_check IN ('visual_match','not_subscribed','uncertain','unavailable'));
  END IF;
END $$;
