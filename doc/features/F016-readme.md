# F016 · Project README and test logins

Baseline `5288808`. Give a first-time reviewer one entry point for setup, both environment templates, test logins, feature status and the AI usage log.

Inspection of `initialize` and the auth routes confirmed that startup seeds the match only. Describe how to create local accounts and verify admin access without changing startup, creating public credentials or using the owner's database accounts.

## Changes and verification

Added the [root README](../../README.md) with Docker and native setup, links to both existing `.env.example` files, local fan signup examples, the operator CLI, feature status and separate runtime and development AI logs.

An initial ad hoc check loaded the database fixture from the repository root and could not locate `db/migrations`. Running the fixture from `backend/` resolved the test setup error. Both documented fan examples signed up, signed out and logged in against a disposable schema. A separate test operator received HTTP 403, 200 and 403 on simulation before promotion, after promotion and after demotion respectively. The fixture removed the temporary schema. No public accounts were created.

Both documented npm test commands passed from the repository root with 29 backend and five frontend tests. Validated the two Compose configurations, local links and anchors, environment variable names, package scripts and ignored private environment files. The README references previously recorded benchmarks and live AI checks. These were not repeated for the documentation change.
