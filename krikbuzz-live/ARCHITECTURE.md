# Architecture

Krikbuzz Live is one Node application with independently testable modules. React and the Express API use one origin. A dedicated simulator supplies an always-live fictional T20 match. The native WebSocket protocol matches the Round 2 contract.

## Delivery path

```mermaid
flowchart TD
  A["Fenced simulator, default 4.5 seconds"] --> B["Pure scoring engine"]
  P["Authenticated fan prediction"] --> C["MongoDB transaction"]
  B --> C
  C --> D["Match, ball and prediction records"]
  D --> E["WebSocket hub"]
  E --> F["React match centre"]
  D --> G["Async commentary and highlights"]
  G --> H["Provider adapter"]
  H --> I["Validate output and store by sequence"]
  I --> E
  E --> J["Optional Redis channel"]
  J --> K["Second WebSocket hub"]
  K --> L["Other fans"]
  F --> M["Express auth, chat and ask"]
  M --> H
  M --> D
```

## Modules and ownership

| Module | Responsibility |
| --- | --- |
| `server/src/engine.js` | Pure delivery transitions, over boundaries, free hits, chase, legal balls and pick scoring. |
| `server/src/database.js` | Native MongoDB driver, transaction boundaries, indexes, sliding limits and ranking aggregation. |
| `server/src/hub.js` | WebSocket upgrades, ordered replay, liveness, local delivery and optional Redis fan-out. |
| `server/src/app.js` | REST contracts, server-side access control, simulation scheduler and dispatch after commit. |
| `server/src/ai/` | Fixed provider endpoints, JSON handling, constrained language output, match facts and moderation. |
| `server/src/push.js` | Validated browser subscriptions and bounded concurrent Web Push requests. |
| `client/src/match.js` | Snapshot, socket cursor, duplicate detection, reconnect and offline scorecard. |
| `client/src/Score.jsx` and `Fans.jsx` | Match views, account form, predictions, chat, voice and Q&A. |
| `client/public/sw.js` | App shell cache, network-first refresh, push events and notification clicks. |

## MongoDB records

| Collection | Key or index | Invariant |
| --- | --- | --- |
| `users` | Unique email | Server assigns the role, bcrypt hash stays private. |
| `matches` | `_id = demo` | One current state with a cycle ID, sequence, first innings and current frame. |
| `balls` | Unique `matchId + seq` | Every committed delivery is replayable. Only commentary and its source may change. |
| `predictions` | Unique `matchId + cycleId + innings + over + userId` | One choice per fan and window. Points start null and settle once. |
| `chat` | `matchId + at` | Only approved messages are persisted and broadcast. |
| `highlights` | Unique `cycleId + innings` | Three selected factual lines for this one-match simulation. |
| `limits` | Unique `_id` and TTL on `expires` | One atomic sliding time window for each action and identity. |
| `subscriptions` | Unique push endpoint | The subscription stays on the server. Expired endpoints are pruned. |

There is no separate mutable points counter. A sum over settled predictions produces the top 100, ordered by total points, fewer predictions and then user ID. Settlement writes absolute values. If the operation retries, there is no second increment.

## Correctness at the boundary

**Scoring.** The delivery sequence counts all events. Six legal balls complete an over. A wide or no-ball gives one extra, leaves the legal count unchanged and still locks the over. A free hit remains active across a wide. Strike changes on odd runs and at the end of an over. The app displays whole overs plus the remainder, and computes the rate as six times runs divided by legal balls. The rate starts at zero. Ten wickets, 120 legal deliveries or reaching the chase target ends an innings. A terminal partial over settles using its actual runs. The next delivery begins the next innings or a new cycle without resetting the sequence.

**Simplifications.** The simulated vocabulary contains dots, singles, twos, threes, boundaries, bowled dismissals and one-run wides or no-balls. There are no byes, run-outs, DLS interruptions, field positions or super overs. Names, event weights and lineups are fictional. A first-ball prediction window can be short when the app starts. The next window usually opens on the first delivery of the current over.

**Locking.** A transaction inserting a prediction increments a revision on the same match document updated by the simulator. If the first delivery races the prediction, one transaction retries against the committed state. A unique index catches two requests from one fan. Prediction targets use one-based innings and over. The browser sends the cycle ID as an additional stale-tab check.

**Recovery.** The first page request fetches a recent snapshot. The browser then opens `/ws?matchId=demo&since=N`. The hub registers the connection before reading the database high-water mark. It sends stored deliveries from N+1 through that value in order. If another delivery arrives, the highest pending sequence advances. The hub repeats the missing range read before resuming direct broadcasts. MongoDB is the replay buffer, so a long catch-up does not require a long per-socket array. A gap triggers recovery, a duplicate is ignored, and very slow sockets are disconnected so they can replay. The browser keeps a rolling view of 100 balls. A full reload starts with a fresh snapshot. Reconnect refreshes chat, reports and rankings through the snapshot before resuming the delivery cursor. Reopening the page refreshes those panels after a long disconnect.

**Model boundary.** The live ball is persisted with a factual template before AI is scheduled. Each language call has a timeout. At most 12 requests are active in a process. Invalid replies, overload or provider failures preserve the template. Successful commentary is assembled from provider-selected, ball-specific phrases and updated by sequence. It cannot introduce a new statistic. The Q&A layer computes named scorecard facts, rejects unsupported topics and uses a model only to choose a fact identifier. An unknown ID cannot execute code or query the database. A wrong intent classification can still return an irrelevant fact. Highlights select three distinct verified lines. A configured moderator must explicitly approve a message. A failed or malformed moderation response returns 503. Without credentials only the local rule filter runs.

## V2 coordination and recovery

The configured admin identity is reconciled at startup. Signup and login issue 12-hour HS256 tokens with user ID and session version. Requests reload the account. Logout increments its version. Optional email codes use an HMAC digest and a conditional one-time write.

A MongoDB lease on matches uses database time, renewable expiry, owner ID and an increasing fence. The transaction checks the fence, expiry and next due time while replacing state. An old automatic writer cannot commit a stale delivery. Eligible peers compete again after expiry or release. SIMULATOR=false disables candidacy. Admin simulation is an intentional manual delivery. GET /api/ready checks commit age. Health remains a Mongo ping.

The unique ball key provides replay. Socket initialization coalesces concurrent state reads. There are 24 concurrent replay readers, 128-document cursor batches, admission limits, bounded socket output and no forced history truncation. HTTP history is streamed with a 32-reader cap. Redis pub/sub carries fanout and short-lived audience presence. A 2.5 s repair poll covers missed deliveries. Chat combines Redis sorted-set limiting with a shared Mongo window during outages. Non-ball panels reload on browser reconnection.

Transactions void unplayed future picks at innings end. Final partial overs score their actual runs. Void picks count for neither total nor plays. The migration marker records the one-time historical backfill. New indexes cover cycle snapshots, personal picks and ranking scans. Run rates round half up at hundredths using integer counts.

A delivery with viewers queues a unique aiJobs record in its transaction. Idle deliveries get templates. Four workers per process claim due jobs, with a 30 s lease, three attempts, a two-minute TTL and up to 128 unexpired jobs. The unique sequence and conditional source update guard duplicate publication. A crash during external I/O can cause a repeated provider call. Summaries use three server facts and a unique innings index. Summary generation is best effort after commit. IDs for Ask the Match are classified separately from numeric text. Provider cooldowns and atomic Mongo request budgets bound usage. A configured moderator must approve or the message is deferred.

## Trade-offs and operational limits

At 1,000 fans the single prediction revision and simultaneous replay reads are contention candidates. At 10,000, measure full snapshot traffic, CPU, and standings aggregation. At 100,000, 1 KB alone implies 100 MB per delivery. Partition fanout, switch to deltas, precompute standings, and benchmark slow clients before making capacity claims. The modular monolith keeps transactions local at hackathon scale. The browser stores public scores locally and tokens in session storage.
- The native MongoDB driver keeps transactions explicit. The replica set requirement adds local setup, handled by a real MongoDB subprocess with a persistent data directory. Use a managed replica set in production.
- Native WebSockets accept a plain browser client. Per-socket state, replay, heartbeats and backpressure are owned by the hub.
- One process suits the evaluator's 50-client baseline. The second instance subscribes to Redis. Redis does not retain replay history. A periodic cursor check repairs gaps in ball delivery on Redis installations. There is no automatic leader election. Run one simulator, and promote a follower manually after stopping a failed leader.
- The tick is scheduled every 2.5 seconds. Database stalls or process outages can exceed three seconds. No ball is broadcast before a successful commit. A single-instance crash after a commit can delay a packet until the next event or reconnect.
- Background model jobs are best effort. A process restart can leave a stored template in place. A production service could persist pending jobs, track failed requests and replay them within a budget.
- At 100,000 fans, measure outbound bytes and per-socket buffer growth first. At 1 KB per frame, just one event is roughly 100 MB of aggregate data. This version also sends scorecard state. Reduce full state broadcasts, use compact deltas, balance many WebSocket workers and test slow clients before making a capacity claim.
- The browser stores a public scorecard in local storage for offline access. Session bearer tokens stay in tab session storage and expire after 12 hours. The service worker skips API requests. A future production pass should add account recovery, session revocation, proxy-aware rate limits and data retention controls.

