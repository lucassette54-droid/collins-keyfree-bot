-- Staging D1 schema only. Never import production keys without an independently tested backup.
CREATE TABLE IF NOT EXISTS keys (id INTEGER PRIMARY KEY AUTOINCREMENT,product TEXT NOT NULL,key_hash TEXT NOT NULL UNIQUE,key_ciphertext TEXT NOT NULL,label TEXT NOT NULL DEFAULT '',duration_seconds INTEGER NOT NULL,batch_id TEXT,issued_duration_seconds INTEGER,created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,activated_at TEXT,expires_at TEXT,revoked_at TEXT,last_login_at TEXT);
CREATE INDEX IF NOT EXISTS idx_keys_product_created ON keys(product,created_at DESC);
CREATE INDEX IF NOT EXISTS idx_keys_batch ON keys(product,batch_id,created_at DESC);
CREATE TABLE IF NOT EXISTS accounts (id INTEGER PRIMARY KEY AUTOINCREMENT,product TEXT NOT NULL,key_id INTEGER NOT NULL UNIQUE REFERENCES keys(id),username TEXT NOT NULL,password_hash TEXT NOT NULL,hwid_hash TEXT,blocked_hwid_hash TEXT,device_reset_at TEXT,session_generation INTEGER NOT NULL DEFAULT 0,created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,last_login_at TEXT,UNIQUE(product,username));
CREATE INDEX IF NOT EXISTS idx_accounts_product ON accounts(product);
CREATE TABLE IF NOT EXISTS reset_requests (id INTEGER PRIMARY KEY AUTOINCREMENT,account_id INTEGER NOT NULL REFERENCES accounts(id),state TEXT NOT NULL DEFAULT 'pending' CHECK(state IN ('pending','approved','rejected')),created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,decided_at TEXT);
CREATE UNIQUE INDEX IF NOT EXISTS idx_reset_pending ON reset_requests(account_id) WHERE state='pending';
CREATE TABLE IF NOT EXISTS audit (id INTEGER PRIMARY KEY AUTOINCREMENT,product TEXT,key_id INTEGER,action TEXT NOT NULL,created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,details TEXT NOT NULL DEFAULT '{}');
CREATE INDEX IF NOT EXISTS idx_audit_product ON audit(product,created_at DESC);
CREATE TABLE IF NOT EXISTS schema_meta (key TEXT PRIMARY KEY,value TEXT NOT NULL);
INSERT OR IGNORE INTO schema_meta(key,value) VALUES('version','cloudflare_staging_1');
