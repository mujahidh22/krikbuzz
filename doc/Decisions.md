# Engineering decisions

Record the date, choice, rationale, cost and affected work. Add a superseding entry when a decision changes.

## 2026-12-25 · D001 · Runtime and storage

The user selected Express 5 and PostgreSQL. Keep the existing TypeScript, React/Vite and `ws` design. The relational store supports atomic match updates, unique picks and ordered replay. Express needs explicit validation and a separate WebSocket upgrade handler. [Architecture](architecture.md)

## 2026-12-25 · D002 · Session continuity

Keep the living records together in `doc/`. A short root `AGENTS.md` points agents to the latest handover when opening the repository. The first feature and bug records use the requested filenames and link to later individual records by stable ID. This keeps a single current summary while preserving a history for each change.

## 2026-12-25 · D003 · Dependency approval and rollback

The user approved the [planned stack](Constraints.md) as a group. Ask before adding any other direct dependency. Use built-in Node test, HTTP and filesystem APIs where possible. Start local Git history with a documentation-only commit so the initial code change has an identifiable rollback point. Keep the repository local.

## 2026-12-25 · D004 · F001 build and persistence

The initial build used Node 24 in Docker, a single npm lockfile and TypeScript compilation. D011 supersedes that lockfile layout. This avoids a global Node install. Isolate PostgreSQL 18 on the Compose network so existing Windows databases stay untouched. Use the approved pg driver, parameterized queries and versioned SQL files to keep transaction boundaries visible. Node's test runner and fetch exercise the real server without a testing library.

## 2026-12-25 · D005 · F002 deterministic scoring and history

Separate a pure delivery reducer from outcome selection. Tests supply exact deliveries. Keep a compact JSONB score projection on the match alongside the immutable ball log. Store the resulting transition on each closing ball to replay across innings without consulting today's state. Use the ordered ball log itself as the durable dispatch source for the initial ball-only feed. Separate outbox and worker tasks become necessary when additional event types arrive. This avoids duplicate writes during the first slice.

## 2026-12-25 · D006 · F003 ordered dispatch

Each socket uses a cursor and a highest requested sequence. During replay, new commits raise that target. A single drain loop reads contiguous ranges until caught up. The database log absorbs gaps so a slow phone needs no unbounded memory queue. Share each live event across its room, poll room heads for missed wake-ups and bound transport backlogs.

## 2026-12-25 · D007 · First match screen

Use the approved React DOM and Vite build alongside Express on one origin. Use a hand-drawn vector stadium and native CSS. Reserve only working interactions for this slice. Feed copy describes stored outcomes locally while the planned AI service remains pending.

## 2026-12-25 · D008 · Reconnect and closing scores

For B001, replay via HTTP from the saved cursor before resubscribing. Retain the cursor on transient errors. Only a confirmed 400 discards it. For B002, show the previous finish separately so it cannot be misread as a ball of the new innings. The browser and its regression tests exercise the same reducer.

## 2026-12-25 · D009 · Git ownership

The sandbox's initial Git directory had a different owner from the user workspace. Scoped Git commands were used for the first commits. Reassigned just the new `.git` directory to the existing project owner and verified ordinary Git status for that user. No global trust setting changed.

## 2026-12-25 · D010 · Deterministic recovery test

Allow the hub's batch reader to be provided by a test. Pause it with ES2024 `Promise.withResolvers` on Node 24 after sequence 42, while real PostgreSQL writes and WebSocket frames continue. This forces the race without relying on machine timing. Production still uses the shared database range query.

## 2026-12-26 · D011 · Independent npm projects

F004 supersedes D004's single lockfile. Each project owns its manifest, lockfile, TypeScript configuration, tests and environment. Keep the root Docker build and Compose network to preserve the existing same-origin URL, live socket path and named database volume. Use Node's built-in environment loader and Vite's existing proxy support.

## 2026-12-26 · D012 · Browser boundary

The browser previously imported the simulator for the demo rosters. Return both lineups with the match snapshot so the client can render either innings without importing server code. Keep a typed client view of the JSON it consumes and test recovery with independent fixtures. This trades a small snapshot addition for independent installation and deployment.

## 2026-12-26 · D013 · Separate development servers

The sandbox shell could not resolve the user's NVM-managed Node installation during F004. Provide an optional Compose override that runs both dev commands with source mounts and a consistent Node 24 runtime. Bind the dev database only on loopback port 5433, leaving the native Windows service alone. Vite forwards HTTP and WebSocket requests with the original browser host. Keep a single bundled app for the default Compose workflow.

## 2026-12-26 · D014 · Local development on Windows

Use the user's NVM-selected Node for local builds and tests. Run `npm ci` in each project to reproduce its locked dependency tree. Keep the Node 24 minimum and container images unchanged. When the bundled demo is running, use a disposable PostgreSQL instance for integration tests to avoid restarting the demo database or touching the Windows service.

## 2026-12-26 · D015 · Server-side sessions

Use Node's asynchronous Argon2id with a fresh salt and a versioned hash format. Raise the backend minimum to 24.7.0 for this API. Store SHA-256 digests of random bearer tokens for seven days. Resolve the role on each request so revocations and role changes apply immediately. Keep tokens in React memory to avoid persistent browser storage. Reload requires signing in again.

## 2026-12-26 · D016 · Prediction settlement

Lock the match for shared reads before inserting picks. Use the immutable final ball of each over as its result. Derive scores on demand so retries cannot credit points twice. The single server uses a small transactional outbox for room updates. Standings cost grows with participating fans.

## 2026-12-26 · D017 · Moderated chat

Use built-in fetch for an OpenAI-compatible endpoint. Supply secrets only in the backend. Serialize rolling admission under a user lock, then release the transaction before moderation. The room is read-only when no provider is configured. Reject ambiguous responses. Attempts count even on rejection.

## 2026-12-26 · D018 · Grounded match assistant

Use the pinned cycle and upper sequence for questions. Cross-check model labels against supported question forms and substitute facts in code. With no configured model, these same forms work locally. The model can only choose a line from templates specific to that delivery. Wording is intentionally constrained. Never send other deliveries or match context for commentary.

## 2026-12-26 · D019 · Scorecard and recovery

Keep the current game and previous finish for the detailed scorecard. Allow pausing the visible feed independently of score delivery. Keep the last score visible while offline and prevent new submissions. Recovery uses the in-memory cursor until a reload. Browser emulation does not establish physical-device or screen-reader compatibility.

## 2026-12-26 · D020 · Free OpenRouter model

Use the free Nemotron variant with short responses. Other candidates returned 429 or exhausted the 64-token budget. With 50 daily requests and roughly 34,560 daily deliveries, use an optional interval to spend about 24 requests per uninterrupted day on background commentary. Keep interactive requests independent. The default for other deployments remains full processing.

## 2026-12-27 · D021 · Native Windows verification

Use the user's new local PostgreSQL database for development and isolated schemas for automated tests. Keep the Docker volume independent. After two watcher-related disconnects, run the compiled backend while Vite continues serving source changes. Backend edits require an explicit rebuild and restart.

## 2026-12-27 · D022 · Free commentary and summaries

Hourly sampling left most deliveries without model wording. The free deployment now sets `LLM_CACHE_OUTCOMES=true` and interval zero. Share only an exact, validated template or selection of highlight IDs for equivalent facts. Substitute all names, runs and results from the current record. Persist choices and the daily limit of 24 background attempts in PostgreSQL so a restart cannot spend the allowance twice. Ask and chat share the provider quota but bypass this cap. A cache hit reuses an AI choice. For a fresh request per delivery, turn off reuse and supply enough provider capacity.

## 2026-12-27 · D023 · Device features

Use the production build's versioned static files and save just the public match in IndexedDB. A cached card can open offline, while an online cold start fetches the bounded snapshot. A reconnect after a disconnection uses the contiguous cursor. Use browser speech recognition on explicit action and let the fan review the transcript before submission. Recognition availability and audio processing depend on the browser.

## 2026-12-27 · D024 · Wicket alerts

Use the browser Push API with Node's ES256 signing and an empty push. This fits the approved dependencies. Persist one VAPID identity per database. Restrict destinations to supported push services and fetch the short-lived inbox over the same origin. Authorize opt-in with a fan session. The browser's private subscription URL lets it receive public scores and opt out after logout. Never log that URL. A delivery transaction queues one row per subscriber. This is appropriate for the demo. At large subscriber counts, move fan-out to a separate job after commit.

## 2026-12-27 · D025 · Render free tier

Build one same-origin Docker web service and one private PostgreSQL instance in Singapore. Keep API keys out of the Blueprint and local history on the user's machine. Free hosting can sleep and the database has a limited lifetime. This is a demo release. Redis is out of scope by request.

## 2026-12-27 · D026 · Timing and test isolation

A [3,335 ms gap](bugs/B006-simulator-gap.md) justified a two-second writer interval. Keep the existing three-second delivery limit and one-second fan-out limit. Use timestamp headers on health and snapshots to estimate clock offset. The live harness measures offset before and after a remote run, includes uncertainty in its upper bound and optionally writes a new JSON receipt file without overwriting old evidence. Limit concurrent backend test files to two. Two integration cases had timed out during concurrent local builds. They passed with the same deadlines and fewer simultaneous PostgreSQL schemas.

## 2026-12-27 · D027 · Test lifecycle

The database fixture now runs registered dependent cleanup in reverse order before closing its PostgreSQL pool. This preserves useful error logging during operation and fixes [B007](bugs/B007-fixture-shutdown.md) without changing the production shutdown path.

## 2026-12-27 · D028 · Reviewer setup and test access

Keep the [README](../README.md) at the repository root so GitHub displays setup, test access and feature status. Link both projects' existing environment templates to preserve separate configuration. Give reviewers two local signup examples and use the role CLI for an operator they control. This avoids publishing a shared admin password or seeding accounts on hosted databases. Separate the development AI log from runtime model use and label cached selections explicitly.
