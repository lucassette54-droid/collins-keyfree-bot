# Cloudflare Pages — Collins Control Center (staging admin menus)

Only the **admin menus** are built and served here. The bot, Discord verification, desktop client login, and other consumer routes are deliberately excluded.

## Git deployment settings

- Repository: \`lucassette54-droid/collins-keyfree-bot\`
- Root directory: \`license-hub\`
- Branch: \`feat/cloudflare-staging-d1\` for this staging deployment (do not change production main)
- Build command: \`node cloudflare/build.mjs\`
- Output: \`cloudflare-pages-dist\` (relative to root directory)
- Framework preset: None

Pages Functions are located in \`functions/api/[[path]].js\`. They serve \`/api/admin/*\`; the original admin HTML/JS/CSS are copied from \`public\`, preserving all menu navigation and the SPOOFER ROB RUN product.

## Bindings and secrets (Cloudflare Pages environment)

Set the D1 database binding for BOTH relevant environments under Pages Settings > Bindings:

- Variable: \`DB\`
- D1 database: \`collins-licenses-staging\`
- ID: \`aca031a1-61db-4fe2-8294-c47a72f05864\`

Configure these **secrets**, never commit them to GitHub:

- \`ADMIN_TOKEN\`: random high-entropy secret of at least 32 characters, for the admin UI login.
- \`ADMIN_SESSION_SECRET\`: independent random secret of at least 32 characters for HMAC cookies.
- \`KEY_ENC_SECRET\`: random 32-byte hex secret (64 hex digits) for AES-GCM encrypted keys.

Important: Existing encrypted keys from Render can only be decrypted with the original \`KEY_ENC_SECRET\`; migrating data across secrets requires a controlled decrypt/reencrypt step. The staging DB is empty and never receives real keys automatically.

## Features and restrictions

- Nav and menus: overview, licenses, batches, users, HWID reset requests, history, products, tools — loaded from D1.
- Staging key creation and safe mutations use D1. **These keys are tests only** until the license validation API is ported.
- Intentionally disabled: production user login, bot, bulk delete/purge, backup/restore, password reset. They fail closed with descriptive errors; no fake success.
- Data never moves from Render without separately validated exports and authorization.
- Cloudflare Workers Free has **100,000 dynamic requests/day** and **10ms CPU per execution** as of 2026-12. Production account password scrypt requires a separate performance and compatibility audit.
- Security: random admin token, signed HttpOnly SameSite=Strict cookies, same-origin POST checks. For production also configure edge rate limiting and optional Cloudflare Access; in-memory login throttling is best-effort only.
- The Cloudflare staging Worker under \`cloudflare/src/index.js\` remains a separate D1 connection probe, and does not route client login.

Test with \`node --test tests/cloudflare-menus.test.mjs\`. Do not disable Render until secure signed login, revocation, migrations and backups have been tested.
