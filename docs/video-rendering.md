# Video rendering (phase 4)

Saved, validated storyboards can now be rendered from **Media → Video storyboards**. Choose 720p or 1080p, optionally confirm saved captions, and render. Progress, cancellation, retry, preview and MP4 download are available on the same page. Finished exports are stored as inspected media-library assets. Unsaved edits must be saved first; active jobs block storyboard edits/deletion.

## Run the worker

The web application only enqueues work. Run a separate persistent Node process with FFmpeg and FFprobe installed:

```sh
npm run db:migrate-render-jobs
npx prisma generate
npm run worker:media
```

`npm run worker:media:once` processes at most one available job, useful for a deployment smoke check. Use Node 20.3+ (for `AbortSignal.any`). The existing environment loader reads `.env*` from the repository root. `FFMPEG_PATH` and `FFPROBE_PATH` can explicitly locate the binaries; PATH and the existing Windows discovery are also supported.

Run the web app and worker against the **same database and media storage**. With local storage, both must share `MEDIA_LOCAL_DIR` (default `public/uploads`), and the web server must serve that directory at `/uploads`. For separate hosts, use the existing S3 configuration (`S3_BUCKET`, region, credentials, optional `S3_PUBLIC_BASE_URL`) on both. Do not use ephemeral serverless storage for this worker. A serverless web deployment can enqueue jobs, but the worker must run on a persistent host. No worker is automatically started by `next dev` or the HTTP API.

In production, supervise the process with automatic restart and logs, install fonts (DejaVu Sans/Serif/Mono recommended), and provision CPU, memory and temporary disk. Each worker processes one job at a time. Multiple worker processes share the durable queue. Apply the additive migration to each deployed database using its matching generated Prisma provider before releasing the new web routes. The migration supports SQLite and PostgreSQL; PostgreSQL execution has not been integration-tested here.

## Composition

- H.264/yuv420p MP4, 30 fps, AAC stereo/48 kHz, fast-start playback; max 25 MB.
- 9:16, 1:1 and 16:9; the chosen resolution sets the short edge (1080 → 1080×1920, 1080×1080 or 1920×1080).
- Validated clip trims, image orientation, contain/cover framing and crop anchors, slow image zoom, cuts and 300 ms incoming fades. Fades do not overlap scenes or shorten the planned duration.
- Timed approved text rendered to PNG before encoding; business colors, name, CTA and optional logo on the final three-second end card.
- Muted scenes receive a silent audio track; original audio is resampled, volume-adjusted and faded at boundaries. No music or voiceover generation.
- Optional saved WebVTT captions are parsed, bounded, clipped to the chosen source range and burned in only after user confirmation. Invalid, overlapping, out-of-bounds or overly dense captions fail rather than being guessed. Existing automatically generated caption timing may need correction before export.

Source bytes and metadata are rechecked before rendering. The saved revision, approved business context and asset snapshot are checked again before publication. FFmpeg receives compiler-owned filters and paths with `shell: false`; user text never enters an FFmpeg expression. Every export is probed for dimensions, duration and audio, with a measured thumbnail saved alongside it. Frame/audio quantization permits up to 150 ms output-duration tolerance.

## Queue guarantees and operations

`RenderJob` stores the immutable plan/context/assets/options snapshot and a unique request hash. Repeating the same request returns the same job. A user may have three active jobs. Owner checks apply to listing, creation and control; internal lease and storage details are not returned by the API.

Workers claim jobs using serializable transactions and unique lease tokens. Leases last 90 seconds with five-second heartbeats. Expired workers cannot renew or publish. A replacement worker retries an expired lease; transient failures retry with backoff, up to three attempts. Each encoding subprocess has a two-minute limit and a complete attempt has a ten-minute limit. Explicit retry is available after failure/cancellation if the saved sources still match. Cancelled running jobs abort at the heartbeat; after worker death they are finalized when their lease expires.

Output storage keys include the unique attempt token. Artifact references are recorded before upload, so retries and periodic terminal-job cleanup can remove abandoned outputs. Local temporary files are removed after each attempt. Publication inserts the media asset and succeeds the job in one transaction. Logs retain detailed worker errors; clients receive bounded actionable messages. Monitor queued age and failed jobs in the database and worker logs; a queued job requires an online worker.

## Validation

`npm run test:render` covers queue ownership/idempotency, concurrent claims, lease fencing/recovery, attempt limits, cancellation, caption validation, and real FFmpeg exports across all three formats (including 30 seconds, image zoom, logo, original clip audio and captions). `npm run test:business-identity-api` covers authenticated queue/control routes and active-project guards alongside phases 1–3. Live S3 and a deployed multi-host worker require environment-specific smoke testing.
