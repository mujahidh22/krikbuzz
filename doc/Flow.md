# Execution flow

**Latest change** — F003 and the two client recovery fixes. The diagram in [architecture](architecture.md) includes later services. The paths below are implemented.

## Startup and health

1. `compose.yaml` waits for the PostgreSQL health check. The Dockerfile launches the compiled `apps/api/main.ts`.
2. `main` calls `connect()` then `initialize(pool)` in `packages/database/index.ts`. The setup command in `packages/database/setup.ts` runs the same initialization and closes the pool.
3. `transaction()` obtains a client. Initialization locks the migration sequence, applies pending `db/migrations/*.sql` in filename order, records them and inserts the demo only when missing. On error it rolls back and startup fails before listening.
4. `createApp()` in `apps/api/app.ts` registers Express routes. Node creates one HTTP server. `GET /api/health` returns the fixed response from `packages/contracts/index.ts`.
5. `tests/startup.test.ts` exercises the HTTP contract and concurrent setup. `tests/fixture.ts` isolates database tests in a disposable schema.

## Demo and HTTP replay

1. `apps/api/main.ts` starts `startScheduler()` in `apps/api/scheduler.ts`. Each poll awaits `tick()` in `packages/database/matches.ts`. A non-due match produces no event.
2. `tick()` locks the due row, reads state, calls `simulate()` and `deliver()` in `packages/domain/cricket.ts` and adds one sequence number. `deliver()` returns the closing event separately from the next state.
3. Insert into `balls` and update `matches` in one transaction. A failed update rolls back both. Only after commit may the scheduler report a sequence.
4. Express routes in `apps/api/app.ts` call `matches()`, `snapshot()` or `head()` and `range()`. Replay captures the head once and streams ascending batches of 256. Snapshot reads the latest 80 through its own captured head.

## Live handoff and rendering

1. `apps/api/main.ts` calls `attachHub()` in `apps/api/hub.ts` on the Express HTTP server. Upgrade validation checks origin, path, cursor and match. After registration, a second head read includes any concurrent commit.
2. `startScheduler()` passes each committed event to `hub.publish()`. Contiguous live events go straight to available sockets. `drain()` reads ranges through the highest requested sequence during replay. A 250 ms reconciliation check repairs a missed wake-up.
3. Express serves Vite output. `apps/web/src/main.tsx` mounts `App`. `useMatch()` in `useMatch.ts` fetches the snapshot, opens `/ws`, then reduces each contiguous ball. `Scoreboard` and `Feed` render from the same state.
4. `packages/contracts/recovery.ts` calls `synchronize()` on startup and reconnect. It gets HTTP replay for a saved cursor and a fresh snapshot on an invalid one. `packages/domain/feed.ts` applies live and recovered balls through `applyBall()`. `previousFinish()` keeps the winning ball separate from the new innings.
5. `tests/hub.test.ts` covers a rejected cursor, duplicate publication, missed notifications and two concurrent sockets during a deliberately paused replay. `tests/recovery.test.ts` covers HTTP repair and rollover. `tests/live.mjs` exercises an already running app, outside the isolated integration suite.
