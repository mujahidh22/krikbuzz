# B006 · Demo exceeded three seconds between balls

During the 50-client integrated run with concurrent local builds and Docker startup, the largest recorded gap was 3,335 ms. All 5,000 frames arrived in order within 223 ms of recording. The gap between writes exceeded the 3,000 ms contract independently of WebSocket delivery.

The writer scheduled the next tick 2,500 ms after its update. The polling interval, database waits and host scheduling consumed the remaining margin. The precise source of that individual stall was not instrumented. Reduce the database interval to two seconds and keep polling, row locking, monotonic sequence and both test thresholds intact. Rerun `npm run test:integrated` in `backend/`. A suspended host or unavailable database can still pause simulation.

The same integrated test passed after the change. All 5,000 receipts for sequences 4–103 were ordered. The largest gap was 2,120 ms. Latency was 19 ms at p50, 64 ms at p95, 141 ms at p99 and 159 ms maximum. A socket reconnecting at 98 received 99–104 in order. All 104 delayed model jobs and three summaries completed.
