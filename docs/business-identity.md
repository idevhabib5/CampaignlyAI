# One account, one business

Confirmation permanently locks the business name and approved website hostname.
The lock is separate from onboarding progress. Owner APIs cannot clear it or
replace the business. Services, location, audience and branding remain editable.
Website URL formatting and paths on the approved host may change through the API;
the settings form displays the website read-only to avoid accidental changes.
Only `www` is treated as an equivalent hostname. Other subdomains require review.
Accounts confirmed without a website cannot add one through the owner API.

Website/logo fetches are checked before fetching and again before returning their
results. Existing same-host redirect/DNS protections remain in effect. Uploaded
logos are still permitted. This is an application identity boundary, not proof of
legal ownership of a business or of uploaded content.

## Database rollout

Back up the target database before deployment. Generate the client for that
database (`node scripts/prepare-db.mjs`), then run:

```sh
npm run db:migrate-business-identity
npm run db:backfill-business-identity
```

The migration adds only three nullable columns and is safe to rerun. It does not
push unrelated schema changes. Apply it before starting the updated application.
The backfill is idempotent and also runs lazily per account when business state
is accessed. It preserves drafts, creative references, replies and assets.

Completed profiles acquire an identity lock and missing workspace confirmation.
A confirmed workspace with an incomplete profile is reconciled to completed.
Invalid legacy websites and placeholder names receive an identity review reason.
A confirmed workspace with no business fails closed and is reported by the batch
backfill. The script exits nonzero when any account needs review, without reverting
successful repairs. Review output contains account IDs, not credentials.

## Reviewed corrections

There is intentionally no owner-facing unlock endpoint. An operator must verify
that a requested rename or domain migration concerns the same business, record
the approval in the operational change log, and update the profile name/website
and approved hostname together in a database transaction. Keep `identityLockedAt`
and workspace confirmation intact. Clear a review reason only after resolving it.
Do not use this process to transfer an account to another business. Existing
historical identity changes cannot be reconstructed automatically from this schema.

## Verification

`npm run test:onboarding` includes isolated SQLite integration tests for legacy
repair, identity replacement/reset rejection, URL boundaries, ordinary edits,
stale requests, simultaneous confirmation and owner isolation. The tests create
their own temporary database; they never reset the configured application DB.

`npm run test:business-identity-api` starts an isolated development server and
checks real authenticated HTTP routes against a temporary SQLite database.
The deployment migration supports PostgreSQL, but PostgreSQL concurrency needs
a staging run against the target database before production rollout.
