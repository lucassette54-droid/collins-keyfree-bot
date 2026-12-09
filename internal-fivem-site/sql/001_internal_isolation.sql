-- Run in Supabase SQL Editor using an administrative connection.
-- New accounts are strictly INTERNAL. Existing External login is not edited.
CREATE SCHEMA IF NOT EXISTS internal_key_private;
REVOKE ALL ON SCHEMA internal_key_private FROM PUBLIC, anon, authenticated;

CREATE TABLE IF NOT EXISTS internal_key_private.accounts (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  username text NOT NULL UNIQUE CHECK(username ~ '^[a-z0-9_.-]{3,32}$'),
  password_hash text NOT NULL,
  device_hash text NOT NULL CHECK(device_hash ~ '^[0-9a-f]{64}$'),
  license_id bigint NOT NULL UNIQUE REFERENCES collins_private.licenses(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  last_login timestamptz
);
REVOKE ALL ON ALL TABLES IN SCHEMA internal_key_private FROM PUBLIC, anon, authenticated;

-- A database guard supplements the server-side product predicate. A future
-- programming mistake cannot insert an External license into Internal accounts.
CREATE OR REPLACE FUNCTION internal_key_private.guard_registration()
RETURNS trigger LANGUAGE plpgsql SET search_path = pg_catalog AS $$
DECLARE valid_license boolean;
BEGIN
  SELECT (l.product='fivem'
    AND upper(btrim(coalesce(l.label,''))) NOT LIKE 'EXTERNAL FIVEM%'
    AND l.revoked_at IS NULL
    AND (l.expires_at IS NULL OR l.expires_at>now())
    AND NOT EXISTS (SELECT 1 FROM collins_private.accounts legacy WHERE legacy.license_id=l.id)
    AND NOT EXISTS (SELECT 1 FROM keyfree_private.stock ks WHERE ks.license_id=l.id))
  INTO valid_license
  FROM collins_private.licenses l WHERE l.id=NEW.license_id FOR UPDATE;
  IF NOT coalesce(valid_license,false) THEN
    RAISE EXCEPTION 'INTERNAL_LICENSE_REQUIRED' USING ERRCODE='23514';
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS internal_license_guard ON internal_key_private.accounts;
CREATE TRIGGER internal_license_guard
BEFORE INSERT OR UPDATE OF license_id ON internal_key_private.accounts
FOR EACH ROW EXECUTE FUNCTION internal_key_private.guard_registration();

-- The hour begins NOW on the first successful registration/activation.
CREATE OR REPLACE FUNCTION internal_key_private.activate_on_registration()
RETURNS trigger LANGUAGE plpgsql SET search_path = pg_catalog AS $$
BEGIN
  UPDATE collins_private.licenses l SET
    expires_at = now() + coalesce(l.duration_interval,interval '1 hour'),
    duration_interval = coalesce(l.duration_interval,interval '1 hour')
  WHERE l.id=NEW.license_id AND l.expires_at IS NULL AND l.revoked_at IS NULL
    AND l.product='fivem'
    AND upper(btrim(coalesce(l.label,''))) NOT LIKE 'EXTERNAL FIVEM%';
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS internal_license_activate ON internal_key_private.accounts;
CREATE TRIGGER internal_license_activate
AFTER INSERT ON internal_key_private.accounts
FOR EACH ROW EXECUTE FUNCTION internal_key_private.activate_on_registration();

CREATE INDEX IF NOT EXISTS internal_accounts_last_login_idx ON internal_key_private.accounts(last_login);
-- No public REST grants, no public RPC, and no sharing auth tables with External.
