# F008 · Commentary and Ask

Baseline `15fcd8a`. Keep provider work off the delivery path. Store validated one-line commentary per delivery, support recovery and answer questions from a pinned game. Exercise lease expiry, incorrect provider output, retries, unsupported questions and player ties.

## Results

An initial Express parameter typing error was fixed before running both builds. All 19 backend and two frontend tests passed. A question paused after delivery 5 returned the earlier 5-run leader after delivery 8 made that 9. Verified ties, absent players, refusals, nonblocking generation, invalid lines, lease reclaim and duplicate completion. Live model quality and capacity still require provider configuration.

## Integrated local load

`npm run test:integrated` used a disposable schema, five fans posting chat and predictions, an extra paused reader and simulated 1.7-second provider calls. Sequences 3–102 reached all 50 measured clients exactly once in order. The 5,000 frame receipts had median 17 ms, p95 69 ms, p99 151 ms and maximum 254 ms. Maximum simulator gap was 2,673 ms. At stop 101 of 102 lines were ready, with the final job pending. A separate ten-client probe disconnected after 50, caught up 51–55 and saw live 56. These are loopback results with a fixture, excluding external network and model performance.

## Free provider smoke check · 2026-12-26

The two free Gemma variants returned 429. Several models exhausted the short response budget. Nemotron 3.5 Lightning returned usable responses with reasoning disabled. Clarifying the top-scorer label fixed its initial confusion with team score. The local app stored commentary for delivery 4494 and answered the top-scorer question through delivery 4500. The live model allowed synthetic cricket praise and blocked a synthetic insult. No test chat was published. Native backend compilation and all 22 container backend tests passed. Only a sample of deliveries can receive model commentary on this quota.
