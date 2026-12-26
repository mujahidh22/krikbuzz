# F004 · Independent backend and frontend projects

**Verified locally · 2026-12-26** · Baseline `7a7e24b`

The user requested separate backend and frontend folders with individual environments, manifests and build files. Preserve the existing public paths, score behavior, tests, one-origin Docker entry point and PostgreSQL data. No new direct libraries are needed.

## Starting point

The old root manifest compiled both apps, and the browser imported server scoring code for player names. The recovery test depended on the simulator. Docker Desktop was offline. After starting the existing database alone, `demo` had 1,302 committed balls and a cursor of 1,302.

## Acceptance

- Each project installs from its own lockfile, builds and runs tests independently.
- Local `.env` files remain untracked and outside image layers. Each example lists settings for its own project.
- Docker Compose and the separate dev server both deliver the scorecard, HTTP replay and WebSocket updates.
- The database preserves earlier history. CI and documentation use the new paths.

## Results

- Moved all server code, SQL and server tests into `backend/`. Moved the UI, recovery reducer and its fixtures into `frontend/`. The server supplies the lineup data in each snapshot.
- Split the lockfiles offline, validated that every installed version matched its previous lock entry and built both packages via separate Docker stages. Backend checks passed 9/9 and frontend checks passed 2/2.
- Ran setup again and queried the original database. All 1,302 pre-split rows remained present at live cursor 1,306.
- Started an isolated dev Compose project with temporary PostgreSQL, Vite on 5173 and Express published on 3110 to avoid disrupting the normal app. Both suites passed again. Both URLs served the UI and returned lineups. Two replay frames followed by a fresh frame matched HTTP history on both origins.
- At a 390 px viewport in Chrome, both modes displayed Live, the score, both batters and working wicket filters without horizontal overflow. CI configuration was updated. No hosted CI or public performance run was triggered.

## Windows verification

- After the NVM upgrade, `nvm current` and `node --version` agreed on `v26.15.1`. npm 11.21.3 installed 94 backend and 23 frontend packages with `npm ci --include=dev`. Both `npm ls --depth=0` checks and production builds passed with unchanged lockfiles.
- npm warned that the esbuild install script lacked an explicit allow rule. The local executable reported `0.28.2` and Vite built successfully with the existing npm settings.
- Local Node passed all 9 backend tests against temporary PostgreSQL 18 and both frontend tests. The test container was removed and the bundled demo still returned `{"status":"ok"}`.
