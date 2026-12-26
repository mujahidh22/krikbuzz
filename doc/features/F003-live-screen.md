# F003 · Live delivery and mobile match centre

**Local demo verified, public checks pending** · Milestone 3 · Baseline `f91b668`

Connect the live demo to a phone via the shared HTTP server. Require a consistent snapshot, ordered socket catch-up, fresh scores without reload, and explicit stale state. Test simultaneous clients and a delivery committed during replay. Treat local latency separately from public staging.

## Verification so far

- Container build and eight tests passed, including recovery of a dropped final notification through PostgreSQL.
- Chrome displayed the live scoreboard at 1280, 390 and 320 px without horizontal overflow. The wickets filter showed only wickets.
- Review identified [B001](../bugs/B001-stale-cursor.md) and [B002](../bugs/B002-last-ball.md). Both fixes have regression coverage.

## Local result · 2026-12-25

Ran `backend/tests/live.mjs` against the Compose app using the same container clock, before the two client-only fixes. All 50 clients received sequences 117 through 216 exactly once and in order (5,000 frames). Median 8 ms, p95 14 ms, p99 22 ms, maximum 79 ms at sequence 194. Longest simulator gap 2,579 ms. Ten tests passed on the rebuilt image, including the client fixes.

This local check does not include an internet connection, a production proxy or 100,000 fans. A final integration test deliberately paused replay after 42, committed 46 and 47, then verified delivery of 42 through 48 in order while a second reader was paused. The rebuilt image passed all 11 tests. External staging and sustained backpressure testing are still required.

## After the split

Exercise sustained socket pressure with a paused real reader, an active reader and a second room. Run the local 50-client benchmark on the split app. External latency testing is deferred at the user's request.

On the split image, sequences 3764–3863 reached all 50 local sockets exactly once. Of 5,000 receipts, median latency was 8 ms, p95 was 12 ms, p99 and maximum were 14 ms, and the longest gap was 2,557 ms. A separate test sent 20 MiB through the room in 64 KiB chunks, disconnected the stalled reader, delivered the next ball to the active reader and left the other room empty.
