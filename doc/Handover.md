# Krikbuzz Live handover

Read this first. Replace stale state after each verified change. Keep historical detail in the linked records.

## Current state

- **Done** — [Architecture](architecture.md) and [build plan](plan.md) agreed. Use TypeScript, Express 5, PostgreSQL and `ws`.
- **In progress** — [F001](Feature.md) covers the first runnable service, migrations and demo seed. Establish the session records before application changes.
- **Blocked or unverified** — Docker CLI and Compose are installed. The Docker Desktop Linux engine is offline. Node.js, npm and psql are missing from the current shell. No Git repository or application existed at kickoff.
- **Next** — Check local runtime options, establish a rollback baseline and implement the first checks in [build order](plan.md#build-order).
- **Avoid** — Never overwrite existing demo history, claim a test that did not run or copy secrets into the records.

## Session routine

Read [Constraints](Constraints.md), the active work item and [Flow](Flow.md). Inspect actual files and Git status before editing. Update [Decisions](Decisions.md) and [Rollback](Rollback.md) when a change affects them. Close the work item with commands, outcomes and remaining gaps. Keep this file short.
