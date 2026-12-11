# VerseNest Vercel setup (review only)

No services have been provisioned or changed by this branch. Keep VerseNest separate from Bible Junction: use a dedicated Supabase project, its own Vercel project, and separate Stripe products/prices. Do not reuse another app's database or callback URLs.

## Supabase

1. Create/select the dedicated VerseNest project. Apply `supabase/migrations/202612010001_versenest.sql`, then `202612010002_legacy_import.sql`, after reviewing them. These are new tables and functions; they are not automatically applied during builds.
2. Enable email sign-in, email confirmation, and Google in Supabase Auth. Configure Google's OAuth consent and credentials there. Google's authorized redirect URI is Supabase's callback URL from its provider settings, not the app's callback route.
3. Set Auth Site URL to the future VerseNest HTTPS origin. Allow that exact origin plus `/auth/callback`, `/auth/confirm`, and the equivalent localhost URLs while developing. Avoid wildcard production redirect allowlists.
4. Email sign-in uses passwordless links and PKCE. By default, open the emailed link in the browser/device that requested it. To support token-hash confirmation across browsers, use Supabase's email template pattern pointing to `{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=email`. Configure production SMTP and rate limits in Supabase.
5. Set public URL/publishable key and server service-role key in Vercel environment settings. Only the public pair may have `NEXT_PUBLIC_` prefixes. Never put a service-role key in a browser file, commit, or client-visible environment variable.
6. Set `VERSENEST_ADMIN_USER_IDS` to a comma-separated list of verified Supabase user UUIDs allowed to export consenting parent signups. Defaults to no administrators. Family records are not included in that export.

Session cookies persist across browser restarts. Installing a PWA on iOS can create a separate cookie store: a first sign-in there may be necessary. This branch does not claim that credentials transfer between Safari and a newly installed app. Subsequent sessions refresh normally.

## Stripe

1. In test mode first, create a VerseNest product with fixed recurring licensed prices. Set `STRIPE_PRICE_MONTHLY` and/or `STRIPE_PRICE_YEARLY` to those price IDs. No hardcoded purchase amount is needed.
2. Set `STRIPE_SECRET_KEY` and a separate `STRIPE_WEBHOOK_SECRET` for this endpoint: `https://YOUR-VERSENEST-ORIGIN/api/billing/webhook`.
3. Subscribe to `customer.subscription.created`, `customer.subscription.updated`, and `customer.subscription.deleted`. Use a webhook API version compatible with the locked Stripe SDK (20.4.1), including `items.data[].current_period_end`. Review this when upgrading the SDK.
4. Enable Stripe Customer Portal, including cancellation and payment updates. Restrict any portal plan changes to the dedicated VerseNest prices. A configured price should be a flat recurring licensed price, not metered usage.
5. Use test credentials throughout local/staging validation. A local Stripe CLI forwarder can deliver test events to `/api/billing/webhook`; use its signing secret for that session. Do not create real charges during review.

An existing open Checkout session is reused. New attempts are keyed to the most recent closed session, so retries after expiry or cancellation do not require waiting a day. Simultaneous different plan choices safely reuse the existing session or fail idempotency checks, rather than creating duplicate purchases. No second trial is attached to Stripe.

## Vercel and final release

Use Next.js preset, repository root, Node.js 24, `npm ci`, and `npm run build`. Leave output directory unset so Vercel uses Next.js's `.next` output. `APP_URL` must be the exact HTTPS application origin (localhost HTTP is allowed for development). Public Supabase variables must be present at build time, not added only after building.

`vercel.json` sets `git.deploymentEnabled: false`, disabling automatic Git deployments during review. This does not deploy or alter any Vercel account settings. Do not enable it or run a Vercel deployment until the user approves release. GitHub Actions runs verification only.

Before release, perform the complete migration and read-back checks in DATA_MIGRATION.md. Then validate real email and Google sign-in, browser restart, PWA restart, two separate families, two-device conflicting saves, no-card trial signup, exact trial expiry, test checkout, webhook replay, failed renewal, cancellation at period end, backup download after expiry, and portal behavior. No such live-provider tests have been completed by this branch.

References: [Supabase SSR](https://supabase.com/docs/guides/auth/server-side/creating-a-client), [Supabase verified identity](https://supabase.com/docs/reference/javascript/auth-getuser), [Next.js deployment](https://nextjs.org/docs/app/getting-started/deploying), [Stripe subscription webhooks](https://docs.stripe.com/billing/subscriptions/webhooks), [Vercel Git deployment controls](https://vercel.com/docs/project-configuration/git-configuration).
