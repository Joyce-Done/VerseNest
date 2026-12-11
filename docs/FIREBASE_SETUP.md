# VerseNest Firebase release

This branch adapts the existing Next.js application to Firebase Authentication and Cloud Firestore. Stripe remains the payment processor and Vercel can host the app. It does not deploy anything or transfer production records automatically. The original Sites app and its D1 records remain untouched. The previous Supabase implementation remains in `codex/versenest-nextjs-vercel-review`.

## Current verified status (December 11, 2026)

- Original Sites project: `appgprj_6acdae19addc8191a8df17248f8022fb`, published with public audience.
- Vercel team `faith-fueled`: `verse_nest` has no deployments; `verse-nest` latest production deployment is `ERROR`. Both report Node 26; this application's engine is Node 24.
- Existing Supabase VerseNest project is paused. It is not required by this Firebase branch.
- The owner’s latest selection is **rosenbergpublishing@gmail.com**, replacing the earlier star.joyce23@gmail.com choice. Firebase console access under the publishing account was observed earlier, with no projects shown at that time; current project selection/creation and configuration remain unverified.
- Firebase plugin access is not installed in this conversation. Vercel access is confirmed. Do not confuse those grants.
- No Firebase project, production rules, credentials, payment setup, import, DNS change, or customer launch has been completed by this branch.

## Connect services

1. Sign in to Firebase as the owner-selected account. Select or create a dedicated VerseNest project. Start without paid upgrades; obtain explicit authorization before enabling a paid plan or accepting provider terms. Record the project ID.
2. Register a web app. Enable Firebase Authentication Email/Password and Google; set the support contact and approved app domains. Configure email verification, password reset, email enumeration protection, and the password policy (minimum 12 characters for new accounts). Use the same email consistently to preserve account identity.
3. Create a Firestore Native database in the intended region, initially locked. Deploy this repository's `firestore.rules` and `firestore.indexes.json` with the official Firebase tooling to the selected project. Never enable test-mode/public rules. All browser database access is denied: authenticated, authorized Next.js API handlers alone use the Admin SDK.
4. Configure the four public web app values in `.env.example` at build time. Configure Firebase Admin project ID, client email, and private key as server-only secrets in the host. Do not paste private keys into chat, commit them, or prefix them with `NEXT_PUBLIC_`. Prefer a supported workload identity where available; this branch currently accepts server-only service-account credentials.
5. Set `APP_URL` to the exact application HTTPS origin, and `VERSENEST_ADMIN_USER_IDS` to verified Firebase UIDs for owner access. The owner role never grants access to other families' records through family endpoints.
6. Use the existing Next.js Vercel project with Node 24, repository root, `npm ci`, `npm run build`, and default Next.js output. `vercel.json` disables Git auto-deploy while setup is incomplete. Do not publish an unconfigured version over the original Sites service.
7. Configure dedicated Stripe test prices, secret key, and signed webhook at `/api/billing/webhook`. Enable the Customer Portal. Supported events: `customer.subscription.created`, `.updated`, and `.deleted`. Move to live keys only after test checkout, renewal failure, cancellation, webhook retries, and backup-after-expiry checks pass.

## Data model and access

- `accounts/{uid}`: server-created trial based on Firebase Auth account creation time; server-maintained subscription state. Seven days, no card. Recreating a missing account document does not restart its trial.
- `parent_profiles/{uid}`: parent name, verified email, optional consent; nested `consent_events` retains dated choices and wording. Owner listing/CSV excludes children.
- `families/{uid}`: current revision pointer; immutable `versions/{revision}` metadata and `chunks/{index}` payload. UTF-8 JSON is split into small base64 chunks to preserve family documents up to the existing 4 MB request bound without exceeding Firestore's 1 MiB document size. Chunk content is not indexed.
- `billing_customers/{uid}` plus `billing_customer_owners/{stripeCustomerId}`: server-owned one-to-one lookup. Signed webhooks confirm ownership and configured prices before updating access. Concurrent webhook reads/writes are serialized with expiring server-side leases.
- Private API identity comes from a revocation-checked Firebase session cookie and current verified Firebase user, never request-supplied user headers. Same-origin JSON POSTs exchange recent ID tokens for HttpOnly, SameSite=Lax cookies lasting 14 days. An existing same-account valid cookie permits renewal; expired sessions need a fresh login. Firebase's browser session supports renewal while the app remains in use. A new iPhone home-screen installation may require its own initial login.
- Cloud saves check trial/subscription state and expected revision inside the same Firestore transaction. Conflicting saves are refused without deleting device copies. Expired users retain read/download access and their existing data.

## Transfer existing records before customer launch

Obtain a complete private D1 export and reconcile all four original tables, family revisions/history, parent profiles, and consent events. The bounded Sites table viewer is not a complete export. Preserve the original app and backups. Match each legacy owner ID to a verified Firebase UID explicitly; never infer ownership from a name, administrator role, or a client-supplied legacy ID.

A Firebase bulk migration/importer has **not** been implemented or run in this branch. Current family JSON backups can be downloaded from the original app; the new app retains the restore UI, but restoring one current family backup does not transfer server revision archives or parent consent records. Complete and validate a migration before moving existing users. `legacyOwnerId` is intentionally null until a verified migration is implemented. Do not switch domains or delete the old database as part of setup.

## Verification

Run `npm run typecheck`, `npm run test:firebase`, `npm run test:platform`, `npm test`, `npm run test:onboarding`, `npm run build`, and `npm run test:pwa`. Firebase tests exercise the actual handlers/storage logic using signed-token/Auth fixtures and a transactional Firestore fixture. They cover CSRF origin, forged tokens/legacy headers, verified email, disabled/revoked sessions, account switching, cookie renewal, seven-day trial creation, chunked Unicode records, revision history/conflicts, family isolation, consent, expired read access, payment revocation, and webhook leases.

These checks do not establish that hosted Firebase rules, Auth providers, email delivery, Google popup behavior, actual concurrency/retries, Firestore indexes, Stripe delivery, or mobile persistence work in production. Those remain release checks against a dedicated configured test environment. No real customer charge should be created during testing.
