# Video storyboard planner (phase 3)

Open **Media → Plan a video ad**, or the equivalent link from Ads. Select inspected
media, an objective, a 15/30-second duration, a format, CTA, optional confirmed offer,
audio preference and optional inspected logo. Generate an AI plan or explicitly
choose a template. Plans persist as drafts and can be reopened and edited.

The editor supports ordering, source selection, clip ranges, scene durations,
framing, simple image motion, cut/fade transitions, approved on-screen copy and text
timings. It shows original source previews, not rendered footage. Rendering, worker
jobs, generated footage, narration and publishing are outside this phase.
Phase 4 now adds [video rendering and background jobs](video-rendering.md) to this editor;
generated footage, narration and publishing remain outside that implementation.

## Validation contract

- Version 1 is a strict JSON schema. No extra fields, commands, filters, paths or
  media URLs are accepted. Assets are referenced by selected, owned database IDs.
- All sources must belong to the confirmed business, have storage and measured
  metadata, and be ready. Videos must be at least one second long. Sources currently
  used by a draft cannot be deleted until that draft is deleted.
- Plans contain 2–8 scenes, each 1–10 seconds, followed by a 3-second end card.
  Scene durations plus end-card duration must equal the requested duration exactly.
- Clip lengths equal scene durations and cannot exceed measured video duration.
  Cut transitions use 0ms; fades use 300ms inside the incoming scene's duration.
  A renderer must preserve this timing convention rather than subtract overlaps.
- On-screen text must match the approved copy catalog exactly. It may reference
  the saved name, short services/location, the explicitly confirmed offer or CTA.
  Long profile facts are omitted rather than truncated into misleading claims.
  The LLM cannot invent testimonials, prices, guarantees or other new claims.
- Owner confirmation records the origin of an offer; it is not independent factual
  verification. Bradley checks block flagged displayed copy, but remain internal
  heuristics, not Meta approval or a complete policy assessment.
- Audio is silent or comes from a measured audio-bearing video when the brief
  allows it. No external music or audio URLs are accepted. Still-image motion and
  crop choices are restricted enums. End-card branding is resolved server-side.

The planner uses technical metadata, not visual scene analysis. Users must inspect
the actual content and framing. Website text, media data and offers are untrusted
data inside the model's user message; system instructions are sent separately.

## Bounded AI workflow

The planner reuses configured Gemini/Groq models and `USE_MOCK_AI`. Each provider
call has an 18-second timeout, SDK retries are disabled where configurable, and the
planning deadline is 40 seconds. One invalid-output repair is allowed. The response
must be valid JSON and pass the same server validation as user edits.

Disabled/unavailable AI, malformed output or invalid plans produce a clearly
labelled, validated template. If even a template is impossible or the source copy
is blocked, the API returns an actionable error without creating a project. Model
errors and raw provider responses are not exposed to users. Provenance includes
provider/model, number of planning attempts and fallback explanation.

## Persistence and future rendering

`VideoProject` stores the brief, validated plan, business/media snapshot and its
fingerprint, provenance, revision and validation timestamp. `VideoProjectAsset`
stores source associations. Generation rechecks the context before committing;
updates require the current revision and unchanged business/media context. Reads
flag stale plans. Deleting a project preserves its media.

Future rendering **must** reload the owning business and sources, recheck the
fingerprint, run `validateStoryboard` again and compile only allowlisted operations.
A stored `validatedAt` is historical evidence, not permanent permission to render.
Text must be escaped/handled as text by the renderer, never interpolated as shell
commands or unrestricted FFmpeg filters.

## Rollout and checks

Back up the target database, generate the client for the configured database and
apply the idempotent additive migration before starting the updated application:

```sh
node scripts/prepare-db.mjs
npm run db:migrate-storyboards
npm run test:storyboards
npm run test:business-identity-api
```

SQLite migration and concurrency are tested locally. PostgreSQL and live AI-provider
availability require staging verification. Automated provider tests use controlled
responses and do not spend live API credits. The HTTP tests force mock AI and check
draft creation, ownership, claims, revisions, stale inputs and the editor page.
