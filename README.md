# VerseNest

Family Scripture memory, verse-a-thon preparation, lifetime memory history, printable study sheets and flashcards. Standard Next.js App Router on Vercel, with Supabase email/Google authentication and PostgreSQL storage, and Stripe subscriptions.

This branch is for review. No deployment or live database migration has been performed. Bible Junction is outside this repository's scope.

## Develop and verify

Use Node.js 24 and npm. `npm ci` installs the committed lockfile. Copy `.env.example` to `.env.local` and fill in a dedicated VerseNest Supabase project's public URL/key to use sign-in locally. Server billing and administrative operations additionally need the server-only credentials. Never commit credentials or private family exports.

```sh
npm ci
npm run dev
npm run typecheck
npm test
npm run test:platform
npm run test:db
npm run test:routes
npm run test:onboarding
node --import tsx scripts/test-lifetime.ts
npm run test:interactions
npm run test:pdf
npm run test:pdf-render
npm run test:template-transfer
npm run test:pwa-update
npm run build
npm run test:pwa
npm start
```

The build runs the real `next build --webpack` and generates the service worker in `public/sw.js` using `.next/static` assets. Webpack supports the existing bundled PDF.js preview. There is no Vinext, Vite, Worker entry point, D1 runtime binding, ChatGPT authentication header, or static-export requirement in the Vercel application. The retained `drizzle/` files document the old SQLite schema only. `.openai/hosting.json` retains the original Site identity as provenance, not a Vercel deployment target.

## Authentication, data, and payment

Supabase cookie sessions are refreshed through Next.js Proxy. Every private API verifies the user with Supabase Auth; caller-provided identity headers are ignored. PostgreSQL row-level security isolates families. Narrow database functions protect profile/consent writes and atomically save family revisions and prior versions.

Each Supabase account receives one seven-day trial, created server-side. No Stripe customer or card is needed for trial signup. After expiry, database writes require a current active subscription; private reads and backup downloads remain available. Device copies are never erased because a subscription expires. Offline device copies are for practice and recovery; they cannot authorize cloud writes. The UI checks subscription access on focus, reconnect, and once a minute.

Stripe price IDs are configured server-side in `STRIPE_PRICE_MONTHLY` and/or `STRIPE_PRICE_YEARLY`; the UI reads the actual recurring prices from Stripe. Checkout accepts only these plan names, creates/reuses the account's Stripe customer, and prevents duplicate concurrent checkout creation using Stripe idempotency. Signed subscription webhooks fetch current subscription state and update access in the database. Checkout redirects alone never unlock access. The Customer Portal handles billing updates and cancellation. Billing starts when a paid plan is purchased; the app trial is not restarted in Checkout.

See [setup](docs/VERCEL_SETUP.md), [record migration](docs/DATA_MIGRATION.md), and [review and validation](docs/REVIEW.md).

## Original history

The GitHub repository retains its original source history bundle at `docs/history/VerseNest-history.bundle`. The original live Site and its database remain unchanged. New code should be reviewed and configured before any cutover.
