# Krikbuzz Live handover

Read this first. Replace stale state after each verified change. Keep historical detail in the linked records.

## Current state

- **Done** — [Architecture](architecture.md) and [build plan](plan.md) agreed. Use TypeScript, Express 5, PostgreSQL and `ws`.
- **Done** — [F001](Feature.md) passed both local container checks. Local Git baseline is `0724e75`.
- **Environment** — Docker Desktop is running. Node and npm are absent from PATH. Use Docker for a portable build. A separate PostgreSQL 18 service exists on Windows. Leave it untouched.
- **Next** — Add the cricket engine and persistent replay in [build order](plan.md#build-order).
- **Avoid** — Never overwrite existing demo history, claim a test that did not run or copy secrets into the records.

## Session routine

Read [Constraints](Constraints.md), the active work item and [Flow](Flow.md). Inspect actual files and Git status before editing. Update [Decisions](Decisions.md) and [Rollback](Rollback.md) when a change affects them. Close the work item with commands, outcomes and remaining gaps. Keep this file short.
