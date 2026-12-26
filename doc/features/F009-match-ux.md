# F009 · Match centre verification and accessibility

Baseline `a084732`. Verify signed-in actions, responsive layouts, keyboard and reconnect behavior. Add a compact live score when scrolling, scorecard details and clearer recovery states. Repeat local verification on the bundled app. Public deployment stays deferred.

## Results

Chrome showed all five views at 320, 360, 768 and 1280 px without horizontal overflow. Verified signup, prediction, three-point settlement in the previous game, a fixture-approved message, a retained rejected draft, a pinned answer and commentary in place. Verified pause/resume, sticky mobile score, Escape returning focus, keyboard dialog activation and accessible labels in the Chrome accessibility tree. Offline emulation initially left Live visible. [B003](../bugs/B003-offline-status.md) corrected this and Chrome returned from Offline to Live. [B004](../bugs/B004-scorecard-window.md) covers a long over.

Both builds and 21 backend plus two frontend tests passed on Windows and Docker. A malformed local environment entry prevented the first rebuild. Disabled it in the ignored file before restarting. The bundled app retained all 4,223 earlier deliveries and advanced to 4,266 at verification.

The repeated integrated benchmark delivered 5,000 ordered receipts across 50 local sockets, sequences 3–102. Median 10 ms, p95 15 ms, p99 19 ms, maximum 25 ms, longest gap 2,608 ms. The harness stopped its own scheduler and waited for 102 of 102 simulated commentary lines. A separate outage recovery check drained eight attempts. These results use fixtures. Hardware phones, a real screen reader, model quality, hosted CI and public timing remain unverified.
