# F002 · Live demo and replay

**Local checks passed** · [Milestone 2](../plan.md#build-order) · Baseline `70eec0e`

Scope an always-running five-over demo, correct legal-ball scoring, PostgreSQL sequencing, a consistent snapshot and HTTP history. Validate against the hand-checked fixture, rollback, concurrent writers and game rollover. Keep admin controls out of the public routes.

## Implementation and checks

- Added a pure scoring reducer, scheduled transaction, append-only history and snapshot/list/replay routes. A stored transition preserves the final score across a loop.
- Rebuilt with `docker compose up --build --wait`. All seven tests passed with `docker compose exec -T app npm test`. The fixture finished at 14/1, a wide won a chase and a failed update left no orphan delivery.
- Two simultaneous writers produced one ball. HTTP replay returned all 260 sequences across a 256-row batch boundary, five cycles and repeat setup. Public latency is a separate release check.
