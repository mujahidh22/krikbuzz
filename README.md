# Krikbuzz Live

Follow **Mumbai Waves vs Delhi Kites** in a looping, five-over cricket match. The `demo` simulator starts with the server and targets one delivery every two seconds. Watch without an account, or sign in to predict the next over, join the chat and enable wicket alerts.

[Setup](#setup) · [Environment files](#environment-files) · [Test logins](#test-logins) · [Feature status](#feature-status) · [AI usage log](#ai-usage-log) · [Tests](#tests) · [Deployment](#deployment)

## Setup

Clone the repository and run the commands below from its root. Choose one setup at a time.

```sh
git clone https://github.com/mujahidh22/krikbuzz.git
cd krikbuzz
```

### Quick start with Docker

With Docker and Compose v2 running, start the bundled React app, Express API, WebSocket server and PostgreSQL.

```sh
docker compose up --build --wait
```

Open [Krikbuzz Live](http://127.0.0.1:3100/) and watch **Feed** for new balls. [Health](http://127.0.0.1:3100/api/health) should return `{"status":"ok"}`. The app applies migrations and creates `demo` automatically. A fresh clone works without an AI key. To enable moderated chat and model responses, follow [Environment files](#environment-files).

Stop with `docker compose down`. The named database volume retains users, predictions and match history.

### Run the frontend and backend separately

Use Node.js **24.7.0 or newer**, npm and a development PostgreSQL database. The project uses PostgreSQL 18 in Docker. Create the two [environment files](#environment-files) before starting.

1. For local PostgreSQL, create an empty `krikbuzz` database if needed and set `DATABASE_URL` in `backend/.env` to its connection string, such as `postgresql://USER:PASSWORD@localhost:5432/krikbuzz`. Replace both placeholders with your local credentials. Alternatively, keep the example URL and start just the Docker database with `docker compose -f compose.yaml -f compose.dev.yaml up -d --wait db`.
2. In terminal one, install and start the backend.

   ```sh
   npm --prefix backend ci
   npm --prefix backend run build
   npm --prefix backend start
   ```

3. In terminal two, install and start the frontend.

   ```sh
   npm --prefix frontend ci
   npm --prefix frontend run dev
   ```

Open [the development app](http://localhost:5173/). Vite forwards `/api` and `/ws` to Express on port 3100. Rebuild and restart the backend after server changes. Use the bundled Docker build to try offline reload and push notifications.

## Environment files

Copy each tracked `.env.example` to `.env` **in the same folder** if missing. Preserve existing files. The PowerShell commands below are safe to repeat.

```powershell
if (!(Test-Path backend/.env)) { Copy-Item backend/.env.example backend/.env }
if (!(Test-Path frontend/.env)) { Copy-Item frontend/.env.example frontend/.env }
```

| Template | Local configuration |
| --- | --- |
| [backend/.env.example](backend/.env.example) | `PORT=3100`. The example `DATABASE_URL` uses the Docker development database on port **5433**. For native PostgreSQL, use your own credentials and port, typically **5432**. `ALLOWED_ORIGIN` can restrict WebSocket upgrades to one browser origin. |
| [frontend/.env.example](frontend/.env.example) | `DEV_PORT=5173` and `API_PROXY_TARGET=http://127.0.0.1:3100`. Production serves the app and API from the same origin. |

For OpenRouter, uncomment the following settings in **`backend/.env`** and supply your key privately. Keep secrets out of the frontend and Git.

```dotenv
LLM_BASE_URL=https://openrouter.ai/api/v1
LLM_MODEL=nvidia/nemotron-3.5-lightning:free
LLM_API_KEY=
LLM_REASONING_EFFORT=none
LLM_CACHE_OUTCOMES=true
LLM_COMMENTARY_INTERVAL_MS=0
```

Restart the native server or run `docker compose up -d --force-recreate app` for the bundled setup. Compose supplies its own internal database URL. Without a configured model, the feed uses local descriptions, Ask supports a limited set of question forms, highlights use stored statistics and chat stays read-only.

## Test logins

**Create the accounts first.** Startup seeds only the match. On a disposable local database, select **Sign in → New here? Create account** once for each example below. Sign out and use the same details to log back in. Open a second browser profile to compare predictions and standings.

| Display name | Local email | Example password | Role |
| --- | --- | --- | --- |
| Mira | `mira@example.test` | `MiraLocal42!` | Fan |
| Kabir | `kabir@example.test` | `KabirLocal84!` | Fan |

Use private credentials on a hosted deployment. Local, Compose and hosted databases have separate accounts.

### Test admin access

Register a separate local account, such as `operator@example.test`, with a private password. Promote only the account you created. Run the command matching the database you used.

| Setup | Promote a registered local account |
| --- | --- |
| Native backend | `npm --prefix backend run role -- operator@example.test admin` |
| Bundled Docker | `docker compose exec -T app npm run role -- operator@example.test admin` |

Sign in again. `POST /api/auth/login` returns a token and user. Send `Authorization: Bearer <token>` to `POST /api/matches/demo/simulate`. A fan receives `403`, and an admin adds one delivery. Restore the account by replacing the final `admin` with `fan`. The simulator runs without an admin.

## Feature status

| Feature | Status | What to check |
| --- | --- | --- |
| M1 · Auth and roles | Verified locally | Signup, login, logout and server-side admin authorization |
| M2 · Live scoring | Verified locally | Scorecard, legal balls, extras, wickets, run rate and game rollover |
| M3 · WebSocket replay | Verified locally | Reconnect with the last `seq` to receive missed balls in order before live play |
| M4 · Predictions and leaderboard | Verified locally | Pick `0-5`, `6-10` or `11+` once per over. The first attempt locks it. Exact and adjacent buckets earn 10 and 3 points respectively. |
| M5 · Fan chat | Requires a model for posting | Five attempts per user per 10 seconds. Blocked messages return `422` and excess attempts return `429`. |
| M6 · Commentary and Ask | Verified with fixtures and a live provider | Try “Who is the top scorer?” and “Who will win tomorrow?” to check an answer and a refusal. |
| M7 · Mobile and accessibility | Browser checks passed | Responsive views, keyboard navigation and accessible names. Physical screen-reader testing remains open. |
| G1 · Redis | Excluded from scope | One WebSocket hub runs in the API process. |
| G2 · Innings highlights | Verified locally | Three highlights per completed innings, also available on reconnect |
| Offline scorecard | Verified in desktop Chrome | Load the production build online once, reload offline and reconnect to catch up. |
| Voice Ask and wicket push | Simulated browser checks passed | Real microphone input and background delivery on a subscribed phone remain unverified. |

## AI usage log

### Runtime

The [model adapter](backend/src/model.ts) calls an OpenAI-compatible endpoint. The scoreboard and predictions use application code and PostgreSQL. They continue updating while AI jobs run.

| Task | What the model receives and returns | Application checks |
| --- | --- | --- |
| [Commentary](backend/src/commentary.ts) | One delivery's outcome and candidate lines. The model selects a template. | Reject any other text. Fill names and runs from that ball, then publish the line against its sequence. |
| [Ask](backend/src/ask.ts) | A supported question to classify by intent | Capture the game and sequence before classification. Check the intent and render figures from stored deliveries. Refuse unsupported questions. |
| [Moderation](backend/src/chat.ts) | Candidate chat text for an `ALLOW` or `BLOCK` decision | Apply local filters first. Store and broadcast only approved messages. Provider failure prevents publication. |
| [Highlights](backend/src/summaries.ts) | Available fact categories and innings context. The model selects three IDs. | Require distinct, supported IDs including the total. Render each fact from the completed innings. |

With `LLM_CACHE_OUTCOMES=true`, equivalent outcomes reuse validated choices. The [background budget](backend/src/database/choices.ts) permits 24 new commentary and summary attempts combined per database per UTC day. Ask and moderation use provider quota separately. Uncached outcomes can wait for retries or quota.

| Local verification | Result |
| --- | --- |
| [26 Dec 2026 · Provider checks](doc/features/F008-match-assistant.md) | Tested commentary, top-scorer classification and moderation. Clarified the prompt after the classifier confused the top scorer with the team score. |
| [27 Dec 2026 · Commentary](doc/features/F010-delivery-coverage.md) | 399 stored balls had validated lines. 18 used direct model selections and 381 reused choices. |
| [27 Dec 2026 · Highlights](doc/features/F011-innings.md) | All 11 completed innings had three highlights each. Four selections were direct and seven reused. |

### Development

OpenAI Codex assisted with planning, code, tests and documentation. The [decision log](doc/Decisions.md) records design choices and the [bug records](doc/Bug.md) trace failures and fixes.

| Date | Work assisted by Codex | Verification |
| --- | --- | --- |
| 25 Dec 2026 | Designed the delivery log, scoring rules and replay path | [Scoring and replay tests](doc/features/F002-live-match.md) covered rollback, competing writers and 260 ordered deliveries. |
| 26 Dec 2026 | Added authentication, prediction locking, chat moderation and question handling | [Prediction tests](doc/features/F006-predictions.md) covered simultaneous requests, first-ball extras, duplicate picks and scoring boundaries. |
| 27 Dec 2026 | Added offline recovery, voice input, alerts and model-choice reuse. Investigated a 3.335-second gap between balls. | [Browser checks](doc/features/F012-offline.md) verified recovery across games. A [repeat timing test](doc/bugs/B006-simulator-gap.md) passed after the scheduler interval changed to two seconds. |

## Tests

After installing both projects, run these commands from the root. Backend tests need a development database with permission to create temporary schemas. The integrated test uses a simulated provider.

```sh
npm --prefix frontend test
npm --prefix backend test
npm --prefix backend run test:integrated
```

The [release checks](doc/features/F015-render.md) passed 29 backend and five frontend tests. The local integrated test delivered 100 balls to each of 50 clients in order, with a maximum latency of **159 ms** and a maximum ball gap of **2.12 seconds**. Public latency remains unverified. See the [live benchmark](doc/plan.md#live-delivery-baseline) to test a running deployment you operate.

## Deployment

The [Render Blueprint](render.yaml) defines a free Docker web service and a separate free PostgreSQL database in Singapore. Render supplies the private database URL. Enter `LLM_API_KEY` when prompted. Free hosting can sleep, pausing the simulator, and the free database expires after 30 days. See the [deployment steps](doc/plan.md#free-render-setup) and [Render's free limits](https://render.com/docs/free).

[Architecture](doc/architecture.md) · [HTTP API](doc/architecture.md#http-api-contract) · [WebSocket protocol](doc/architecture.md#websocket-delivery-and-replay) · [Execution flow](doc/Flow.md)
