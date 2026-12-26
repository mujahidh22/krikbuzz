# Krikbuzz Live handover

Read this first. Replace stale state after each verified change.

## Current state · 2026-12-26

- **Windows runtime** — NVM selects Node.js `v26.15.1` with npm `11.21.3`. Use `node.exe` and `npm.cmd` locally. Both projects have their own installed dependencies. Docker still uses Node 24.
- **Running locally** — [Bundled match](http://127.0.0.1:3100). Run `docker compose up --build --wait` at the root. [F004](features/F004-project-split.md) split `backend/` and `frontend/`. Each owns a local `.env`, tracked `.env.example`, manifest, lockfile, TS config and tests. [Setup](plan.md#setup-and-smoke-checks) covers Docker and local development.
- **Done** — [F001](Feature.md) startup, [F002](features/F002-live-match.md) scoring, snapshots and persistent replay, [F003](features/F003-live-screen.md) local live feed. See [execution flow](Flow.md) and [rollback points](Rollback.md).
- **Verified** — Both builds and all 11 tests passed on Windows and in Docker. The temporary PostgreSQL test container on port 5433 was removed. The bundled app on 3100 still returns healthy. Chrome and real sockets worked on both the bundled app and the separate Vite proxy. All 1,302 existing balls were retained. The earlier F003 50-client run was local and predates the split.
- **In progress** — Local replay and sustained pressure passed. Public latency is deferred. No public host or model provider has been configured. Chat uses a fixture in tests and is read-only without moderation. Delivery descriptions are computed locally.
- **Active** — [F005 accounts](features/F005-auth.md) passed local tests. [F006 predictions](features/F006-predictions.md) passed local tests. [F007 chat](features/F007-chat.md) passed fixture tests. [F008 commentary and Ask](features/F008-match-assistant.md) passed deterministic tests. Next is integrated verification. The user requested local verification only and an OpenAI-compatible provider. Keep provider credentials in the backend environment.
- **Avoid** — Leave the Windows PostgreSQL service untouched. Keep the Compose volume and never reset the live cursor. No open application defects are currently recorded. See [bug history](Bug.md).

## Session routine

Read [Constraints](Constraints.md), active work and [Flow](Flow.md). Check Git status. Update [Decisions](Decisions.md), [Rollback](Rollback.md) and individual feature or bug records as changes land. Record actual outcomes and remaining risks here.
