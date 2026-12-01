# Preserve existing families before cutover

The live Cloudflare D1 database was inspected read-only. It contains `family_documents`, `family_history`, `parent_profiles`, and `parent_consent_events`. No rows were modified, copied into a public repository, or deleted. Supabase and Stripe credentials were not available; no live import has been run.

A bounded database viewer truncates large content cells. Its output is not a complete backup and must never be fed to an importer. A complete original D1 export is required from the existing hosting administrator/support. Keep it private and retain the old live application for rollback. Parents should also use Save & backup in the original app to download their current family JSON, especially where device sync is pending.

## Review procedure

1. Obtain a full SQLite-compatible export of all four tables. If the hosting export is SQL, restore it into a private local SQLite database first. Record row counts and a file checksum. Never commit that export. `private-migration/` is ignored.
2. Coordinate a final write freeze/maintenance period for the old app before the final export. Merely importing while the old app is still accepting edits will miss later changes. This branch does not freeze or disable the old app.
3. Apply the two Supabase migrations to the dedicated new database. Create/authenticate the target users in Supabase Auth, but do not let them create parent profiles or new family documents in the new app before import. New account trials begin at Supabase user creation.
4. Confirm each old owner ID belongs to the intended person using the old verified account and the new confirmed Supabase identity. Create a private one-to-one mapping, for example:

```json
[
  {
    "legacyOwnerId": "EXACT_OLD_OWNER_ID",
    "supabaseUserId": "NEW_SUPABASE_USER_UUID",
    "verifiedEmail": "verified-parent@example.com"
  }
]
```

Do not assume an old ChatGPT identifier equals a Supabase UUID, match on names, or automatically grant an email access to a family. The operator must verify the linkage. Families without old parent profiles need explicit ownership verification too.

5. Run the dry run from the checkout:

```sh
node --import tsx scripts/migrate-family.ts private-migration/source.sqlite private-migration/mapping.json
```

The dry run reads SQLite in read-only mode, requires complete unique mappings, validates family documents and history, and writes a full private JSON archive of original source rows. It makes no Supabase writes. Preserve that archive and the original export securely.

6. Only after the migration is approved, provide the Supabase URL and service-role key through the process environment, then run the same command with `--apply`. Never put credentials in command arguments or commit them. The script verifies every target's confirmed Supabase email before starting any imports.

Each family import is a single PostgreSQL transaction. It preserves the current content/revision/date, every historical revision, parent profile, and dated consent records. It additionally archives the exact original row values under `legacy_imports`, accessible only to the service role. Existing target profiles/documents cause a refusal rather than an overwrite. Identical reruns are idempotent; a changed source archive or changed target mapping is rejected. If one family fails, that family rolls back; earlier successful families stay imported and may be safely retried.

7. The script reads back each current family and compares its JSON and revision. Independently reconcile all four tables' row counts, historical contents, consent dates, original archive checksums, owner mappings, and newest revision timestamps before release. Trial/payment records are new data and are not inferred from old free usage.
8. Test access as each mapped parent. Compare children, verses, events, recitations, memorized dates, and learning history. Check another parent's session cannot read or modify that family. Only after all checks pass should release and DNS changes be considered.

## Device copies and rollback

LocalStorage does not transfer between domains. The new app never deletes original device keys. A server-verified `legacy_account_links` entry permits copying the old account namespace when both versions share an origin; revision/conflict protection still applies. Unscoped old copies are not adopted automatically, even for an administrator. On a new Vercel domain, use the original app's downloaded JSON backup and the existing Restore a backup UI after checking the imported cloud record. Download backups before resolving any conflict.

If verification fails, keep serving the original app with its untouched D1 database and correct the migration in isolation. Do not merge divergent family documents automatically. Do not delete the old database or source archive after cutover until a separately approved retention/rollback period has ended.
