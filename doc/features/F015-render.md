# F015 · Free Render release

Baseline `223051a`. Prepare a free single-service deployment with PostgreSQL, verify CI, rehearse the release and document platform limits.

The [Blueprint](../../render.yaml) defines a free Docker app and free private database in Singapore. Parsed the YAML locally and checked both plans. Updated CI to fetch the worker, manifest and icon.

Pushed the release to GitHub on the user's request and verified that remote `main` reached `5b89a3f`. [GitHub Actions](https://github.com/mujahidh22/krikbuzz/actions/runs/52108854208) passed both builds, frontend tests, backend tests with PostgreSQL and bundled page and API checks. Render deployment and public timing remain unverified.

Native and Docker builds passed with 29 backend tests and five frontend tests. Two tests timed out under high local concurrency before limiting simultaneous test files to two. The integrated harness caught [B006](../bugs/B006-simulator-gap.md), then passed on rerun. The [release walkthrough](../plan.md#free-render-setup) covers setup, limitations and external checks.

The Docker rehearsal used port 10000 and PostgreSQL 18 on an isolated network with a temporary database. Health, snapshot, HTML, worker, manifest and icon returned 200. The 50-client run recorded 5,000 unique receipts for 7–106, maximum gap 2,059 ms, p99 6.5 ms and an upper latency bound of 9 ms after clock calibration. Reconnect from 101 delivered 102–107. The local report is in ignored `backend/dist/deliveries.json`. These loopback measurements do not establish public latency. The rehearsal containers were removed.
