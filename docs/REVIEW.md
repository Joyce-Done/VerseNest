# VerseNest review

## Result

Standard Next.js 16.3.4 with React 19, configured for Vercel and Node.js 24. Removed Vinext/Vite/Cloudflare runtime imports and ChatGPT header authentication. Existing branded family UI, practice, lifetime/event records, backups, native speech, PDFs, and installable app assets are retained.

Added Supabase verified email links and Google login, persistent cookie sessions, PostgreSQL RLS, atomic conflict-aware family revisions/history, parent profile/consent storage and administrator-only signup exports. Trial starts once at account creation and expires after exactly seven days without collecting a card. Expired users retain their data and private read/backup access; subscription access is enforced inside PostgreSQL for cloud writes.

Added configurable recurring Stripe prices, authenticated Checkout/Portal endpoints, fixed trusted redirect origins, customer and checkout idempotency, signed subscription webhook verification, latest-state lookup, and event ordering guards. A paid redirect is not accepted as proof of entitlement. Only active, unexpired subscriptions grant paid access.

Added a dry-run-first, operator-only migration. It refuses nonempty targets and mismatched mappings, preserves full source rows and historical versions, and never modifies the original SQLite database. The new identity mapping is explicit and verified, never inferred from an administrator flag.

## Validation

Passed locally:

- Clean `npm ci` with the committed lockfile.
- `npm run typecheck` and real `npm run build` (all Next.js pages/routes compiled; no external service credentials needed for the build).
- Existing core suite: 12 checks plus storage failure/recovery guards.
- Existing onboarding, lifetime/history, two-device persistence/conflict, UI interactions, sibling copy and backup tests.
- Existing print/PDF byte identity, all six format/orientation combinations, actual PDF.js raster rendering and long-text pagination.
- PWA replacement/update tests and generated Next.js worker asset checks.
- Four platform-policy tests covering exact expiry, valid paid access, configured plan allowlist, origin validation, account namespace isolation, and preserving local changes after trial expiry.
- PostgreSQL-engine tests (PGlite) executing both real migrations and RPCs: RLS family isolation, denied direct writes, exact seven-day trial duration, atomic stale-write rejection, prior history, dated consent, expired read access, valid paid writes, delinquent denial, and out-of-order webhook updates.
- Migration tests for preserved original content and revision 22, history, source archival, idempotent replay, refused remapping/overwriting, complete mapping requirements, and unchanged source SQLite bytes.
- Route tests for forged legacy identity headers, verified identity requirements, account mismatch/origin checks, invalid family data, conflict/expiry response codes, actual Stripe signature validation, fresh subscription lookup, replay and retry on storage failure.

These tests use fixtures and local PostgreSQL, not production family data. Provider traffic is mocked in route tests except the real SDK signature verification. Database tests do not claim to test a hosted Supabase project.

## Remaining release checks

No deployment, live Supabase schema application, authentication-provider setup, real payment, or live data import has occurred. Live family records and Bible Junction remain untouched. Real email/Google login, production session refresh, cross-device/PWA behavior, Stripe test Checkout/Portal, webhook delivery, and hosted Supabase RLS still need configured credentials and a separately approved staging/release run.

The managed preview service injected Vite-specific `--host` and `--strictPort` flags into `next dev`, so it exited before serving. Browser visual QA remains unverified; the application has not been changed to work around the preview service. Production compilation and the automated component/route/PDF/database tests passed.

A full original database export is still required. The read-only database viewer truncates large content cells and is unsuitable as a migration source. Follow DATA_MIGRATION.md before changing the live app. Keep both source backups and the current live app available for rollback.

## Review boundaries

The GitHub review branch disables automatic Vercel Git deployments. CI runs verification only. Do not merge and deploy until configuration, complete record transfer, provider tests, and release approval are complete. The original history bundle and original live Sites deployment remain available.
