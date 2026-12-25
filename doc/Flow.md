# Execution flow

**Active change** — F002, F002 complete locally. Next attach the socket hub to the after-commit callback.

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
