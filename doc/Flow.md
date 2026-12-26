# Execution flow

**Latest change** — [F004](features/F004-project-split.md) separated the two npm projects. Each folder owns its source, tests and installed dependencies. The runtime boundary is HTTP and WebSocket.

## Build and development paths

- Combined mode builds `frontend/` with Vite, compiles `backend/` with TypeScript and copies only the frontend's built assets to `/backend/dist/web` in the final image. Express serves that folder on port 3100.
- Separate mode runs `npm run dev` in both projects. The selected local Node version (24 or newer) or the Node 24 container watches `backend/src/main.ts`. Vite reads `frontend/vite.config.ts` and forwards `/api` and `/ws` to the backend. The browser keeps using the Vite origin. Compose uses the service hostname `app` while local Node uses loopback.
- The local Node backend loads `backend/.env` before opening the pool. Vite reads `frontend/.env` for the dev port and proxy target. Docker excludes these files from image layers and supplies runtime settings through Compose.

## Startup and health

1. `compose.yaml` waits for the PostgreSQL health check. In combined mode Node launches `dist/src/main.js` compiled from `backend/src/main.ts`.
2. `main` calls `connect()` then `initialize(pool)` in `backend/src/database/index.ts`. The setup command in `backend/src/database/setup.ts` runs the same initialization and closes the pool.
3. `transaction()` obtains a client. Initialization locks the migration sequence, applies pending `backend/db/migrations/*.sql` in filename order, records them and inserts the demo only when missing. On error it rolls back and startup fails before listening.
4. `createApp()` in `backend/src/app.ts` registers Express routes. Node creates one HTTP server. `GET /api/health` returns the fixed response from `backend/src/contracts/index.ts`.
5. `backend/tests/startup.test.ts` exercises the HTTP contract and concurrent setup. `backend/tests/fixture.ts` isolates database tests in a disposable schema.

## Demo and HTTP replay

1. `backend/src/main.ts` starts `startScheduler()` in `backend/src/scheduler.ts`. Each poll awaits `tick()` in `backend/src/database/matches.ts`. A non-due match produces no event.
2. `tick()` locks the due row, reads state, calls `simulate()` and `deliver()` in `backend/src/domain/cricket.ts` and adds one sequence number. `deliver()` returns the closing event separately from the next state.
3. Insert into `balls` and update `matches` in one transaction. A failed update rolls back both. Only after commit may the scheduler report a sequence.
4. Express routes in `backend/src/app.ts` call `matches()`, `snapshot()` or `head()` and `range()`. Replay captures the head once and streams ascending batches of 256. The snapshot includes both team lineups and the latest 80 deliveries through its own captured head.

## Live handoff and rendering

1. `backend/src/main.ts` calls `attachHub()` in `backend/src/hub.ts` on the Express HTTP server. Upgrade validation checks origin, path, cursor and match. After registration, a second head read includes any concurrent commit.
2. `startScheduler()` passes each committed event to `hub.publish()`. Contiguous live events go straight to available sockets. `drain()` reads ranges through the highest requested sequence during replay. A 250 ms reconciliation check repairs a missed wake-up.
3. Express or the Vite dev server serves the UI. `frontend/src/main.tsx` mounts `App`. `useMatch()` in `useMatch.ts` fetches the snapshot, opens `/ws`, then reduces each contiguous ball. `Scoreboard` and `Feed` render from the same state.
4. `useMatch()` calls `synchronize()` from `frontend/src/recovery.ts` on startup and reconnect. It gets HTTP replay for a saved cursor and a fresh snapshot on an invalid one. `frontend/src/feed.ts` applies live and recovered balls through `applyBall()`. `previousFinish()` keeps the winning ball separate from the new innings.
5. `backend/tests/hub.test.ts` covers a rejected cursor, duplicate publication, missed notifications and two concurrent sockets during a deliberately paused replay. `frontend/tests/recovery.test.ts` covers HTTP repair and rollover. `backend/tests/live.mjs` exercises an already running app, outside the isolated integration suite.

## Accounts and manual deliveries

`Account.tsx` calls `api.ts`. Express in `app.ts` parses bounded JSON and delegates to `auth.ts`. `database/accounts.ts` derives a password hash off the event loop and writes the account and session in a transaction. `authorize` checks the token digest, expiry and current role. `database/admin.ts` changes roles via the operator CLI. Only an authorized simulation bypasses the due-time test in `tick`. The normal row lock, scoring, commit and hub paths still apply.

## Prediction settlement

`Predictions.tsx` submits a target to `predictions.ts`. `database/predictions.ts` validates eligibility after acquiring the lock. `tick` enqueues standings on over completion or transition. `database/events.ts` reads the committed closing sequence, builds the standings through that sequence and broadcasts via `hub.ts`. `useMatch` merges by closing sequence and reloads personal picks after reconnect.

## Moderated chat

`Chat.tsx` merges GET history, HTTP echo and socket events by message ID. `chat.ts` authorizes the user, calls `database/chat.ts` to reserve a slot and applies explicit rules before `model.ts` requests moderation. Only ALLOW leads to `saveMessage`, which stores the message and event together.

## Grounded match assistant

`tick` inserts a commentary job beside each new ball. `commentary.ts` claims work through `database/commentary.ts`, releases the database connection, obtains and validates a template, then checks lease ownership before storing a single line and outbox event. `range` joins lines on replay. `useMatch` merges by ball sequence and refreshes after subscribe. `Ask.tsx` calls `ask.ts`, which reads `database/facts.ts` before classification and formats its answer from that captured game.
