-- Additive migration. Does not modify collins_private, keyfree_private or remote data.
CREATE SCHEMA IF NOT EXISTS collins_hub_private;
CREATE TABLE IF NOT EXISTS collins_hub_private.keys (
 id bigserial PRIMARY KEY,
 product text NOT NULL CHECK (product IN ('roblox_remote','freefire','freefire_external','fivem_internal','fivem_external','fivem_paid')),
 key_hash text NOT NULL UNIQUE CHECK (key_hash ~ '^[a-f0-9]{64}$'),
 key_ciphertext text NOT NULL,
 label text NOT NULL DEFAULT '',
 duration_seconds integer NOT NULL CHECK(duration_seconds BETWEEN 60 AND 315360000),
 created_at timestamptz NOT NULL DEFAULT now(),
 activated_at timestamptz,
 expires_at timestamptz,
 revoked_at timestamptz,
 last_login_at timestamptz
);
CREATE INDEX IF NOT EXISTS hub_keys_product_created ON collins_hub_private.keys(product,created_at DESC);
CREATE TABLE IF NOT EXISTS collins_hub_private.accounts (
 id bigserial PRIMARY KEY,
 product text NOT NULL CHECK (product IN ('roblox_remote','freefire','freefire_external','fivem_internal','fivem_external','fivem_paid')),
 key_id bigint NOT NULL UNIQUE REFERENCES collins_hub_private.keys(id) ON DELETE RESTRICT,
 username text NOT NULL,
 password_hash text NOT NULL,
 hwid_hash text,
 created_at timestamptz NOT NULL DEFAULT now(),
 last_login_at timestamptz,
 UNIQUE(product,username)
);
CREATE INDEX IF NOT EXISTS hub_accounts_product ON collins_hub_private.accounts(product);
-- Add two products without dropping existing keys/accounts.
ALTER TABLE collins_hub_private.keys DROP CONSTRAINT IF EXISTS keys_product_check;
ALTER TABLE collins_hub_private.keys ADD CONSTRAINT keys_product_check CHECK (product IN ('roblox_remote','freefire','freefire_external','fivem_internal','fivem_external','fivem_paid'));
ALTER TABLE collins_hub_private.accounts DROP CONSTRAINT IF EXISTS accounts_product_check;
ALTER TABLE collins_hub_private.accounts ADD CONSTRAINT accounts_product_check CHECK (product IN ('roblox_remote','freefire','freefire_external','fivem_internal','fivem_external','fivem_paid'));


-- Each future issuance is preserved as its own identifiable batch.
-- Existing keys keep batch_id = NULL and remain untouched.
CREATE TABLE IF NOT EXISTS collins_hub_private.batches (
 id bigserial PRIMARY KEY,
 product text NOT NULL CHECK (product IN ('roblox_remote','freefire','freefire_external','fivem_internal','fivem_external','fivem_paid')),
 label text NOT NULL DEFAULT '',
 duration_seconds integer NOT NULL CHECK (duration_seconds BETWEEN 60 AND 315360000),
 issued_count integer NOT NULL CHECK (issued_count BETWEEN 1 AND 100),
 created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS hub_batches_product_created ON collins_hub_private.batches(product,created_at DESC);
ALTER TABLE collins_hub_private.keys ADD COLUMN IF NOT EXISTS batch_id bigint REFERENCES collins_hub_private.batches(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS hub_keys_batch_id ON collins_hub_private.keys(batch_id) WHERE batch_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS collins_hub_private.reset_requests (
 id bigserial PRIMARY KEY,
 account_id bigint NOT NULL REFERENCES collins_hub_private.accounts(id) ON DELETE CASCADE,
 state text NOT NULL DEFAULT 'pending' CHECK (state IN ('pending','approved','rejected')),
 created_at timestamptz NOT NULL DEFAULT now(),
 decided_at timestamptz
);
CREATE UNIQUE INDEX IF NOT EXISTS hub_reset_one_pending ON collins_hub_private.reset_requests(account_id) WHERE state='pending';
CREATE TABLE IF NOT EXISTS collins_hub_private.audit (
 id bigserial PRIMARY KEY,
 product text,
 key_id bigint,
 action text NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now(),
 details jsonb NOT NULL DEFAULT '{}'::jsonb
);
-- Postgres on Render does not define Supabase-specific anon/authenticated roles.
-- Revoke PUBLIC unconditionally; revoke provider-specific roles only if present.
REVOKE ALL ON SCHEMA collins_hub_private FROM PUBLIC;
REVOKE ALL ON ALL TABLES IN SCHEMA collins_hub_private FROM PUBLIC;
REVOKE ALL ON ALL SEQUENCES IN SCHEMA collins_hub_private FROM PUBLIC;
DO $privileges$
DECLARE application_role text;
BEGIN
  FOREACH application_role IN ARRAY ARRAY['anon','authenticated'] LOOP
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname=application_role) THEN
      EXECUTE format('REVOKE ALL ON SCHEMA collins_hub_private FROM %I', application_role);
      EXECUTE format('REVOKE ALL ON ALL TABLES IN SCHEMA collins_hub_private FROM %I', application_role);
      EXECUTE format('REVOKE ALL ON ALL SEQUENCES IN SCHEMA collins_hub_private FROM %I', application_role);
    END IF;
  END LOOP;
END
$privileges$;
-- Only the backend Postgres connection may access these private tables.
