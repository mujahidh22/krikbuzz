# Krikbuzz Live handover

## Current state · 2026-12-27

- **Release in progress** — [F015](features/F015-render.md) prepares the free Render Blueprint. The current scope excludes Redis. No Render account is connected, no public URL exists and hosted CI has only been verified on `223051a`. See [release steps](plan.md#free-render-setup) before publishing. Keep hosting free. Free sleep interrupts the simulator and the database expires after 30 days.
- **Implemented** — [Feature index](Feature.md) covers the core match centre. [F010](features/F010-delivery-coverage.md) and [F011](features/F011-innings.md) add coverage and three highlights per completed innings. [F012](features/F012-offline.md), [F013](features/F013-voice.md) and [F014](features/F014-wickets.md) add offline, voice and wicket push. The worker and push controls require a production build over HTTPS or loopback.
- **Local setup** — NVM Node `v26.15.1`, npm `11.21.3`, Docker Node 24. Vite and the native Express test process are stopped. Windows PostgreSQL 18.3 remains on `localhost:5432`, with all eight migrations applied to `krikbuzz`. [B005](bugs/B005-windows-watch.md) explains why to use `npm.cmd run build` and `npm.cmd start` in `backend/`. Run `npm.cmd run dev -- --host 127.0.0.1` in `frontend/` for development. See [setup](plan.md#setup-and-smoke-checks).
- **Evidence** — Native and Docker builds, 29 backend and five frontend tests passed. After [B006](bugs/B006-simulator-gap.md), the integrated test collected 5,000 ordered receipts with 159 ms maximum latency and a 2,120 ms maximum ball gap. The isolated Docker run confirmed all 5,000 again. Chrome recovered from offline reload at 336 through 344 across a game boundary. Permission, speech and subscription checks used simulations.
- **Provider** — The local free OpenRouter model uses `LLM_CACHE_OUTCOMES=true` and zero interval. At shutdown all 399 balls and 11 innings had validated outputs, including 381 reused delivery templates and seven reused highlight selections. The cache caps background attempts at 24 per UTC day. Ask and chat still depend on available provider quota. Ensure any previously exposed key has been revoked.
- **Next** — Verify the new revision on hosted CI, complete public testing if the account is connected, and verify real microphone, background push, installation and screen-reader behavior on a physical phone. See [B007](bugs/B007-fixture-shutdown.md) for the test fixture cleanup fix.
- **Avoid** — Preserve both local databases and the committed cursor. Leave PostgreSQL running. Keep existing secrets, push endpoints and server signing keys private. Do not publish externally without authorization.

## Session routine

Read [Constraints](Constraints.md), active work and [Flow](Flow.md). Check Git status. Update [Decisions](Decisions.md), [Rollback](Rollback.md) and individual feature or bug records as changes land. Record actual outcomes and remaining risks here.
