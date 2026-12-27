# Krikbuzz Live handover

## Current state · 2026-12-27

- **Reviewer setup** — [F016](features/F016-readme.md) added the [root README](../README.md). Its two local fan examples require signup. Verified both logins, operator promotion and demotion in an isolated schema, all 34 tests and both Compose configurations. No application or database configuration changed.

- **Release in progress** — [F015](features/F015-render.md) is on GitHub `main`. [Hosted CI passed for the release](https://github.com/mujahidh22/krikbuzz/actions/runs/52108854208) at `5b89a3f`. No Render deployment or public URL has been verified. Follow the [release steps](plan.md#free-render-setup) using free resources only. Sleep interrupts the simulator and the database expires after 30 days. Redis remains out of scope.
- **Implemented** — [Feature index](Feature.md) covers the core match centre. [F010](features/F010-delivery-coverage.md) and [F011](features/F011-innings.md) add coverage and three highlights per completed innings. [F012](features/F012-offline.md), [F013](features/F013-voice.md) and [F014](features/F014-wickets.md) add offline, voice and wicket push. The worker and push controls require a production build over HTTPS or loopback.
- **Local setup** — NVM Node `v26.15.1`, npm `11.21.3`, Docker Node 24. Vite and the native Express test process are stopped. Windows PostgreSQL 18.3 remains on `localhost:5432`, with all eight migrations applied to `krikbuzz`. [B005](bugs/B005-windows-watch.md) explains why to use `npm.cmd run build` and `npm.cmd start` in `backend/`. Run `npm.cmd run dev -- --host 127.0.0.1` in `frontend/` for development. See [setup](plan.md#setup-and-smoke-checks).
- **Evidence** — Native and Docker builds, 29 backend and five frontend tests passed. After [B006](bugs/B006-simulator-gap.md), the integrated test collected 5,000 ordered receipts with 159 ms maximum latency and a 2,120 ms maximum ball gap. The isolated Docker run confirmed all 5,000 again. Chrome recovered from offline reload at 336 through 344 across a game boundary. Permission, speech and subscription checks used simulations.
- **Provider** — The local free OpenRouter model uses `LLM_CACHE_OUTCOMES=true` and zero interval. At shutdown all 399 balls and 11 innings had validated outputs, including 381 reused delivery templates and seven reused highlight selections. The cache caps background attempts at 24 per UTC day. Ask and chat still depend on available provider quota. Ensure any previously exposed key has been revoked.
- **Next** — Once the Blueprint is deployed, verify the public health endpoint, live feed, replay and external timing. Check real microphone, background push, installation and screen-reader behavior on a physical phone. See [B007](bugs/B007-fixture-shutdown.md) for the test fixture cleanup fix.
- **Avoid** — Preserve both local databases and the committed cursor. Leave PostgreSQL running. Keep existing secrets, push endpoints and server signing keys private. Do not publish externally without authorization.

## Session routine

Read [Constraints](Constraints.md), active work and [Flow](Flow.md). Check Git status. Update [Decisions](Decisions.md), [Rollback](Rollback.md) and individual feature or bug records as changes land. Record actual outcomes and remaining risks here.
