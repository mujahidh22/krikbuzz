# F001 · First runnable backend

**Status** — Local checks passed · 2026-12-25 · [Milestone 1](plan.md#build-order)

## Scope

Start from the documentation-only workspace. Deliver an Express 5 health endpoint, PostgreSQL initialization and a repeatable demo seed with a testable TypeScript setup. Preserve the public API.

## Work and evidence

- Inspected the workspace. It initially contained only the architecture and plan. The Linux Docker engine was offline.
- Acceptance checks include a clean startup, exact health JSON and two seed runs with the same match and no lost state.
- Docker Desktop started successfully. The Node image resolved the approved packages into a lockfile. Added Compose, a migration transaction, repeatable seed, Express health route and CI definition. Both containers became healthy after `docker compose up --build --wait`. The host health request returned the expected status.
- `docker compose exec -T app npm test` passed both checks, including two concurrent initializations preserving sequence 42. Hosted CI, deployment and provider capacity remain unverified.

## Follow-up features

Create a new `doc/features/FNNN-short-title.md` for each later feature. Link it here and in the handover while active. Include scope, attempted approaches, outcomes, verification and outstanding work.

- [F002 · Live demo and replay](features/F002-live-match.md)
- [F003 · Live screen and recovery](features/F003-live-screen.md)
- [F004 · Independent backend and frontend](features/F004-project-split.md)
- [F005 · Accounts and admin simulation](features/F005-auth.md)
- [F006 · Predictions and standings](features/F006-predictions.md)
- [F007 · Moderated chat](features/F007-chat.md)
- [F008 · Commentary and Ask](features/F008-match-assistant.md)
- [F009 · Match UX and verification](features/F009-match-ux.md)
- [F010 · Commentary coverage](features/F010-delivery-coverage.md)
- [F011 · Innings highlights](features/F011-innings.md)
- [F012 · Offline scorecard](features/F012-offline.md)
- [F013 · Voice and accessibility](features/F013-voice.md)
- [F014 · Wicket notifications](features/F014-wickets.md)
- [F015 · Free Render release](features/F015-render.md)
- [F016 · Project README and test logins](features/F016-readme.md)
