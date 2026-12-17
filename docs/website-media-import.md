# Website media import and inspection

The Media page can scan the account's confirmed business website, preview discovered
images/direct videos, select up to ten files, confirm usage rights and import them
sequentially. Each file has its own request and result, so partial failures can be
retried without duplicating successful imports. No advertisements are generated or
published by this workflow.

## Boundaries

- Discovery: at most four same-business pages, forty candidates and twenty seconds.
- Files: JPEG, PNG, non-animated WebP, MP4 and WebM; maximum 25MB each.
- Video inspection: FFprobe and FFmpeg required; maximum ten minutes and 8192 pixels
  per side. Images are decoded with a forty-megapixel limit.
- Inline data, tracking pixels, SVG/GIF, streaming manifests, embedded video players,
  authenticated pages and JavaScript-only content are not imported.
- Linked CDN files are accepted only through signed, fifteen-minute selections
  issued from the approved website scan. CDN hosts never become business domains.
- Requests validate public IPv4 DNS results, pin the validated address, recheck
  redirects, retain media query strings, reject cross-host redirects and enforce
  response size/time limits. Some CDNs with cross-host redirects need manual upload.
- Preview/import requires the authenticated owner and rechecks the business lock.
  Preview URLs cannot be used by another account. Set a shared `JWT_SECRET` on
  deployed instances; without it, local selections last only for the current process. Rights confirmation is required
  on each import request; discovering a file does not establish usage rights.

## Stored data

New uploads and imports are inspected from their bytes, regardless of filename or
supplied MIME type. Original bytes are retained. Stored metadata includes detected
type, dimensions, exact duration in milliseconds, audio presence, rotation, SHA-256,
byte size, inspection date and a thumbnail. `durationSec` remains a rounded-up
compatibility field. Video variants now use measured output metadata.

Imports record the owning business, final source URL, source page, import date and
rights confirmation date. A unique `(userId, contentHash)` key deduplicates newly
ingested originals within each owner, including concurrent imports. An identical
file already uploaded is reused with its original provenance. Other owners get
independent assets. Derived variants retain independent identities and their parent
and website provenance.

Existing assets are associated with the owner's current business during migration;
this does not reconstruct historical business identity. Their historical metadata
is marked unverified in the UI. Use **Inspect original file** to measure a stored
asset and create a thumbnail. Missing originals must be uploaded again. Historical
assets without hashes are not automatically deduplicated or deleted.

## Rollout and verification

Back up the target database, then generate the client for the configured provider
and apply the additive migration before starting the updated app:

```sh
node scripts/prepare-db.mjs
npm run db:migrate-media-provenance
npm run test:media
npm run test:onboarding
npm run test:business-identity-api
```

The migration adds fourteen nullable fields, a foreign key and a unique index. It
is idempotent and supports SQLite/PostgreSQL; no media files are changed. PostgreSQL
and S3 should be verified in staging before deployment. Full video inspection needs
a host with FFmpeg/FFprobe; image import works independently. This phase still uses
bounded requests, with durable rendering workers reserved for the later phase.

Tests use isolated databases and media directories. They cover discovery/CDN
provenance, DNS/redirect/stream limits, selection tampering/expiry, real image/video
inspection, concurrent deduplication, owner isolation and authenticated API guards.
