# VerseNest

Family Scripture memory app with practice, verse-a-thon preparation, lifetime memory history, printable study sheets and flashcards. This branch runs standard Next.js on Node 24 with **Firebase Authentication**, **Cloud Firestore**, and **Stripe subscriptions**.

The existing design, PDF tools, offline practice, and account-scoped device backups are retained. Verified email/password and Google sign-in replace Supabase. Server APIs verify Firebase sessions, isolate family records, enforce seven-day trials and subscriptions, and preserve immutable save revisions. Browser Firestore access is denied by default.

This is a prepared implementation, not a live Firebase deployment. The original Sites app and database remain available. Follow [Firebase setup and current status](docs/FIREBASE_SETUP.md) before release. The prior Supabase implementation is preserved on `codex/versenest-nextjs-vercel-review`; Supabase is not a runtime dependency of this branch.

```sh
npm ci
npm run typecheck
npm run test:firebase
npm run test:platform
npm test
npm run test:onboarding
npm run build
npm run test:pwa
```

Set the values documented in `.env.example` using the hosting provider's secure configuration. Production credentials and family exports must never be committed. Do not enable automatic deployment, replace the old live service, or delete old records until live-provider checks and record transfer are complete.
