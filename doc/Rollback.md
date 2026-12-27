# Rollback

**F001 baseline** — Local commit `0724e75` is the documentation-only snapshot before application edits. Stop the project with `docker compose down` and retain volumes. Revert the F001 code commit `70eec0e` if necessary. The baseline contains no runnable service.

1. Check the working tree and identify the affected work item. Preserve unrelated changes and database backups.
2. Revert only that change or restore its specific files from the recorded known-good revision. Keep the session records up to date.
3. Stop incompatible writers before any schema recovery. Do not delete a database volume or reset delivery history. Prefer a compatible corrective migration.
4. Recheck startup, health and demo sequence continuity where available. Record what was restored, tests and remaining risks in the handover.

**F002 baseline** — `70eec0e` runs the health service. Stop the new writer, revert its application changes in `f91b668` and rebuild. Retain the additive history tables and cursor. Check health, rerun setup and compare the match head before re-enabling a writer.

**F003 baseline** — `f91b668` serves health, scoring and HTTP replay. Reverting the live UI and hub requires no schema downgrade. Rebuild the app and verify a new delivery and uninterrupted replay from the last saved cursor.

**Client fixes B001 and B002** — Included in F003. If recovery or rendering regresses, revert the F003 commit to the HTTP-only baseline above or patch the client using `frontend/src/useMatch.ts`, `frontend/src/main.tsx`, `frontend/src/recovery.ts` and `frontend/src/feed.ts` together. Run the recovery tests, then disconnect through a game boundary. Never rewind the database cursor to match a client.

**F004 baseline** — `7a7e24b`. If dev mode is active, stop it with `docker compose -f compose.yaml -f compose.dev.yaml down` before reverting. Preserve both local env files privately. Revert the split commit as a unit, including the manifests, lockfiles, source trees, Compose files, Dockerfile and CI. Run `docker compose up --build --wait`. Keep `krikbuzz_match-data`. No schema rollback is required. Verify health, replay from a saved cursor, the score screen and `/ws`. The previous client did not need the additive `lineups` field.

**Local install** — The Windows install used the unchanged lockfiles from `c96c1ab`. To recover a broken install, stop the affected dev server and run `npm ci` and `npm run build` in that folder. Rerun `npm test` with the development database available for backend tests. Leave the local environment files and demo data in place.

**F005 and socket checks** — Baseline `8afdbbc`. Restore both projects together, retain migration 003 and invalidate compromised sessions if needed. Verify the public snapshot, live cursor and recovery. Stop using the operator command while the older API runs.

**F006** — Baseline `5adfbf8`. Restore the pre-prediction API and client together. Retain migration 004 and all picks. Recheck admin simulation, sockets and history before resuming.

**F007** — Baseline `b9815cc`. Restore the prior code, keep migration 005 and chat rows. Verify no new messages are being admitted and the live match still advances.

**F008** — Baseline `15fcd8a`. Stop commentary workers by removing provider settings and restarting. Keep migration 006 and completed lines. Restore the previous runtime if needed. Confirm the cursor still advances and no tokens or prompts appear in logs.

**F009** — Baseline `a084732`. Restore both projects to the baseline and rebuild. No schema changes are needed. Retest the live connection, offline badge, paused feed and long scorecard. Preserve ignored environment files and both database volumes.

**F008 free model** — Baseline `c01929a`. Clear `LLM_MODEL` in the ignored backend environment and recreate only the app to stop provider calls. Preserve the database and pending jobs. To restore full processing on a higher-capacity endpoint, remove the interval and optional effort settings after checking the backlog. Recheck health, the live cursor and moderation status.

**Native Windows run and B005** — Baseline `52d5278`. Stop only the project’s frontend and backend processes after checking their command lines and listening ports. Leave the PostgreSQL service and both databases intact. To return to the bundled app, run `docker compose up --build --wait` and check health and its own match cursor. The local and Compose histories are separate.

**F010–F015** — Baseline `223051a`. Stop the affected app. Revert the release changes in Git and rebuild both projects together. Keep migrations 007 and 008 installed, the schema ledger, local configuration, signing key and all ball history. The earlier server ignores the extra tables. Recheck health, sequence continuity, fan-out, prediction locking and commentary. Reconcile any innings completed while the older server ran before re-enabling summaries.

If only the worker needs rollback, serve the previous working shell with a changed worker hash, or serve a temporary unregistering worker at `/sw.js` clearing only `krikbuzz-shell-*` and reloading open tabs. Restoring a build without a worker can leave installed clients on the cached version. For a notification incident disable the sender and re-check opt-out. On Render roll back the web service revision while preserving the database. Export data before any database replacement or expiry.

**B006** — Baseline `223051a`. If the two-second cadence causes a resource regression, restore just the schedule interval in `backend/src/database/matches.ts` and restart. Rerun both timed harnesses. Recheck the three-second maximum under load before accepting a release.

**B007** — To undo the test lifecycle change, restore `backend/tests/fixture.ts`, `http.ts`, `assistant.test.ts` and `hub.test.ts` from `223051a` together. Rerun the PostgreSQL suite and inspect logs during shutdown. No production schema or runtime is affected.

**F016** — Revert the README and its documentation references to the `5288808` baseline. Check relative links and keep both tracked `.env.example` files and private `.env` files intact. The documentation adds no application code or persistent accounts. If you promoted an operator while following the walkthrough, use the same role command with `fan` to restore access.
