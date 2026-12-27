# Krikbuzz Live handover

Read this first. Replace stale state after each verified change.

## Current state · 2026-12-27

- **Windows runtime** — NVM selects Node.js `v26.15.1` with npm `11.21.3`. Use `node.exe` and `npm.cmd` locally. Both projects have their own installed dependencies. Docker still uses Node 24.
- **Stopped at user request** — Verified that Vite on 5173 and Express on 3100 have no listeners. Windows PostgreSQL 18.3 remains running on `localhost:5432` with all six migrations applied to `krikbuzz`. To restart, use `npm run build` and `npm start` in `backend/`, plus `npm run dev -- --host 127.0.0.1` in `frontend/`. [B005](bugs/B005-windows-watch.md) covers watcher restarts. See [setup](plan.md#separate-servers-with-local-nodejs).
- **Done** — [F001](Feature.md) startup, [F002](features/F002-live-match.md) scoring, snapshots and persistent replay, [F003](features/F003-live-screen.md) local live feed. See [execution flow](Flow.md) and [rollback points](Rollback.md).
- **Verified** — Both native builds and 24 tests passed. Chrome exercised signup, login, logout, scorecard, prediction settlement, approved and rejected chat, Ask and offline recovery. Ten clients caught up through five missed balls and received the next live delivery. Browser test accounts and their activity were cleaned up. The Docker history is independent.
- **Provider** — The local app uses OpenRouter `nvidia/nemotron-3.5-lightning:free`. Live commentary, Ask and moderation passed smoke checks. All 22 backend tests passed in the updated container. Local background calls are spaced one hour apart to leave free quota for fans. Other deliveries retain local descriptions. The earlier exposed key still needs revocation if that has not been done.
- **Implemented locally** — [F005 accounts](features/F005-auth.md), [F006 picks and standings](features/F006-predictions.md), [F007 moderated chat](features/F007-chat.md), [F008 commentary and Ask](features/F008-match-assistant.md), and [F009 scorecard and recovery](features/F009-match-ux.md).
- **Next** — Full [F008](features/F008-match-assistant.md) commentary coverage needs capacity beyond the free allowance. Complete hands-on screen-reader and phone checks. Keep testing local per user request. Hosted CI, public release and optional milestones remain open.
- **Avoid** — Leave the Windows PostgreSQL service running. Keep the Compose volume and never reset either database’s live cursor. Watch mode is unreliable on this Windows host. See [bug history](Bug.md).

## Session routine

Read [Constraints](Constraints.md), active work and [Flow](Flow.md). Check Git status. Update [Decisions](Decisions.md), [Rollback](Rollback.md) and individual feature or bug records as changes land. Record actual outcomes and remaining risks here.
