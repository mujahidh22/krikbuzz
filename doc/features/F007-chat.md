# F007 · Moderated match chat

Baseline `b9815cc`. Limit sends across connections by authenticated user. Verify rolling expiry, moderation before persistence, safe failures, history and room delivery. Use an OpenAI-compatible adapter with no new dependency.

## Results

Local builds and 16 backend plus two frontend tests passed. A local HTTP fixture accepted five concurrent sends, the sixth returned 429. Aged attempts allowed a retry. Explicit and fixture-detected abuse returned 422. Malformed and missing moderation failed closed. Verified approved history and room delivery. Real model quality remains untested.
