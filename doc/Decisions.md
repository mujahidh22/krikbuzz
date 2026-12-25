# Engineering decisions

Record the date, choice, rationale, cost and affected work. Add a superseding entry when a decision changes.

## 2026-12-25 · D001 · Runtime and storage

The user selected Express 5 and PostgreSQL. Keep the existing TypeScript, React/Vite and `ws` design. The relational store supports atomic match updates, unique picks and ordered replay. Express needs explicit validation and a separate WebSocket upgrade handler. [Architecture](architecture.md)

## 2026-12-25 · D002 · Session continuity

Keep the living records together in `doc/`. A short root `AGENTS.md` points agents to the latest handover when opening the repository. The first feature and bug records use the requested filenames and link to later individual records by stable ID. This keeps a single current summary while preserving a history for each change.

## 2026-12-25 · D003 · Dependency approval and rollback

The user approved the [planned stack](Constraints.md) as a group. Ask before adding any other direct dependency. Use built-in Node test, HTTP and filesystem APIs where possible. Start local Git history with a documentation-only commit so the initial code change has an identifiable rollback point. Keep the repository local.

## 2026-12-25 · D004 · F001 build and persistence

Use Node 24 in Docker, a single npm lockfile and TypeScript compilation for the workspace. This avoids a global Node install. Isolate PostgreSQL 18 on the Compose network so existing Windows databases stay untouched. Use the approved pg driver, parameterized queries and versioned SQL files to keep transaction boundaries visible. Node's test runner and fetch exercise the real server without a testing library.

## 2026-12-25 · D005 · F002 deterministic scoring and history

Separate a pure delivery reducer from outcome selection. Tests supply exact deliveries. Keep a compact JSONB score projection on the match alongside the immutable ball log. Store the resulting transition on each closing ball to replay across innings without consulting today's state. Use the ordered ball log itself as the durable dispatch source for the initial ball-only feed. Separate outbox and worker tasks become necessary when additional event types arrive. This avoids duplicate writes during the first slice.
