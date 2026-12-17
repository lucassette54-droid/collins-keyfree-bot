# Cloudflare staging for Collins license hub

This is **staging only**, not a migration completion or replacement for the current Render services.

- Cloudflare Worker: https://collins-licenses-staging-api.lucassette54.workers.dev/health
- D1 database: `collins-licenses-staging` (binding `DB`)
- D1 schema: `schema.sql`
- Worker entry: `src/index.js`; `wrangler.jsonc` has the D1 binding.

All non-health requests deliberately return HTTP 503 `STAGING_ONLY`. The admin dashboard, registration, authentication, signed /v2 validation, key generation, reset requests, backup/restore, batch management and other production features **have not been ported**. Do not point a desktop client or real customer traffic to staging.

Migration requirements before cutover:
1. Port the existing Node/Postgres API to Workers/D1 with full regression tests and backward-compatible password/session/signature behavior.
2. Test resource limits (notably 10 ms CPU per free Worker request); scrypt hashing is potentially incompatible with this budget.
3. Export and verify a safe PostgreSQL backup, map original IDs, timestamps, encrypted key data, account bindings and audit entries to D1. Avoid putting secrets, database dumps or keys in GitHub.
4. Deploy compatible admin static assets and product APIs. Set secrets only in Cloudflare settings, rotate exposed database credentials and preserve the ECDSA public-key pinning.
5. Test signed register/login/validate and revocation, expiration, HWID reset and admin actions before changing URLs or disabling Render.

Do not merge or deploy this scaffold as a production API; the existing Render backend remains authoritative.
