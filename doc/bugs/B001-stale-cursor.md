# B001 · Reconnect retries the same rejected cursor

**Found during F003 review** — If the browser retains a sequence ahead of the server after restoration, every WebSocket upgrade returns 400. The first client retried the same cursor indefinitely. The server's rejection is correct.

**Reproduction** — Start the browser with a snapshot whose cursor is ahead of the database. Observe repeated failures without another snapshot. Also check reconnection after a normal network interruption preserves missed deliveries.

**Fix** — Check the saved cursor with HTTP on reconnect. Apply ordered missed balls when valid and replace the snapshot only after a confirmed invalid cursor. Avoid skipping history during a normal outage.

**Regression** — `frontend/tests/recovery.test.ts` confirms a rejected cursor triggers a new snapshot and a 503 preserves the recovery path. The same suite checks ordered replay and duplicate handling.

**Closed** — Chrome received an injected initial cursor of 999999999. The app retried via HTTP, fetched a valid snapshot after the 400 and became live. A second ordinary disconnect replayed after 233 and returned to Live without discarding state.
