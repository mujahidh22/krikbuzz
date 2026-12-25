# Krikbuzz Live handover

Read this first. Replace stale state after each verified change.

## Current state · 2026-12-25

- **Running locally** — [Open the match](http://127.0.0.1:3100). Docker Compose runs Express 5, the React/Vite build, `ws` and PostgreSQL 18. Use `docker compose up --build --wait` from the root to restart. Node and npm are not on the Windows PATH.
- **Done** — [F001](Feature.md) startup, [F002](features/F002-live-match.md) scoring, snapshots and persistent replay, [F003](features/F003-live-screen.md) local live feed. See [execution flow](Flow.md) and [rollback points](Rollback.md).
- **Verified** — `docker compose exec -T app npm test` runs the suite. All 11 checks passed on the built image. Chrome verified invalid-cursor recovery and normal reconnect. Local 50-client run received all 5,000 frames in order, maximum 79 ms.
- **In progress** — Milestone 3 passed the local replay race and paused-reader tests. Public latency and extended backpressure tests remain open. No public host or model provider has been configured. Auth, admin, predictions, leaderboard, chat and AI are still planned. Delivery descriptions are computed locally.
- **Next** — Complete remaining M3 verification, then start [milestone 4](plan.md#build-order) with a separate F004 record. No auth library outside the approved stack has been authorized.
- **Avoid** — Leave the Windows PostgreSQL service untouched. Keep the Compose volume and never reset the live cursor. No open application defects are currently recorded. See [bug history](Bug.md).

## Session routine

Read [Constraints](Constraints.md), active work and [Flow](Flow.md). Check Git status. Update [Decisions](Decisions.md), [Rollback](Rollback.md) and individual feature or bug records as changes land. Record actual outcomes and remaining risks here.
