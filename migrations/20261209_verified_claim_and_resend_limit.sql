-- Hotfix: an approved *manual review* is required before any new External FiveM
-- key is assigned, even when an older bot process still runs its legacy code.
-- Keeps stock / other licenses untouched; applies to both tables used by claim().
CREATE OR REPLACE FUNCTION keyfree_private.guard_verified_claim()
RETURNS trigger LANGUAGE plpgsql
SET search_path = pg_catalog
AS $$
DECLARE applicant text;
BEGIN
  IF TG_TABLE_NAME = 'stock' THEN
    IF TG_OP = 'UPDATE' AND NEW.issued_to IS NOT DISTINCT FROM OLD.issued_to THEN
      RETURN NEW;
    END IF;
    applicant := NEW.issued_to;
  ELSE
    applicant := NEW.discord_user;
  END IF;
  IF applicant IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM keyfree_private.requests r
    WHERE r.discord_user=applicant
      AND r.bucket='external_fivem'
      AND r.status='approved'
      AND r.resolved_at IS NOT NULL
  ) THEN
    RAISE EXCEPTION 'KEYFREE_VERIFICATION_REQUIRED: pedido ainda nao aprovado'
      USING ERRCODE='23514';
  END IF;
  RETURN NEW;
END
$$;

DROP TRIGGER IF EXISTS require_approved_key_claim ON keyfree_private.claims;
CREATE TRIGGER require_approved_key_claim
BEFORE INSERT OR UPDATE OF license_id,issued_at
ON keyfree_private.claims
FOR EACH ROW EXECUTE FUNCTION keyfree_private.guard_verified_claim();

DROP TRIGGER IF EXISTS require_approved_stock_issue ON keyfree_private.stock;
CREATE TRIGGER require_approved_stock_issue
BEFORE INSERT OR UPDATE OF issued_to
ON keyfree_private.stock
FOR EACH ROW EXECUTE FUNCTION keyfree_private.guard_verified_claim();

-- Atomic rate limit for explicit /resgatar, preventing repeated DM sends.
ALTER TABLE keyfree_private.claims
  ADD COLUMN IF NOT EXISTS last_resent_at timestamptz;
