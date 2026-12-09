-- Add bounded machine-readable evidence for multilingual visual inspection.
-- It is NOT proof of an actual YouTube subscription.
ALTER TABLE keyfree_private.requests
  ADD COLUMN IF NOT EXISTS visual_evidence jsonb NOT NULL DEFAULT '{}'::jsonb;
COMMENT ON COLUMN keyfree_private.requests.visual_evidence
  IS 'AI-generated visual interpretation, not an actual YouTube subscription verification.';
