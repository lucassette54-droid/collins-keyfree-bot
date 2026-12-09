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
