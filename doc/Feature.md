# F001 · First runnable backend

**Status** — In progress · 2026-12-25 · [Milestone 1](plan.md#build-order)

## Scope

Start from the documentation-only workspace. Deliver an Express 5 health endpoint, PostgreSQL initialization and a repeatable demo seed with a testable TypeScript setup. Preserve the public API.

## Work and evidence

- Inspected the workspace. It contains only the architecture and plan. The Linux Docker engine is unavailable. Investigate runtime options before choosing how to test.
- Acceptance checks include a clean startup, exact health JSON and two seed runs with the same match and no lost state.

## Follow-up features

Create a new `doc/features/FNNN-short-title.md` for each later feature. Link it here and in the handover while active. Include scope, attempted approaches, outcomes, verification and outstanding work.
