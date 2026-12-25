# Execution flow

**Active change** — F001, service startup and database initialization.

## Startup and health

1. `compose.yaml` waits for the PostgreSQL health check. The Dockerfile launches the compiled `apps/api/main.ts`.
2. `main` calls `connect()` then `initialize(pool)` in `packages/database/index.ts`. The setup command in `packages/database/setup.ts` runs the same initialization and closes the pool.
3. `transaction()` obtains a client. Initialization locks the migration sequence, applies pending `db/migrations/*.sql` in filename order, records them and inserts the demo only when missing. On error it rolls back and startup fails before listening.
4. `createApp()` in `apps/api/app.ts` registers Express routes. Node creates one HTTP server. `GET /api/health` returns the fixed response from `packages/contracts/index.ts`.
5. `tests/startup.test.ts` exercises the HTTP contract and concurrent setup. `tests/fixture.ts` isolates database tests in a disposable schema.
