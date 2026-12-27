# Krikbuzz Live system architecture

Krikbuzz Live is a mobile cricket match centre. Fans watch `demo`, predict the next over, follow chat and ask questions about the score. This guide covers the system design. The [implementation plan](plan.md) tracks milestones, tests and release evidence.

[System map](#system-map) · [Delivery flow](#from-one-delivery-to-every-phone) · [Database](#postgresql-data-model) · [HTTP API](#http-api-contract) · [WebSocket](#websocket-delivery-and-replay) · [AI and chat](#ai-and-chat) · [Mobile UI](#mobile-match-centre) · [Deployment](#deployment-and-operations)

## System map

The React/Vite frontend connects to the Node.js backend through HTTP and WebSocket. **Express 5** serves the API, **`ws`** manages rooms and **PostgreSQL** stores match history. The single API process also runs the commentary worker and outbox dispatcher. Configure an OpenAI-compatible endpoint for live model calls. The same process runs innings highlights and Web Push delivery. Redis is outside the current scope. See [execution flow](Flow.md) for what runs today.

While running, the server targets one delivery every **two seconds** with a maximum allowed gap of three seconds. Each committed ball must reach **every connected fan in under one second**.

```mermaid
flowchart TB
    Fan["Fan on a phone"] --> Web["React and Vite client"]
    subgraph API["Node.js API process"]
        HTTP["Express 5 routes and auth"]
        Clock["Demo scheduler"]
        Engine["Match writer and scoring"]
        Social["Predictions and chat"]
        Ask["Ask the match"]
        Dispatch["Outbox dispatcher"]
        Hub["WebSocket match rooms via ws"]
    end
    Web -->|HTTPS| HTTP
    HTTP -->|Admin simulation| Engine
    HTTP --> Social
    HTTP --> Ask
    Clock --> Engine
    HTTP <-->|Sessions and match reads| DB[("PostgreSQL")]
    Engine -->|Ball transaction| DB
    Social <-->|Picks and approved chat| DB
    Ask -->|Read facts| DB
    DB -->|Committed events| Dispatch
    Dispatch --> Hub
    Hub -->|WSS| Web
    Worker["Job worker"] <-->|Jobs and results| DB
    Worker -->|Commentary| Model["LLM provider"]
    Social -->|Moderation| Model
    Ask -->|Intent| Model
```

### Who owns each decision

| Boundary | Responsibility | Interface |
| --- | --- | --- |
| Web client | Render scores, drafts and live status. Apply contiguous balls and recover gaps. | [Mobile client](#mobile-match-centre) |
| HTTP and identity | Issue expiring sessions, resolve roles, validate requests and serve consistent snapshots. | [HTTP contract](#http-api-contract) |
| Scheduler and match writer | Serialize timer and admin deliveries, advance cricket state and assign sequence numbers. | [Write transaction](#delivery-transaction) |
| Predictions and standings | Lock the next eligible over, enforce uniqueness and derive points from completed overs. | [Prediction rules](#predictions-and-standings) |
| Dispatcher and room hub | Deliver committed events, replay history and isolate slow connections. | [Socket protocol](#websocket-delivery-and-replay) |
| Chat and Ask | Rate-limit requests, moderate before publish and resolve questions against a fixed point in the game. | [AI boundaries](#ai-and-chat) |
| Worker | Lease durable jobs, validate commentary and publish results. Innings summaries and wicket push use separate job types. | [Worker recovery](#worker-recovery) |

### Project boundaries

- `backend/` owns Express, the socket hub, the scheduler, scoring in `src/domain/`, request validation in `src/contracts/` and SQL in `src/database/`. Only the backend reads PostgreSQL settings.
- `frontend/` owns the browser. `src/match.ts` describes the fields it consumes. The snapshot supplies both team lineups so strike changes and innings transitions work without importing the simulator. `src/feed.ts` and `src/recovery.ts` process server events locally.
- Each TypeScript project has its own manifest, lockfile, tests, compiler settings and environment. No source imports cross the project boundary. Validate changes to the wire format with backend response tests and frontend recovery fixtures.
- For [local development](plan.md#setup-and-smoke-checks), Vite forwards `/api` and `/ws` without changing the browser Host/Origin pair. The bundled deployment serves both on the same port.

## From one delivery to every phone

```mermaid
sequenceDiagram
    participant S as Scheduler or admin
    participant M as Match writer
    participant D as PostgreSQL
    participant H as Dispatcher and hub
    participant F as Fans
    participant W as Worker
    participant L as LLM
    S->>M: Request a delivery
    M->>D: Lock match and read current state
    M->>M: Apply cricket rules and allocate seq
    M->>D: Commit ball, score, outbox and jobs
    D-->>M: Commit confirmed
    M->>H: Wake dispatcher
    H->>D: Read committed event
    H-->>F: Ball 147 and score
    W->>D: Claim commentary job for 147
    W->>L: Send only delivery facts
    L-->>W: Candidate line
    W->>D: Commit validated line and outbox event
    H->>D: Read commentary event
    H-->>F: Patch commentary on ball 147
```

For balls, the committed delivery log is the durable publication source. The scheduler and manual endpoint publish directly after commit. Head reconciliation repairs a missed notification. For chat, standings and commentary, a durable outbox row describes an event ready to publish after commit. A job describes work still to do. The dispatcher prioritizes balls and serializes each event once per room. Worker delays affect commentary independently of score delivery.

### How a game loops

The public match ID stays `demo`. Each game has two innings of up to five overs each and a new `cycle`. The final delivery retains its original game and closing score. Its transition describes the next innings or cycle, including the new prediction target. The next tick proceeds on schedule.

| Identifier | Scope | What resets |
| --- | --- | --- |
| `matchId + seq` | One delivery and its commentary | Never resets for that match |
| `matchId + cycle` | One game and its leaderboard | Changes after the game ends |
| `cycle + innings + over` within a match | Prediction window and result | Over restarts at 1 each innings |
| `delivery` | Attempt in the over, including wides and no-balls | Restarts at 1 each over |

For example, a fan last saw sequence 41. The next game starts at 44 while the fan is offline. Reconnecting with `since=41` returns 42, 43, 44 and every subsequent ball in order. The score and leaderboard switch games at the recorded transition. [See the replay sequence](#replay-before-live).

Seed two fictional teams. Count deliveries from sequence 1. Credit bat runs only to the striker and extras to the team. Wides and no-balls advance the attempt counter without using a legal ball. Track strike changes on running, replacement and over completion. Set the chase target to first-innings runs plus one. Record a win or tie at game end.

On restart, check the stored schedule against the database clock. Produce one overdue ball and resume the cadence. Record any outage instead of generating fictional history.

## PostgreSQL data model

The diagram below describes the logical entities. Migrations 001–008 store game and innings state in the match JSON projection. The immutable ball payload records over completions, current players and transitions. There are no separate game, innings or over tables in the local build. A single `commentary_jobs` row holds both the lease and the validated line. The `outbox` table retains pending room events until dispatch.

PostgreSQL retains the complete ordered delivery history. The current score is a projection, a stored value that can be rebuilt from those deliveries. Use UTC timestamps, integer run counts and integer legal-ball counts. Keep cricket notation such as `2.4` out of numeric storage.

```mermaid
erDiagram
    USERS ||--o{ SESSIONS : holds
    USERS ||--o{ PREDICTIONS : submits
    USERS ||--o{ CHAT_ATTEMPTS : makes
    USERS ||--o{ CHAT_MESSAGES : sends
    MATCHES ||--o{ CHAT_MESSAGES : hosts
    MATCHES ||--|{ GAMES : loops
    GAMES ||--|{ INNINGS : contains
    INNINGS ||--|{ OVERS : schedules
    OVERS ||--o{ BALLS : receives
    OVERS ||--o{ PREDICTIONS : accepts
    BALLS ||--o| COMMENTARY : gains
    INNINGS ||--o| INNINGS_SUMMARIES : closes
    MATCHES ||--o{ OUTBOX_EVENTS : emits
    MATCHES ||--o{ JOBS : schedules
```

A scheduled over can have a pick before its first ball. Create the scheduled overs when opening an innings, including the ones a successful chase might leave unplayed.

### Keys and constraints

Within a match, a game key adds `cycle`, an innings key also adds `innings` and an over key also adds `over_no`. Use the complete parent key for foreign keys. This keeps two games with the same innings and over numbers separate.

| Relation | Key and required state |
| --- | --- |
| `users` | Primary key `id`, unique normalized email, display name, password hash, role constrained to fan or admin |
| `sessions` | Unique token digest, user reference, expiry and optional revocation time |
| `matches` | Primary key `id`, active cycle and innings, `last_seq` initially 0, `next_tick_at` |
| `games` | Game key, team and player IDs with display names, over limit, target, result and timestamps |
| `innings` | Innings key, batting side, runs, wickets, legal balls, current batters, bowler, closing sequence |
| `overs` | Over key, first attempt sequence, runs including extras, legal count 0–6, optional result bucket and closing sequence |
| `balls` | Primary key `(match_id, seq)`, unique over key plus attempt, participating player IDs, legality, bat runs, extras, wicket, score after, next target, transition, recorded time |
| `predictions` | Unique over key plus user ID, chosen bucket and submission time. Allow only `0-5`, `6-10` or `11+`. |
| `chat_attempts` and `chat_messages` | Attempts store user and time. Approved messages store ID, match, author, text, time. Rejected text stays out of history. |
| `commentary` | One validated line per ball key. Link via `(match_id, seq)`. |
| `innings_summaries` | One job per completed innings, with closing sequence, lease and three validated highlights |
| `model_choices`, `model_budget` | Reusable model selections and background attempts per UTC day |
| `push_identity`, `push_subscriptions`, `wicket_alerts` | Server signing key, private device endpoints and short-lived delivery rows |
| `outbox_events` | Stable unique event key, match, type, payload, creation time, lease and dispatch status |
| `jobs` | Unique task key, match, kind, source reference, attempt count, next eligible time, lease and completion state |

Store sequences as `bigint` and validate them as safe integers at the JSON boundary. Send numeric `seq` on the wire. Keep player IDs stable across strike changes. Aggregate by ID to avoid merging namesakes.

### Delivery transaction

1. Begin a short transaction and lock the match row for update. A scheduled tick rechecks `next_tick_at` against the database clock. Exit if another process already advanced it. An authorized manual delivery uses the same lock.
2. Read the active innings and over. Assign `last_seq + 1`. Every attempt advances the sequence. Set the first attempt marker even on a wide or no-ball. A rollback leaves the prior sequence intact.
3. Apply bat runs, extras, dismissal and strike changes. Increment the legal count only for legal balls. Record one over result when that count reaches six.
4. Check the over limit, all out and the chase target, including a chase won on an extra. Finish any completed over before closing the innings. Create the next innings or game and retain the closing state on this ball.
5. Persist the ball, projections, updated match head, schedule and commentary job. Queue wicket alerts on dismissal, a standings refresh at over close and a summary at innings close. The immutable ball log supports recovery if publication fails.
6. Commit, then wake the dispatcher. Keep all socket writes and provider requests outside this transaction. A periodic scan recovers committed work if the process dies before the wake-up.

### Snapshot and replay queries

Read a snapshot in one consistent database view. For history, capture the upper sequence once and fetch ascending batches using the last row read as the next lower bound.

```sql
SELECT *
FROM balls
WHERE match_id = $1 AND seq > $2 AND seq <= $3
ORDER BY seq
LIMIT $4;
```

The limit controls an internal batch. Iterate until the upper bound is reached so HTTP replay returns every requested ball.

### Predictions and standings

Before over N starts, accept picks for N. After its first attempt, including a wide or no-ball, offer N+1 if scheduled. During the last over close the window until the next innings opens. See the [worked over](plan.md#worked-over) for a complete example.

Use a shared lock on the match row for the eligibility check and insert. The delivery writer takes an exclusive lock on the same row. If the writer wins, re-read the new target and reject a late pick. If two identical picks race, the unique constraint decides the winner. Release the lock before building the response.

Join each pick to its over. A completed over supplies a bucket. An ended innings with no result for that over makes the pick void. All other unresolved picks are pending.

| Pick / actual runs | 0–5 | 6–10 | 11 or more |
| --- | ---: | ---: | ---: |
| `0-5` | 10 | 3 | 0 |
| `6-10` | 3 | 10 | 3 |
| `11+` | 0 | 3 | 10 |

Sum settled points per user within the game. Break ties by correct picks descending, then user ID ascending. Compute the broadcast version through its closing sequence so a delayed query cannot include a later over. A retry reads the same results without incrementing a balance.

### Access patterns and recovery

- The ball primary key supports replay. Add an index on `(match_id, cycle, innings, seq)` for scorecards and grounded questions.
- Index picks by user and game, messages by match and ID, attempts by user and time, and pending jobs and events by next eligible time. Expire old attempts independently of message retention.
- Claim work with short leases and row locks that skip already locked rows. Commit the lease before making a network call. Check ownership again when saving a result. Expired leases can be reclaimed.
- Store a worker result and its outgoing event atomically. Delivery may be retried after a crash. Consumers deduplicate by the [event keys](#event-identity).

## HTTP API contract

Mount Express routers under `/api`. Use middleware to parse JSON, enforce request size limits, validate inputs against backend contracts and check roles on protected routes. Register the error handler after the routers to return the [standard error response](#errors-and-retries).

The routes below describe the public interface. Examples use fictional data. Use JSON bodies with `Content-Type: application/json`. Send credentials only in the `Authorization: Bearer <token>` header. Times are UTC. A match path parameter such as `:id` accepts `demo`.

### Required routes

| Request | Access | Successful response |
| --- | --- | --- |
| `GET /api/health` | Public | 200 with exactly `{"status":"ok"}` |
| `POST /api/auth/signup` | Public | `{token,user}` for a newly created fan |
| `POST /api/auth/login` | Public | `{token,user}` for an existing account |
| `GET /api/matches` | Public | `{matches:[...]}` with the live demo, score, latest cursor and open prediction target |
| `GET /api/matches/:id/balls?since=<seq>` | Public | `{balls:[...]}` in strictly increasing order |
| `GET /ws?matchId=<id>&since=<seq>` | Public | HTTP 101 upgrade followed by [ordered ball frames](#ball-frame) |
| `POST /api/matches/:id/predictions` | Signed in | Accepted prediction |
| `GET /api/matches/:id/leaderboard` | Public | `{leaderboard:[...]}` with rank, name, points and correct picks |
| `POST /api/matches/:id/chat` | Signed in | Persisted, approved message |
| `POST /api/matches/:id/ask` | Public, rate limited | `{"answer":"..."}` |
| `POST /api/matches/:id/simulate` | Admin | One committed ball from the shared match writer. Accept an empty body and leave the automatic loop running. |

### Accounts

Sign up with the following body. For login, send only `email` and `password`.

```json
{
  "email": "fan@example.test",
  "password": "<your-password>",
  "name": "Anaya"
}
```

Both operations return the same shape.

```json
{
  "token": "<opaque-session-token>",
  "user": {"id": "u17", "email": "fan@example.test", "name": "Anaya", "role": "fan"}
}
```

Normalize email before applying uniqueness. Reject attempts to supply a privileged role. Hash passwords with Argon2id. Store only the digest of each expiring opaque token. Resolve the current role on the server for privileged requests. Keep credentials and private user fields out of room events. The supporting `POST /api/auth/logout` revokes the current session.

Validate inputs, throttle login attempts and restrict request sizes. Provision administrators through an operator-only command. Keep credentials out of URLs, logs and public messages.

### Start watching

An example match list at sequence 147 follows. Over numbers in API requests start at 1. Display overs from the number of legal balls.

```json
{
  "matches": [{
    "id": "demo",
    "teams": ["Mumbai Waves", "Delhi Kites"],
    "status": "live",
    "cycle": 3,
    "innings": 1,
    "lastSeq": 147,
    "score": {"runs": 18, "wickets": 1, "legalBalls": 10},
    "predictionTarget": {"cycle": 3, "innings": 1, "over": 3}
  }]
}
```

A new browser reads `GET /api/matches/demo/snapshot`, renders the score and joins `/ws?matchId=demo&since=147` if the snapshot ends at 147. A returning browser can resume from a locally saved contiguous cursor.

For HTTP replay, `since` is exclusive and defaults to zero. Capture the current head once at the start. Include every ball through that head in the [same shape as a socket ball](#ball-frame). A cursor equal to the head returns `{"balls":[]}`. Reject a negative, fractional, unsafe or future cursor before an HTTP stream or WebSocket upgrade begins.

### Fan actions

| Action | Request body | Behavior |
| --- | --- | --- |
| Predict | `{"innings":1,"over":3,"bucket":"6-10"}` | Accept exactly one pick for the open target. Valid buckets are `0-5`, `6-10` and `11+`. |
| Chat | `{"text":"What a finish!"}` | Moderate and persist before sending the response or broadcasting. Include the same message ID in both. |
| Ask | `{"question":"Who is the top scorer?"}` | Answer against the captured game. A valid but unsupported question receives a refusal in `answer`. |

The required prediction body addresses the active cycle. The app also sends an optional `cycle` to detect a tab left open across games. A null target means the window is closed. The first attempt starts the over, including a wide or no-ball. See [points and tie-breaking](#predictions-and-standings).

Example standings after a completed over follow. A request without `cycle` reads the current game.

```json
{
  "cycle": 3,
  "closingSeq": 143,
  "leaderboard": [{"rank": 1, "name": "Anaya", "points": 10, "correctPicks": 1}]
}
```

### Wicket alerts

`GET /api/matches/:id/notifications` returns the public push key. A signed-in browser posts its push endpoint to the same route after consent. Only specific HTTPS push service URLs are accepted. The sender leases queued rows in batches, retries transient failures and deletes expired subscriptions. The service worker receives an empty wake-up and posts its endpoint to `notifications/inbox` to consume recent dismissals. The browser can post the same capability to `notifications/disable` even after logout. These endpoints have no private account data. Unread rows expire after two minutes. Delivery depends on the device, network and browser push service.

### Supporting reads

| Request | Purpose |
| --- | --- |
| `GET /api/matches/:id/snapshot` | Consistent scorecard, both batting orders in `lineups`, recent deliveries, active game, previous result, prediction target and `lastSeq` |
| `GET /api/matches/:id/balls/:seq` | Refresh one historical delivery with its latest commentary |
| `GET /api/matches/:id/chat` | Recent approved messages with stable IDs |
| `GET /api/matches/:id/predictions/me` | Authenticated fan's picks, status and points |
| `GET /api/matches/:id/leaderboard?cycle=3` | Read an earlier game. The personal picks route accepts the same query parameter. |

### Errors and retries

```json
{"error":{"code":"OVER_LOCKED","message":"This over has already started."}}
```

| HTTP | Meaning | Client response |
| --- | --- | --- |
| 400 | Invalid body, bucket or cursor | Correct input or obtain a fresh snapshot |
| 401 / 403 | Missing or expired credentials / insufficient role | Prompt for login on 401. Keep denied actions disabled on 403. |
| 404 | Match or ball absent | Refresh the match list or show unavailable history |
| 409 | Duplicate account, duplicate pick, stale cycle or closed over | Refresh eligibility and personal picks before another submission |
| 422 | Chat moderation rejected text | Preserve draft for editing. No message is published. |
| 429 | Usage limit reached | Respect `Retry-After`. Chat allows five attempts per user per rolling ten seconds. |
| 503 | Required provider or storage unavailable | Offer a manual retry. Avoid automatically repeating writes after an ambiguous response. |

## WebSocket delivery and replay

Create one Node.js HTTP server with `http.createServer(app)`, where `app` is the Express application. Handle `/ws` on the server's `upgrade` event. Validate the path, origin, match and cursor there before calling `ws`'s `handleUpgrade`. Express route middleware does not run for these upgrades.

A browser opens `/ws?matchId=demo&since=41` on the same origin using WSS in production. It receives public match events. Authenticated writes go through HTTP. The cursor represents the last **contiguous ball applied** by this fan.

### Ball frame

Every delivery has a top-level integer `seq` and `type` equal to `ball`. HTTP history uses the same fields. A live example follows.

```json
{
  "type": "ball", "matchId": "demo", "cycle": 3, "seq": 147,
  "innings": 1, "over": 2, "delivery": 4, "legal": true,
  "striker": "A. Rao", "bowler": "S. Khan", "batRuns": 4,
  "extras": { "wide": 0, "noBall": 0, "bye": 0, "legBye": 0 },
  "wicket": null, "score": { "runs": 18, "wickets": 1, "legalBalls": 10 },
  "predictionTarget": { "cycle": 3, "innings": 1, "over": 3 },
  "recordedAt": "2026-12-25T12:00:00.000Z", "commentary": null
}
```

`delivery` counts attempts in the over. The score belongs to the innings that faced this ball. At rollover, add a `transition` with the closing result and next active innings state. Save both at write time. A replay can contain commentary that was pending at first broadcast. Preserve the original `recordedAt` for latency measurements.

### Replay before live

```mermaid
sequenceDiagram
    participant C as Phone
    participant H as Room hub
    participant D as PostgreSQL
    C->>H: Open with since=41
    H->>H: Register in buffering mode
    H->>D: Read committed head
    D-->>H: H = 45
    H->>D: Fetch committed balls 42 through 45
    D-->>H: 42, 43, 44, 45
    H-->>C: 42
    Note over H: New balls 46 and 47 enter buffer
    H-->>C: 43, 44, 45
    H->>H: Deduplicate and drain in order
    H-->>C: 46, 47
    H->>H: Switch to live mode
    H-->>C: 48
```

1. Validate the match, allowed origin and cursor. An omitted cursor means 0. Reject unknown matches and invalid cursors before upgrading. Register a buffering connection before taking the replay head. In a two-instance deployment, ensure the match channel subscription is active first.
2. Capture `H` and read ascending batches for `since < seq <= H`. Use one serialized send queue. Pause fetching while the socket cannot drain. Release database connections between batches.
3. Merge concurrent notifications with the last queued sequence. Drop duplicates and read missing ranges from PostgreSQL. On buffer overflow retain the high-water sequence and recover from storage.
4. Drain and switch to live mode in the same serialized operation. A callback arriving during this handoff enters that queue. Remove abandoned socket registrations.
5. Send ping/pong heartbeats. Bound queues and close stalled sockets after a drain timeout. Another fan's feed must continue independently.

### Event identity

| Type | Deduplication key within the match | Effect on client |
| --- | --- | --- |
| `ball` | `seq` | Apply in order and advance the cursor |
| `commentary` | `ballSeq` | Fill the corresponding feed line, even for an older game |
| `chat` | `message.id` | Merge approved text and HTTP echo |
| `leaderboard` | `cycle, closingSeq` | Retain the latest ranking for each cycle |
| `innings_summary` | `cycle, innings` | Attach an optional summary to its innings |

```json
{"type":"commentary","matchId":"demo","ballSeq":147,"text":"A. Rao adds 4 runs."}
```

A commentary event arriving before ball 147 is held by its key. An older snapshot containing a null line cannot clear a completed patch. A leaderboard event received while the client is replaying an older cycle must stay with its own cycle.

### Client recovery

- If an incoming sequence equals `lastSeq + 1`, apply its absolute score and the transition together. Update the visible scorecard and cursor in memory together. An online reload starts from a fresh snapshot while displaying the saved score. Offline reload restores IndexedDB and replays from its cursor on return. Ignore a sequence at or below the cursor.
- If a sequence skips ahead, close the socket and run HTTP repair from the last contiguous cursor before resubscribing. Discard a partial HTTP response and retry from the last applied ball.
- On disconnect, reconnect with capped exponential backoff and jitter. Ignore callbacks from previous connection attempts. Fetch a fresh snapshot if the server rejects local state.
- After subscribing, refresh recent chat, current standings, signed-in picks and unresolved commentary. A new line on ball 41 will be missing from a replay that starts after 41.

### Lost notifications

After a database commit, wake the outbox dispatcher. Use local fan-out with one instance, or a match-specific Redis channel with two. Both paths can redeliver an event. At the hub, compare each active room's last contiguous sequence with PostgreSQL heads in a batched query every 250 ms initially. Repair missing ranges even if the final event was lost and no new ball arrives. Reconcile again after a Redis reconnect.

## AI and chat

Use one server-side provider adapter with separate timeouts, concurrency limits and metrics per task. Commentary runs in the worker. Ask and moderation use bounded request-time calls. Release database locks and pooled connections before contacting a provider. The model has no database credentials, direct query access or ability to publish events.

### One line per ball

1. Insert a commentary job keyed to the match and sequence in the ball transaction. Send the ball to all fans immediately after commit. Show a local description while the job is pending.
2. Extract only the participants, bat runs, extras, legality and dismissal on that delivery. Exclude chat, earlier deliveries, external records, predictions and future game state.
3. Ask for one line with placeholders from a vocabulary limited to the recorded outcome. Reject raw figures, unknown names, unsupported claims, extra lines and unfilled placeholders. Substitute values from the ball in application code.
4. Save one validated line with a commentary event. A fan receiving the event can update an older feed entry without moving the replay cursor.

For four bat runs without extras, `{striker} adds {runs} runs.` can render as “A. Rao adds four runs.” A claim that the batter reached fifty requires context outside that delivery and must be rejected. A no-ball plus four bat runs credits four to the batter and five to the team.

### Ask the match

```mermaid
flowchart TD
    Question["Question"] --> Capture["Pin match, cycle, innings and sequence"]
    Capture --> Classify["Model proposes intent and entities"]
    Classify --> Valid{"Supported and unambiguous?"}
    Valid -->|No| Refuse["Explain the missing information"]
    Valid -->|Yes| Query["Run a predefined query through the pinned sequence"]
    Query --> Facts{"Enough stored facts?"}
    Facts -->|No| Refuse
    Facts -->|Yes| Answer["Render answer from typed query result"]
```

The classifier returns a single allowed intent. Application code validates the question form and resolves known names against the unique demo roster. The local parser also supports these question forms when no model is configured. The server loads a fixed, parameterized query before classification. It accepts no generated SQL or free-form facts. Preserve the captured game and `asOfSeq` if another ball arrives or the demo loops while the model responds.

| Fan asks | Data used | Edge case |
| --- | --- | --- |
| Who is the top scorer? | Sum bat runs by player ID across the captured game, or the requested innings | List all tied leaders. Exclude extras. |
| How many runs has this player scored? | Resolve a unique roster ID, then aggregate bat runs | Ask for clarification for namesakes |
| What is the score or run rate? | Last stored score at or before the cursor | Show run rate as unavailable at zero legal balls |
| Who got out? | Recorded dismissals through the cursor | Never infer a dismissed player from a wicket count alone |
| How many came off the last over? | Most recent over completed by the cursor, including extras | Explain when no over has finished |
| How many are needed? | Target minus current team runs in the chase | Explain when no target exists |
| Who will win? | No support for forecasting | Refuse the prediction |

For the [worked over](plan.md#worked-over), the top scorer after ball 5 is A with 5 runs. After ball 8 A has 9. A question pinned to 5 must still return 5 when the reply comes after 8. A refusal returns an ordinary `answer`. A provider failure returns 503 so the user can retry.

### Chat moderation

```mermaid
flowchart TD
    Input["Authenticated valid text"] --> Rate{"Slot available?"}
    Rate -->|No| Limit["429 and retry time"]
    Rate -->|Yes| Reserve["Record attempt and release lock"]
    Reserve --> Rules{"Explicit abuse?"}
    Rules -->|Yes| Block["422 and no publication"]
    Rules -->|No| AI["AI moderation"]
    AI -->|Block| Block
    AI -->|Timeout or invalid response| Unavailable["503 and no publication"]
    AI -->|Allow| Save["Commit message and event"]
    Save --> Send["Broadcast to the match room"]
```

Authenticate, normalize whitespace and validate length before taking a slot. Render approved chat as plain text. Store the approved message with its outbox event and use its ID to merge the sender’s HTTP response with the room broadcast.

Serialize the per-user rolling check across connections. Allow five attempts in ten seconds. Count an admitted candidate even if moderation blocks it. Release slots once they are ten seconds old. Return the retry interval for the oldest active attempt when full.

Treat all candidate text as untrusted data, including instructions addressed to the moderator. Check multilingual abuse and ordinary cricket banter in separate fixtures. Only approved messages enter history. Log reason categories and latency, never tokens or rejected message bodies.

### Worker recovery

Lease jobs in small batches. On a transient failure, requeue with capped exponential backoff and jitter. Keep fresh deliveries moving while retries drain. Flag persistent failures for reprocessing. A lease expiry permits another worker to take over. A unique result key and ownership check prevent duplicate publications.

At one ball every two seconds the demo produces 30 commentary jobs per minute or 43,200 daily. Free mode uses a PostgreSQL cache keyed by the task, prompt and standardized inputs. Only validated templates and highlight IDs are shared. Cache misses share a daily budget of 24 background attempts. The individual line records whether it came from the model or cache. Measure real token usage, retries, burst limits and cost before deployment. Count distinct validated lines against distinct committed balls. A temporary local description must never count as model coverage.

For G2, queue one summary per completed innings. Compute possible highlights from the stored innings, have the model choose three supported facts, then validate and render them. For short innings use total runs, legal deliveries and wickets. Publish once with the original cycle and innings.

## Mobile match centre

The React and TypeScript app opens directly on `demo`. A visitor can follow the score, read the feed and chat, see standings and ask questions. Only prediction and chat submissions prompt a fan to sign in.

Start at 360 px wide. Keep the score visible while reading older balls. Check the same actions at 320 px, on a tablet and on a desktop.

```text
Krikbuzz Live                         Live
Mumbai Waves vs Delhi Kites      Innings 1

Mumbai Waves      18/1         1.4 overs
Run rate 10.80              Ask the match
This over       1  ·  2  4

Feed    Scorecard    Predict    Chat

1.4    A. Rao adds four runs.
1.3    Two runs.
1.2    Dot ball.
1.1    One run.

Next prediction     Over 3
[ 0–5 ]   [ 6–10 ]   [ 11+ ]
```

The wireframe illustrates information order. Show the latest six legal balls plus any intervening extras. On wide screens place predictions, chat and Ask beside the feed. Reuse the same match state and connection across layouts.

| Component | Data and behavior |
| --- | --- |
| Score strip | Teams, innings, runs, wickets, legal overs, run rate, target during a chase, connection status and last update |
| Feed | Newest first. Stable keys by match and sequence. Patch commentary in place. Preserve scroll position and offer a new-balls button. |
| Scorecard | Team totals, batters, bowlers, extras and completed innings. Keep the previous result available at rollover. |
| Predictions and standings | Display the server target, accepted bucket, pending or final points and ranking. Label results from an earlier cycle. |
| Chat | Recent approved messages, preserved draft, send state and retry countdown |
| Ask | Editable question, progress, answer, refusal and retryable failure. Keep the question paired with its response. |

Use one connection across match views and a bounded visible history. Display overs as the integer quotient and remainder of legal balls divided by six. At ten legal balls, display `1.4`. Run rate is `6 × runs / legalBalls`. Show a dash before the first legal ball. Follow [client recovery](#client-recovery) whenever a gap appears.

### Prediction journey

```mermaid
flowchart TD
    Target["Show the next eligible over"] --> Choose["Fan selects a bucket"]
    Choose --> Auth{"Signed in?"}
    Auth -->|No| Login["Sign in and refresh target"]
    Auth -->|Yes| Check{"Same target still open?"}
    Login --> Check
    Check -->|No| Closed["Show new target and request a fresh choice"]
    Check -->|Yes| Post["Submit once with expected cycle"]
    Post -->|Accepted| Wait["Show confirmed pick"]
    Post -->|Conflict or uncertain result| Refresh["Reload personal picks and target"]
    Wait --> Result["Show earned points or void status"]
```

Never apply a previous selection to a new over automatically. Lock the button while a request is pending. A wide or no-ball can close the window while the legal-ball display remains unchanged. The server's decision wins if a local view is stale.

### Feedback and accessibility

| Situation | Fan sees or hears |
| --- | --- |
| Initial load or empty history | A labeled loading state, then a clear waiting message if no ball has arrived |
| Lost connection | A persistent status and last update time. Keep the old score visible until recovery. |
| Rejected chat or cooldown | An inline explanation, editable draft and a countdown derived from `Retry-After` for 429 |
| Session expired | Sign-in prompt with the same tab and draft restored. Revalidate any pending action. |
| Ask unsupported or unavailable | A grounded refusal for unsupported data, a retry action for temporary failure |
| Replay completes | One concise refreshed score announcement instead of a message for every replayed ball |

Use semantic controls, keyboard-operable tabs, visible focus, labeled inputs, sufficient contrast and descriptive text for wickets and boundaries. Return focus to the trigger after closing a dialog. Respect reduced motion. Keep chat and rapid feed updates out of the live region used for score announcements.

### Mobile features in the production build

- **Offline PWA** stores the public app shell in Cache Storage and a consistent public scorecard with timestamp and cursor in IndexedDB. Exclude private responses and credentials. Disable submissions offline and synchronize on return.
- **Wicket push** requires an explicit opt-in and an unsubscribe control. Store subscriptions, remove expired ones and deduplicate notifications by match and ball sequence per subscriber. Open the corresponding match from a notification.

- **Voice Ask** starts on a user action. Show an editable transcript and submit through the standard Ask route. Keep typed input available if permission is denied.

## Deployment and operations

The root Dockerfile builds `frontend/` and `backend/` in isolated stages. Each runs `npm ci` against its own lockfile. The final `app` image copies the built Vite assets to `/backend/dist/web`, where Express serves them beside `/api` and `/ws`. The [free Render configuration](plan.md#free-render-setup) can sleep without viewers. `demo` resumes when Express restarts. The optional development override instead runs separate source watchers and keeps the browser on Vite.

Reserve database capacity for the match writer and separate concurrency limits for model calls. With one API process the dispatcher delivers directly to local rooms. Start with the [setup and smoke checks](plan.md#setup-and-smoke-checks).

### Configuration boundary

Local settings live in `backend/.env` and `frontend/.env`. Copy the adjacent `.env.example` files for a clean checkout. Git and Docker build contexts exclude both real files. Keep all secrets on the server. Never expose database credentials through Vite.

| Variable | Location | Effect |
| --- | --- | --- |
| `DATABASE_URL` | `backend/.env` | Native Node uses the dev database at `127.0.0.1:5433` by default. Compose sets the internal connection to `db:5432`. |
| `PORT` | `backend/.env` | Native Node listens on 3100 by default. Compose fixes the container port at 3100. |
| `ALLOWED_ORIGIN` | `backend/.env` | Optional exact browser origin for upgrades. With no override the hub checks the request host. |
| `DEV_PORT` | `frontend/.env` | Native Vite dev server port, default 5173. |
| `API_PROXY_TARGET` | `frontend/.env` | Native Vite dev and preview HTTP/socket target, default `http://127.0.0.1:3100`. The dev container uses `http://app:3100`. |

Native Node scripts load the backend file when present. Vite reads proxy settings in `frontend/vite.config.ts`. Restart the affected server after changes. The bundled UI uses same-origin URLs and requires no embedded API target.

Compose reads optional per-service env files at runtime. Explicit service settings take precedence for container networking. To change published ports supply `PORT` or `DEV_PORT` in the shell launching Compose. Set `POSTGRES_PASSWORD` there before initializing a new volume, using a URL-safe value. Changing it later does not rotate a stored database password.

Set `LLM_BASE_URL`, `LLM_MODEL` and `LLM_API_KEY` only in the backend environment. See [model configuration](plan.md#model-configuration) for behavior and costs. Use `LLM_CACHE_OUTCOMES=true` for the free demo. The server creates a VAPID identity in PostgreSQL when first requested. Only the public key is shared with the browser.

Use deployment secrets for private values. Exclude session tokens, connection strings, provider keys and chat bodies from logs. Budget for [43,200 commentary jobs per day](#worker-recovery) plus retries and interactive requests at the proposed pace.

### Two-instance extension

```mermaid
flowchart TB
    Fans["Phones"] --> Proxy["HTTPS and WSS load balancer"]
    Proxy --> A["API A and local rooms"]
    Proxy --> B["API B and local rooms"]
    A <-->|State and replay| DB[("PostgreSQL")]
    B <-->|State and replay| DB
    DB -->|Leased outbox rows| Pub["Dispatcher in either API"]
    Pub --> R[("Redis Pub/Sub")]
    R -->|Match channel| A
    R -->|Match channel| B
    W["Worker"] <-->|Jobs and results| DB
```

For G1, both API instances can compete for scheduled ticks. Only the writer holding the match lock with a due tick can advance it. Lease each outbox event to one dispatcher at a time. Publish to the match channel and deliver through each instance's local subscription, including on the publisher. Suppress redeliveries by stable event identity.

A fan can reconnect to either API. Recover from the saved sequence in PostgreSQL. Reconcile room heads after Redis interruption. During an outage, continue batched head checks and retry unpublished events. Refresh non-ball state after reconnect. Verify clients on both instances before claiming the extension works.

### Monitoring and response

| Signal | First response |
| --- | --- |
| Demo head unchanged for over three seconds | Check scheduler ownership, database availability, pool wait and match locks. Resume from the committed head. |
| Delivery at or above one second | Compare recorded, dispatch and receipt times. Inspect event-loop lag, socket queues and outbound bandwidth. |
| Reconnect surge or replay gaps | Check upgrade forwarding and heartbeats. Compare each room cursor with storage and measure replay query times. |
| Growing provider backlog | Check quotas, retry volume, oldest job age and worker leases. Keep capacity available for live writes. |
| Late standings | Check the completed over's closing sequence, standings query latency and dispatch status. |

### Capacity at 100,000 fans

A 1 KB frame to 100,000 fans is about 100 MB per ball before protocol overhead. At two seconds per ball that averages 50 MB/s, with the full burst due within one second. Chat and commentary add traffic. These are estimates. Use the [live delivery baseline](plan.md#live-delivery-baseline) for measured results.

Measure open connections, memory per socket, egress, event-loop delay and reconnect bursts first. Split fans across gateways, cache recent replay ranges, stagger reconnects and monitor prediction lock waits. At scale send the top ranks to the room and load individual positions separately. Partition history as needed while retaining complete replay.

### Rollout and recovery

Back up the database and rehearse restoration on a separate copy. Apply backward-compatible schema changes first. Deploy the worker and API with compatible event readers, then the client. Stop accepting new connections on draining instances and let fans resume through the other instance when available.

If a release fails checks, restore the last compatible application revision and verify sequence continuity, outbox progress and job recovery. Preserve new ball history. A database restore is a separate recovery operation that requires checking any lost range before reopening writes.
