CREATE SCHEMA IF NOT EXISTS keyfree_private;
REVOKE ALL ON SCHEMA keyfree_private FROM PUBLIC, anon, authenticated;
CREATE TABLE IF NOT EXISTS keyfree_private.stock (
  license_id bigint PRIMARY KEY,
  cipher text NOT NULL, added_at timestamptz NOT NULL DEFAULT now(),
  issued_to text, issued_at timestamptz,
  CHECK (issued_to IS NULL OR issued_to ~ '^[0-9]{15,21}$')
);
CREATE TABLE IF NOT EXISTS keyfree_private.claims (
  discord_user text PRIMARY KEY CHECK (discord_user ~ '^[0-9]{15,21}$'),
  license_id bigint NOT NULL REFERENCES keyfree_private.stock(license_id),
  issued_at timestamptz NOT NULL, expires_at timestamptz NOT NULL, next_at timestamptz NOT NULL
);
CREATE TABLE IF NOT EXISTS keyfree_private.requests (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  discord_user text NOT NULL CHECK (discord_user ~ '^[0-9]{15,21}$'),
  image_url text NOT NULL, proof_hash text NOT NULL UNIQUE CHECK (proof_hash ~ '^[0-9a-f]{64}$'),
  status text NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','approved','rejected','consumed')),
  created_at timestamptz NOT NULL DEFAULT now(), resolved_at timestamptz
);
CREATE UNIQUE INDEX IF NOT EXISTS keyfree_one_pending ON keyfree_private.requests(discord_user) WHERE status='pending';
ALTER TABLE keyfree_private.stock ENABLE ROW LEVEL SECURITY;
ALTER TABLE keyfree_private.claims ENABLE ROW LEVEL SECURITY;
ALTER TABLE keyfree_private.requests ENABLE ROW LEVEL SECURITY;
