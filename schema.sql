-- Collins Key Free: esquema privado. Seguro para instalações novas e existentes.
CREATE SCHEMA IF NOT EXISTS keyfree_private;
REVOKE ALL ON SCHEMA keyfree_private FROM PUBLIC, anon, authenticated;

CREATE TABLE IF NOT EXISTS keyfree_private.stock (
  license_id bigint PRIMARY KEY,
  cipher text NOT NULL,
  added_at timestamptz NOT NULL DEFAULT now(),
  issued_to text,
  issued_at timestamptz,
  CONSTRAINT stock_issued_to_check CHECK (issued_to IS NULL OR issued_to ~ '^[0-9]{15,21}$')
);

CREATE TABLE IF NOT EXISTS keyfree_private.claims (
  discord_user text PRIMARY KEY CHECK (discord_user ~ '^[0-9]{15,21}$'),
  license_id bigint NOT NULL REFERENCES keyfree_private.stock(license_id),
  issued_at timestamptz NOT NULL,
  expires_at timestamptz NOT NULL,
  next_at timestamptz NOT NULL,
  last_resent_at timestamptz
);

CREATE TABLE IF NOT EXISTS keyfree_private.requests (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  discord_user text NOT NULL CHECK (discord_user ~ '^[0-9]{15,21}$'),
  image_url text NOT NULL,
  proof_hash text NOT NULL CHECK (proof_hash ~ '^[0-9a-f]{64}$'),
  status text NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','approved','rejected','consumed')),
  bucket text NOT NULL DEFAULT 'external_fivem' CHECK(bucket IN ('external_fivem','external_ff','internal_fivem')),
  visual_check text NOT NULL DEFAULT 'unavailable' CHECK(visual_check IN ('visual_match','not_subscribed','uncertain','unavailable')),
  visual_checked_at timestamptz,
  visual_evidence jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  resolved_at timestamptz
);

-- Permite reenviar a mesma imagem em pedidos diferentes, preservando o hash
-- para identificar a imagem específica durante a revisão.
ALTER TABLE keyfree_private.requests
  DROP CONSTRAINT IF EXISTS requests_proof_hash_key;

-- Para bases existentes: coluna e restrição aditivas, sem alterar pedidos anteriores.
ALTER TABLE keyfree_private.requests
  ADD COLUMN IF NOT EXISTS bucket text NOT NULL DEFAULT 'external_fivem';
DO $$
BEGIN
  IF NOT EXISTS(
    SELECT 1 FROM pg_constraint
    WHERE conrelid='keyfree_private.requests'::regclass AND conname='requests_bucket_check'
  ) THEN
    ALTER TABLE keyfree_private.requests
      ADD CONSTRAINT requests_bucket_check
      CHECK(bucket IN ('external_fivem','external_ff','internal_fivem'));
  END IF;
END $$;

ALTER TABLE keyfree_private.requests
  ADD COLUMN IF NOT EXISTS visual_check text NOT NULL DEFAULT 'unavailable';
ALTER TABLE keyfree_private.requests
  ADD COLUMN IF NOT EXISTS visual_checked_at timestamptz;
ALTER TABLE keyfree_private.requests
  ADD COLUMN IF NOT EXISTS visual_evidence jsonb NOT NULL DEFAULT '{}'::jsonb;
DO $
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid='keyfree_private.requests'::regclass AND conname='requests_visual_check_check'
  ) THEN
    ALTER TABLE keyfree_private.requests
      ADD CONSTRAINT requests_visual_check_check
      CHECK (visual_check IN ('visual_match','not_subscribed','uncertain','unavailable'));
  END IF;
END $;

CREATE UNIQUE INDEX IF NOT EXISTS keyfree_one_pending
  ON keyfree_private.requests(discord_user) WHERE status='pending';
CREATE INDEX IF NOT EXISTS keyfree_requests_bucket_status
  ON keyfree_private.requests(bucket,status);
-- Exact- and metadata-normalized duplicate lookups by different Discord accounts.
-- These are non-unique indexes: the same author can resubmit their own screenshot.
CREATE INDEX IF NOT EXISTS keyfree_requests_proof_hash_lookup
  ON keyfree_private.requests(bucket,proof_hash);
CREATE INDEX IF NOT EXISTS keyfree_requests_image_payload_lookup
  ON keyfree_private.requests(bucket,(visual_evidence->>'image_content_hash'));
CREATE INDEX IF NOT EXISTS keyfree_requests_ocr_signature_lookup
  ON keyfree_private.requests(bucket,(visual_evidence->>'ocr_fingerprint'));
ALTER TABLE keyfree_private.stock ENABLE ROW LEVEL SECURITY;
ALTER TABLE keyfree_private.claims ENABLE ROW LEVEL SECURITY;
ALTER TABLE keyfree_private.requests ENABLE ROW LEVEL SECURITY;

-- Approval gate for new and existing deployments; identical to the hotfix migration.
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

-- Activation-only expiration and Discord key DM lifecycle
-- Free FiveM keys begin their one-hour clock on the first account
-- registration/activation, never when stocked or sent by Discord.
-- Existing live accounts are not reset.
ALTER TABLE keyfree_private.claims
  ADD COLUMN IF NOT EXISTS key_dm_message_id text,
  ADD COLUMN IF NOT EXISTS key_dm_channel_id text,
  ADD COLUMN IF NOT EXISTS key_dm_delete_after timestamptz;

-- Protect against older bot versions that still set expires_at on issuance.
CREATE OR REPLACE FUNCTION collins_private.defer_keyfree_activation_clock()
RETURNS trigger LANGUAGE plpgsql
SET search_path = pg_catalog
AS $$
BEGIN
  IF NEW.expires_at IS NOT NULL
     AND NEW.revoked_at IS NULL
     AND (NEW.product='external' OR
       (NEW.product='fivem' AND upper(btrim(NEW.label)) LIKE 'EXTERNAL FIVEM%'))
     AND EXISTS(SELECT 1 FROM keyfree_private.stock s WHERE s.license_id=NEW.id)
     AND NOT EXISTS(SELECT 1 FROM collins_private.accounts a WHERE a.license_id=NEW.id)
  THEN
    NEW.expires_at := NULL;
    NEW.duration_interval := interval '1 hour';
  END IF;
  RETURN NEW;
END
$$;
DROP TRIGGER IF EXISTS defer_keyfree_activation_clock ON collins_private.licenses;
CREATE TRIGGER defer_keyfree_activation_clock
BEFORE UPDATE OF expires_at ON collins_private.licenses
FOR EACH ROW EXECUTE FUNCTION collins_private.defer_keyfree_activation_clock();

-- A successful account registration already activates the underlying license
-- through collins_private.activate_license_on_registration(). Propagate its
-- REAL expiry into Discord claims without changing the 2h next_at cooldown.
CREATE OR REPLACE FUNCTION keyfree_private.sync_activated_claim_expiry()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER
SET search_path = pg_catalog
AS $$
BEGIN
  IF NEW.expires_at IS NOT NULL
     AND NEW.expires_at IS DISTINCT FROM OLD.expires_at
  THEN
    UPDATE keyfree_private.claims c
      SET expires_at=NEW.expires_at, key_dm_delete_after=NEW.expires_at
    FROM keyfree_private.stock s
    WHERE c.license_id=NEW.id
      AND s.license_id=NEW.id AND s.issued_to=c.discord_user;
  END IF;
  RETURN NEW;
END
$$;
REVOKE ALL ON FUNCTION keyfree_private.sync_activated_claim_expiry() FROM PUBLIC;
DROP TRIGGER IF EXISTS sync_activated_claim_expiry ON collins_private.licenses;
CREATE TRIGGER sync_activated_claim_expiry
AFTER UPDATE OF expires_at ON collins_private.licenses
FOR EACH ROW EXECUTE FUNCTION keyfree_private.sync_activated_claim_expiry();

-- Unactivated stock must not expire while it waits in the inventory.
UPDATE collins_private.licenses l
SET expires_at=NULL, duration_interval=interval '1 hour'
FROM keyfree_private.stock s
WHERE s.license_id=l.id AND s.issued_to IS NULL
  AND l.revoked_at IS NULL
  AND (l.product='external' OR
    (l.product='fivem' AND upper(btrim(l.label)) LIKE 'EXTERNAL FIVEM%'))
  AND NOT EXISTS(SELECT 1 FROM collins_private.accounts a WHERE a.license_id=l.id);

-- Correct old issued keys that were never registered. Keep the reservation and
-- original user cooldown; do NOT return these keys to stock automatically.
WITH waiting AS (
  UPDATE collins_private.licenses l
    SET expires_at=NULL,duration_interval=interval '1 hour'
  FROM keyfree_private.stock s
  WHERE s.license_id=l.id AND s.issued_to IS NOT NULL
    AND l.revoked_at IS NULL
    AND (l.product='external' OR
      (l.product='fivem' AND upper(btrim(l.label)) LIKE 'EXTERNAL FIVEM%'))
    AND NOT EXISTS(SELECT 1 FROM collins_private.accounts a WHERE a.license_id=l.id)
  RETURNING l.id
)
UPDATE keyfree_private.claims c
SET expires_at='infinity'::timestamptz,key_dm_delete_after=NULL
FROM waiting w WHERE c.license_id=w.id;

-- Preserve real expiry on keys that were ALREADY activated, untouched by reset.
UPDATE keyfree_private.claims c
SET expires_at=l.expires_at,key_dm_delete_after=l.expires_at
FROM collins_private.licenses l
WHERE c.license_id=l.id AND l.expires_at IS NOT NULL
  AND EXISTS(SELECT 1 FROM collins_private.accounts a WHERE a.license_id=l.id);
