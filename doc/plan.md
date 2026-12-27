# Krikbuzz Live implementation plan

**Status** — Core features, summaries, the offline scorecard, voice input and wicket alerts are implemented locally. Free Render configuration is ready for account review. Public timing and physical-device checks remain open. See the [current handover](Handover.md). Use the [system architecture](architecture.md) for module boundaries, data flows and contracts.

[Build order](#build-order) · [Setup](#setup-and-smoke-checks) · [Test plan](#test-plan) · [Worked over](#worked-over) · [Latency test](#live-delivery-baseline) · [Release](#release-checklist-and-walkthrough)

**Goal** — A fan can open `demo` on a phone, follow every delivery, lose connectivity, and return to an accurate score and complete feed. Predictions, chat, and AI features must keep working independently of the delivery clock.

**First working demo** — Start `demo` automatically, show a live score on a phone, disconnect, then recover every missed ball. Run the 50-client test on this version and repeat after predictions, chat and AI are integrated.

## Build order

Mark each milestone complete only after its checks pass. [Feature records](Feature.md) and [bug records](Bug.md) preserve the evidence. Keep each milestone runnable and commit it with passing tests. The current scope includes the browser bonuses and G2. G1 is excluded by request.

| Done | Order | Deliverable | Completion check |
| --- | --- | --- | --- |
| ☑ | 1 | TypeScript projects, Express 5, Compose, PostgreSQL migrations, API contracts, seed, health, CI definition | Clean local startup, health and idempotent seed verified in [F001](Feature.md). [Hosted CI passed on the release](https://github.com/mujahidh22/krikbuzz/actions/runs/52108854208). |
| ☑ | 2 | M2 scoring library, automatic simulator, match reads, snapshot, replay | Compare the hand-checked over with stored projections and replay. Verify multiple loops, restart, and recovery after a failed transaction. |
| ☑ | 3 | M3 socket hub and first mobile score/feed screen | [F003](features/F003-live-screen.md) passed local browser checks and 5,000 ordered frame receipts. Sustained pressure and room isolation passed locally. Public timing is deferred to release. |
| ☑ | 4 | M1 signup, login, sessions, protected simulation endpoint | Test valid and invalid credentials, duplicate signup, role injection, and 401/403 responses. Verify fan denials leave simulator state unchanged. |
| ☑ | 5 | M4 prediction transactions, settlement, leaderboard and UI | Prove uniqueness, first-ball locking, exact bucket edges, void handling, live updates, and retry safety. |
| ☑ | 6 | M5 chat history, live events, limiter and AI moderation | [F007](features/F007-chat.md) passed local fixture checks and the free model allowed benign text and blocked an insult. |
| ☑ | 7 | M6 commentary jobs and grounded Ask | [F008](features/F008-match-assistant.md) passed deterministic tests and real-provider smoke checks. [F010](features/F010-delivery-coverage.md) covered all 399 locally stored balls using validated and reused model choices. |
| ☐ | 8 | M7 responsive UX, accessibility and recovery | [F009](features/F009-match-ux.md) covers browser widths, keyboard, accessibility tree and offline recovery. Hands-on device and screen-reader verification remain open. |
| ☐ | 9 | Mandatory release and walkthrough | [Local integrated benchmark](features/F009-match-ux.md) passed. [F015](features/F015-render.md) covers the free Render configuration. The public URL is still pending. |
| ☐ | 10 | Offline PWA scorecard | [F012](features/F012-offline.md) passed a desktop Chrome offline reload and game rollover. A physical phone remains to be checked. |
| ☑ | 11 | G2 innings highlights | [F011](features/F011-innings.md) checked three supported highlights per innings. |
| ☐ | 12 | Voice Ask and wicket push | [F013](features/F013-voice.md) and [F014](features/F014-wickets.md) passed simulated checks. Verify physical speech recognition and delivery on a subscribed phone. |

### Workspace layout

[Backend and frontend split](features/F004-project-split.md) defines two independent npm projects. Run npm commands inside the relevant folder. The repository root coordinates Docker, CI and documentation.

| Path | Responsibility |
| --- | --- |
| `backend/src/` | Express, WebSocket hub, scheduler, request contracts, domain scoring and PostgreSQL access |
| `backend/db/migrations/` | Versioned SQL migrations, applied automatically on startup |
| `backend/tests/` | API, scoring, database, hub and live load tests |
| `frontend/src/` | React UI, browser-facing types, live state, replay and reconnect logic |
| `frontend/tests/` | Browser recovery and game rollover fixtures |
| `backend/` and `frontend/` | Each has its own `package.json`, `package-lock.json`, `tsconfig.json`, local `.env` and tracked `.env.example` |
| Root | Multi-stage `Dockerfile`, `compose.yaml`, optional `compose.dev.yaml`, CI and `doc/` |

## Setup and smoke checks

Choose one workflow at a time. Compose keeps PostgreSQL in a named volume. Native PostgreSQL uses its own database and history. Switching between them does not transfer data. Startup runs migrations and seeds only a missing demo.

### Combined app

Run from the repository root with Docker Desktop running. The combined app works on a clean clone without either local environment file.

```powershell
docker compose up --build --wait
docker compose exec -T app npm test
Invoke-RestMethod -Uri http://127.0.0.1:3100/api/health
```

Open [the bundled match](http://127.0.0.1:3100/). The Docker build runs the frontend tests and builds both projects. The test command above runs the backend suite in isolated schemas. An optional `docker compose exec -T app npm run db:setup` repeats initialization. Stop with `docker compose down`.

### Separate servers in Docker

Use this for development without installing Node on the host. Run these commands from the root.

```powershell
docker compose -f compose.yaml -f compose.dev.yaml up --build --wait
docker compose -f compose.yaml -f compose.dev.yaml exec -T frontend npm test
docker compose -f compose.yaml -f compose.dev.yaml exec -T app npm test
```

Open [the Vite server](http://127.0.0.1:5173/). Express serves the API on port 3100. Vite proxies `/api` and `/ws` to `app:3100`. Both containers mount the source folders. Rebuild after changing packages. Stop with `docker compose -f compose.yaml -f compose.dev.yaml down` before switching to the combined app.

### Separate servers with local Node.js

Run `node --version` in the terminal you will use for development. If you use NVM, `nvm current` shows the selected version. Use Node.js 24.7.0 or newer for built-in Argon2id. The frontend alone supports Node 24. The Docker workflows above use Node 24 independently of your local selection. Run `npm ci` on first setup and after lockfile changes.

For a fresh checkout, create only missing environment files. If using an existing development database, configure `backend/.env` with its URL and skip the Docker database command. Use a dedicated development database because the backend tests create and drop temporary schemas.

```powershell
if (!(Test-Path backend/.env)) { Copy-Item backend/.env.example backend/.env }
if (!(Test-Path frontend/.env)) { Copy-Item frontend/.env.example frontend/.env }
```

For the Windows setup, point `DATABASE_URL` in `backend/.env` at the existing `krikbuzz` database on `localhost:5432`. Docker is unnecessary in this mode. To use the example URL on port 5433 instead, run `docker compose -f compose.yaml -f compose.dev.yaml up -d --wait db` at the root.

In the first terminal, from the root, run the API. Use the compiled entry point for uninterrupted tests because the Windows watcher can restart on unrelated file activity. See [B005](bugs/B005-windows-watch.md).

```powershell
Set-Location backend
npm ci
npm run build
npm start
```

In a second terminal, from the root, run Vite.

```powershell
Set-Location frontend
npm ci
npm run dev
```

Both projects support `npm run build` and `npm test`. The backend also supports `npm start` after building and `npm run db:setup`. The frontend supports `npm run preview` after building. In separate-server mode, open the browser on the Vite port. The API port alone does not serve the UI. See [environment settings](architecture.md#configuration-boundary) for the defaults and overrides.

### Accounts

Register a fan in the UI. For local operator access, run `npm run role -- fan@example.test admin` from the backend against the intended database, substituting the registered address. To demote, replace `admin` with `fan`. For the bundled app use `docker compose exec -T app npm run role -- fan@example.test admin`. The API checks roles on each request. A page reload clears the in-memory token. Sign out to revoke it immediately.

### Model configuration

Set `LLM_BASE_URL` (including the provider's version path), `LLM_MODEL` and `LLM_API_KEY` in `backend/.env`. The adapter adds `/chat/completions`. Use HTTPS for remote endpoints. Loopback servers can omit the key. Use named entries on separate lines. A bare secret can appear in a configuration parse error. Restart the native backend or run `docker compose up -d --force-recreate app` after changes. Chat stays read-only until a moderation provider is configured. Never put credentials in the frontend or commit them. Without model settings, Ask uses a small set of supported question forms and the feed shows local descriptions. Each new ball creates a job. Enabling a provider also runs the pending queue, so check quotas and cost first. Migration 007 creates missing jobs for old balls and completed innings.

The free setup in `backend/.env.example` uses [NVIDIA Nemotron 3.5 Lightning](https://openrouter.ai/nvidia/nemotron-3.5-lightning:free) with `LLM_REASONING_EFFORT=none` for short replies. Set `LLM_CACHE_OUTCOMES=true` and `LLM_COMMENTARY_INTERVAL_MS=0` to process every ball. Repeated outcomes reuse a model-selected template. Summaries can reuse the same three categories for equivalent innings. Names and numbers always come from the current records. Background cache misses use up to 24 requests per UTC day per database. A new outcome may wait for quota or retries. The [provider limits](https://openrouter.ai/docs/api_reference/limits) also cover Ask and chat. Disable reuse only with capacity for fresh requests across all jobs.

### Check the public API

After deployment, use the actual origin in a PowerShell session. These commands only read public endpoints.

```powershell
$origin = Read-Host 'Enter the deployed HTTPS origin without a trailing slash'
Invoke-RestMethod -Uri "$origin/api/health"
$first = Invoke-RestMethod -Uri "$origin/api/matches/demo/snapshot"
Start-Sleep -Seconds 4
$history = Invoke-RestMethod -Uri "$origin/api/matches/demo/balls?since=$($first.lastSeq)"
$history.balls | Select-Object seq, recordedAt, score
```

Expect an OK health result and at least one new delivery. Confirm that the first returned sequence equals the saved cursor plus one. Health alone cannot establish live delivery.

### Watch a delivery

Once the application is running, open its page and run this read-only example in the browser console. It starts from a fresh snapshot and closes after receiving the first new ball. The full client adds [gap detection and reconnection](architecture.md#client-recovery).

```javascript
(async () => {
  const response = await fetch("/api/matches/demo/snapshot")
  if (!response.ok) throw new Error("Snapshot unavailable")
  const { lastSeq, score } = await response.json()
  console.log("Snapshot", lastSeq, score)

  const url = new URL("/ws", location.origin)
  url.protocol = location.protocol === "https:" ? "wss:" : "ws:"
  url.searchParams.set("matchId", "demo")
  url.searchParams.set("since", String(lastSeq))

  const socket = new WebSocket(url)
  socket.onmessage = ({ data }) => {
    const event = JSON.parse(data)
    if (event.type !== "ball") return
    console.log("Expected", lastSeq + 1, "Received", event.seq, event.score)
    socket.close()
  }
  socket.onerror = () => console.error("Unable to watch demo")
})()
```

## Test plan

| Layer | Environment | What it proves |
| --- | --- | --- |
| Unit | Pure domain functions and fixed deliveries | Score arithmetic, strike, wickets, innings transitions and prediction points |
| Integration | Isolated PostgreSQL, real transactions, controllable provider | Lock order, uniqueness, leases, rollback and outbox durability |
| Contract | Black-box HTTP and WebSocket clients against a configurable base URL | All [11 required routes](architecture.md#required-routes) retain their expected paths and response keys |
| Browser | Mobile and desktop viewports, network interruptions and keyboard input | Fan journeys and recovery |
| Live | External load harness, HTTPS/WSS and configured model | Latency, replay, moderation and actual commentary coverage |

Run the deterministic layers in continuous integration without provider secrets. Keep destructive crash tests on an isolated deployment. On a public link, use designated test accounts and keep artificial admin deliveries out of the timing baseline.

### Mandatory checks

| Area | Scenario and required observation |
| --- | --- |
| M1 · 10 points | Sign up, log in, reject duplicate email and role injection. An expired token yields 401. A fan receives 403 on simulate. A test admin can add one delivery. |
| M2 · 12 points | Reproduce the [eight-attempt over](#worked-over). Expect 14/1, six legal balls, 14.00 run rate, three extras and A leading with nine. Rebuild from history and compare after each ball. |
| M3 · 20 points | Run the live baseline and recovery scenarios below. Verify room isolation and an uninterrupted sequence across two cycles and a restart. |
| M4 · 15 points | Test totals 0, 5, 6, 10, 11 and the [nine scoring combinations](architecture.md#predictions-and-standings). Race duplicate picks and the first attempt in both lock orders. A completed final over counts. An unfinished chase over is void. |
| M5 · 10 points | Submit six concurrent benign messages from one user across connections. Expect five accepted and one 429. At ten seconds retry successfully. Test abusive text separately and verify 422, no database message and no room event. |
| M6 · 18 points | Verify per-ball grounded commentary, pinned answers, tied leaders, unknown names, unsupported questions and outages. |
| Engineering and M7 · 15 points | Retain CI and contract reports, documented setup and revision history, mobile walkthrough and accessibility evidence. |

Also assert exact health JSON, signup and login keys, a visible live `demo` and all three bucket strings. Compare HTTP replay for omitted `since`, zero, a prior cycle and the current head. Freeze the clock for empty-history assertions. Exercise malformed and future cursors before upgrade.

### Worked over

Start at 0/0 with A on strike and B at the other end. Use these exact events as independent expected values in scoring, replay, prediction, and Ask tests.

| Seq | Event | Score | Overs | Next striker |
| ---: | --- | ---: | ---: | --- |
| 1 | Wide | 1/0 | 0.0 | A |
| 2 | No-ball plus four off A's bat | 6/0 | 0.0 | A |
| 3 | A takes a single | 7/0 | 0.1 | B |
| 4 | Dot | 7/0 | 0.2 | B |
| 5 | B runs two | 9/0 | 0.3 | B |
| 6 | B bowled | 9/1 | 0.4 | C |
| 7 | One bye | 10/1 | 0.5 | A |
| 8 | A hits four | 14/1 | 1.0 | C |

The wide locks over 1 immediately. A leads with 9, B has 2, C has 0, and extras contribute 3. The run rate is 14.00. Picks for `0-5`, `6-10`, and `11+` earn 0, 3, and 10 points respectively. Replaying after sequence 5 must yield exactly 6, 7, 8 and the same final score. In a separate chase needing one, the opening wide ends the game at 1/0 with zero legal balls and a void over.

Also test a tie, all out, an over starting with a no-ball, odd runs on the last legal ball, and a chase ending on the sixth legal delivery. Use a seeded generator and compare stored projections with replay after restarts.

### Live delivery baseline

Run `npm run test:integrated` from the backend with the development database available. The benchmark starts its own loopback API, creates an isolated schema, injects a delayed provider fixture, sends predictions and chat, and measures 50 clients with one additional stalled socket. It stops the simulator and waits for the remaining commentary jobs. No real provider key is required.

For a local run against the bundled app, leave the app running and execute `docker compose exec -T app npm run test:live`. It measures 50 clients over 100 automatic deliveries using the server container clock. This takes about four minutes. Avoid restarting the service during a baseline. The public release test below also requires external timing and separate recovery evidence.

1. Record the revision, host region, topology, public URL, test time and clock uncertainty. Use a harness outside the deployment network. Measure server-to-client clock offset before and after the run.
2. Connect 50 named clients from a recent cursor. Finish replay and record raw frame arrivals before any client deduplication. Obtain the current head `S` from HTTP after all clients are ready.
3. Freeze the client list and collect `S+1` through `S+100` with a 310-second deadline. Store client ID, match, sequence, original `recordedAt` and full-frame receipt time. Keep other event types out of the ball count.
4. Fetch the matching HTTP history interval. Verify it contains exactly 100 contiguous sequences. Compare each client's arrival order against that history. Do not sort away reordering or drop a failed client.
5. For each frame subtract the server timestamp expressed on the client clock from its receipt time. Report p50, p95, p99, maximum, worst client, uncertainty and maximum ball gap. If clock error prevents a verdict, improve synchronization and rerun.

**Pass criteria** — Exactly 5,000 distinct client/sequence pairs with one ball frame each. No gaps, duplicate frames, reordering or unexpected disconnects. Maximum adjusted latency plus uncertainty must be below 1,000 ms. Maximum delivery gap must be at most 3,000 ms. A reconnect cannot retroactively pass a failed baseline.

Repeat under prediction bursts, chat activity and a delayed AI provider. Add one stalled reader outside the measured 50. Observe at least one game boundary, extending the run separately if needed.

Measure `recordedAt` immediately before commit and preserve it on replay. Log server dispatch timing separately. Spot-check the delay until the score is visible on a phone.

### Recovery and fault injection

| Intervention | Expected evidence |
| --- | --- |
| Disconnect after 41. Commit 42–45. Pause replay after 42 and publish 46–47. | Exactly 42–47 followed by live 48. Verify across rollover too. |
| Disconnect ten clients for five deliveries | Each resumes from its own applied sequence. Measure catch-up separately. The remaining 40 retain their live threshold. |
| Drop commentary for 41 while the fan is offline, with no later ball | Refresh of the pending line succeeds even though replay returns zero balls. |
| Roll back a delivery halfway through its transaction | No new visible ball, job, event or sequence gap |
| Crash after commit and before dispatch | A retry or head reconciliation repairs delivery without double scoring |
| Stop a worker after leasing a job | Expired lease is reclaimed. Only one validated line is stored per ball. |
| With G1, pause Redis delivery and restart one API instance | Clients recover on the other instance. Verify one scheduled writer and compare both rooms to PostgreSQL history. |

In the two-instance test, confirm both APIs actually serve fans before interrupting one.

### Provider checks

Run a live sample spanning a completed over. Compare committed sequences with validated AI result keys after the queue drains. Record pending, rejected, fallback, duplicate and missing results separately. Require one validated line per ball.

Simulate one minute of provider downtime in staging. With reuse disabled expect about 30 pending lines, uninterrupted scoring and no unmoderated publication. Check recovery while new jobs arrive. Ask the same question at fixture sequences 5 and 8, test a question spanning a rollover and challenge the classifier with invented entities and instructions to fabricate a number.

### Browser and accessibility

Test at 320 px, 360 px, tablet and desktop sizes. Complete signup, prediction, standings, chat and Ask via keyboard. Check visible focus, touch targets, screen-reader announcements, contrast, reduced motion and restored drafts. Interrupt the network during a prediction and verify no automatic duplicate submission.

**Bonus features (up to 30 extra points)** — Verify offline reload followed by catch-up, exactly three supported summary highlights, push opt-in and unsubscribe, and voice permission denial with typed fallback. Record browser and device details.

## Free Render setup

1. [Open the Krikbuzz Blueprint on Render](https://render.com/deploy?repo=https://github.com/mujahidh22/krikbuzz) or choose **New → Blueprint** in the [dashboard](https://dashboard.render.com/). Connect `mujahidh22/krikbuzz`, choose `main` and leave the path as [render.yaml](../render.yaml). Verify exactly one **free** Docker web service and one **free** PostgreSQL database in Singapore. Stop if a paid resource appears.
2. Enter the OpenRouter key in Render's secret prompt for `LLM_API_KEY` and click **Deploy Blueprint**. Keep it off GitHub. The [Blueprint](https://render.com/docs/blueprint-spec) supplies the internal database URL and free model settings. Render supplies the port. The first boot migrates and seeds a fresh database. Local users and match history stay local.
3. After deployment, open the assigned HTTPS origin, check `/api/health`, then watch `demo` through at least one transition. Confirm the WebSocket upgrade and replay from a previous sequence. Review the deployment's logs for errors without exposing secrets.
4. From `backend/`, set `BASE_URL` to the service origin and optionally set `REPORT_PATH` to a new local file such as `dist/render-receipts.json`. Run `npm run test:live` from outside the service network. The harness calibrates the clock using the health response header at the beginning and end, reports a conservative maximum, checks 5,000 receipts and compares reconnect replay with HTTP.
5. On a supported phone, open the production site online once. Confirm offline reload, tap **Ask → Speak**, review the transcript and submit. Sign in and turn on **Wicket alerts**, background the app, verify a dismissal opens the match, then turn alerts off. Repeat with permission denied. Test with TalkBack or VoiceOver.

[Render free limits](https://render.com/docs/free) include sleep after 15 minutes without inbound traffic, a shared monthly allowance of 750 service hours, and a 1 GB PostgreSQL database expiring after 30 days with no managed backups. Export data before expiry. The scheduler pauses while asleep and resumes from the last committed sequence. This free setup cannot guarantee continuous unattended simulation.

## Release checklist and walkthrough

**How to explain replay.** The client remembers the last contiguous sequence. The hub registers the viewer before rechecking the head. It sends missed rows in order and raises the target if a live ball arrives during replay. HTTP catch-up and socket delivery use the same stored sequences.

**How to explain AI accuracy.** Ask pins the cycle and sequence, validates an allowed intent and renders facts in code. Unsupported questions are refused. Commentary and highlights accept only allowed choices. The templates never supply a player's total or a match result.

**At 100,000 fans.** One 1 KB ball frame implies about 100 MB of socket writes within a second. Measure network capacity, event-loop lag, connection memory and simultaneous replay load first. Wicket fan-out also needs to move outside the scoring transaction at that scale. These are estimates. See [capacity](architecture.md#capacity-at-100000-fans).

Save raw receipts, HTTP comparison data and the summary together by revision. Include provider coverage, refusal examples, a replay trace and mobile captures. Mark skipped checks explicitly and remove credentials, private messages and authorization headers from all artifacts.

- [ ] Record verified setup instructions, the revision, public application URL and health link in this plan. Link the [API contract](architecture.md#http-api-contract) and [deployment procedure](architecture.md#deployment-and-operations) in the handoff.
- [ ] All mandatory endpoints pass on the live URL. No special headers, seeded evaluator account, or manual simulator start is required to watch `demo`.
- [ ] Demonstrate a fan signup, prediction and settlement, leaderboard update, allowed chat, blocked chat, and fan denial on simulate.
- [ ] Disconnect a phone, record its cursor, let several balls pass, reconnect, and compare the recovered feed with the HTTP sequence list. Explain buffering and the replay boundary.
- [ ] Ask for the top scorer, show the supporting stored figures, then ask an unanswerable question. Explain intent validation and code-rendered facts. Show commentary arriving without delaying a ball.
- [ ] Present the 5,000-pair baseline, recovery trace, and AI coverage report. Explain likely capacity limits at 100,000 fans and distinguish estimates from measurements.
- [ ] Show completed optional features on the deployed app. Document provider outages, remaining limitations, and any skipped tests honestly.
