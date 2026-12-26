# Krikbuzz Live handover

Read this first. Replace stale state after each verified change.

## Current state · 2026-12-26

- **Running locally** — [Bundled match](http://127.0.0.1:3100). Run `docker compose up --build --wait` at the root. [F004](features/F004-project-split.md) split `backend/` and `frontend/`. Each owns a local `.env`, tracked `.env.example`, manifest, lockfile, TS config and tests. [Setup](plan.md#setup-and-smoke-checks) covers Docker and local development.
- **Done** — [F001](Feature.md) startup, [F002](features/F002-live-match.md) scoring, snapshots and persistent replay, [F003](features/F003-live-screen.md) local live feed. See [execution flow](Flow.md) and [rollback points](Rollback.md).
- **Verified** — Nine backend and two frontend tests passed in Docker. Chrome and real sockets worked on both the bundled app and the separate Vite proxy. All 1,302 existing balls were retained. The earlier F003 50-client run was local and predates the split.
- **In progress** — Milestone 3 passed the local replay race and paused-reader tests. Public latency and extended backpressure tests remain open. No public host or model provider has been configured. Auth, admin, predictions, leaderboard, chat and AI are still planned. Delivery descriptions are computed locally.
- **Next** — Complete the outstanding M3 checks, then open F005 for authentication and server-side roles. Ask before adding any direct dependency outside the approved stack.
- **Avoid** — Leave the Windows PostgreSQL service untouched. Keep the Compose volume and never reset the live cursor. No open application defects are currently recorded. See [bug history](Bug.md).

## Session routine

Read [Constraints](Constraints.md), active work and [Flow](Flow.md). Check Git status. Update [Decisions](Decisions.md), [Rollback](Rollback.md) and individual feature or bug records as changes land. Record actual outcomes and remaining risks here.
