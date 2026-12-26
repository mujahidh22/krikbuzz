# Krikbuzz Live handover

Read this first. Replace stale state after each verified change.

## Current state · 2026-12-26

- **Windows runtime** — NVM selects Node.js `v26.15.1` with npm `11.21.3`. Use `node.exe` and `npm.cmd` locally. Both projects have their own installed dependencies. Docker still uses Node 24.
- **Running locally** — [Bundled match](http://127.0.0.1:3100). Run `docker compose up --build --wait` at the root. [F004](features/F004-project-split.md) split `backend/` and `frontend/`. Each owns a local `.env`, tracked `.env.example`, manifest, lockfile, TS config and tests. [Setup](plan.md#setup-and-smoke-checks) covers Docker and local development.
- **Done** — [F001](Feature.md) startup, [F002](features/F002-live-match.md) scoring, snapshots and persistent replay, [F003](features/F003-live-screen.md) local live feed. See [execution flow](Flow.md) and [rollback points](Rollback.md).
- **Verified** — Both builds and all 23 tests passed on Windows and Docker. The bundled demo retained all 4,223 pre-rebuild balls. The isolated `krikbuzz-check` database on port 5433 is stopped. The latest integrated local run recorded 5,000 ordered frames across 50 clients, maximum 25 ms and 102/102 fixture lines after drain. See [F009](features/F009-match-ux.md) for browser and load evidence.
- **Provider** — The local app uses OpenRouter `nvidia/nemotron-3.5-lightning:free`. Live commentary, Ask and moderation passed smoke checks. All 22 backend tests passed in the updated container. Local background calls are spaced one hour apart to leave free quota for fans. Other deliveries retain local descriptions. The earlier exposed key still needs revocation if that has not been done.
- **Implemented locally** — [F005 accounts](features/F005-auth.md), [F006 picks and standings](features/F006-predictions.md), [F007 moderated chat](features/F007-chat.md), [F008 commentary and Ask](features/F008-match-assistant.md), and [F009 scorecard and recovery](features/F009-match-ux.md).
- **Next** — Full [F008](features/F008-match-assistant.md) commentary coverage needs capacity beyond the free allowance. Complete hands-on screen-reader and phone checks. Keep testing local per user request. Hosted CI, public release and optional milestones remain open.
- **Avoid** — Leave the Windows PostgreSQL service untouched. Keep the Compose volume and never reset the live cursor. No open application defects are currently recorded. See [bug history](Bug.md).

## Session routine

Read [Constraints](Constraints.md), active work and [Flow](Flow.md). Check Git status. Update [Decisions](Decisions.md), [Rollback](Rollback.md) and individual feature or bug records as changes land. Record actual outcomes and remaining risks here.
