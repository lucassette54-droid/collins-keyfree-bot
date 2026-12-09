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
  proof_hash text NOT NULL CHECK (proof_hash ~ '^[0-9a-f]{64}
  status text NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','approved','rejected','consumed')),
  bucket text NOT NULL DEFAULT 'external_fivem' CHECK(bucket IN ('external_fivem','external_ff','internal_fivem')),
  visual_check text NOT NULL DEFAULT 'unavailable' CHECK(visual_check IN ('visual_match','not_subscribed','uncertain','unavailable')),
  visual_checked_at timestamptz,
  visual_evidence jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  resolved_at timestamptz
);

-- Permite reenviar a mesma imagem em pedidos diferentes. O hash permanece para
-- proteger a análise de pedidos substituídos, sem atuar como identificador único.
ALTER TABLE keyfree_private.requests DROP CONSTRAINT IF EXISTS requests_proof_hash_key;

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
),
  status text NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','approved','rejected','consumed')),
  bucket text NOT NULL DEFAULT 'external_fivem' CHECK(bucket IN ('external_fivem','external_ff','internal_fivem')),
  visual_check text NOT NULL DEFAULT 'unavailable' CHECK(visual_check IN ('visual_match','not_subscribed','uncertain','unavailable')),
  visual_checked_at timestamptz,
  visual_evidence jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  resolved_at timestamptz
);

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
