-- Additive migration. Does not modify collins_private, keyfree_private or remote data.
CREATE SCHEMA IF NOT EXISTS collins_hub_private;
CREATE TABLE IF NOT EXISTS collins_hub_private.keys (
 id bigserial PRIMARY KEY,
 product text NOT NULL CHECK (product IN ('roblox_remote','freefire','fivem_internal','fivem_external')),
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
 product text NOT NULL CHECK (product IN ('roblox_remote','freefire','fivem_internal','fivem_external')),
 key_id bigint NOT NULL UNIQUE REFERENCES collins_hub_private.keys(id) ON DELETE RESTRICT,
 username text NOT NULL,
 password_hash text NOT NULL,
 hwid_hash text,
 created_at timestamptz NOT NULL DEFAULT now(),
 last_login_at timestamptz,
 UNIQUE(product,username)
);
CREATE INDEX IF NOT EXISTS hub_accounts_product ON collins_hub_private.accounts(product);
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
REVOKE ALL ON SCHEMA collins_hub_private FROM PUBLIC, anon, authenticated;
REVOKE ALL ON ALL TABLES IN SCHEMA collins_hub_private FROM PUBLIC, anon, authenticated;
REVOKE ALL ON ALL SEQUENCES IN SCHEMA collins_hub_private FROM PUBLIC, anon, authenticated;
-- Only the backend Postgres connection may access these private tables.
