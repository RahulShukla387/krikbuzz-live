# Provisional evaluator worksheet

No official brief located in the checkout or by public search for India AI Open Krikbuzz Round 2. User allocations and README form the working contract. Exact external schema, judging scripts, AI originality criteria, eligibility, fresh repository window, required credentials, bonus thresholds, links and hosting deadline are unverified. Estimates express engineering judgment, not a weighted test pass ratio.

|Area|max|estimate|Evidence and deductions|
|---|---:|---:|---|
|M1|10|9|Login, role enforcement, token rejection and reload work. Shared demo and weak-password policy|
|M2|12|11|Auto tick and persistence, two full database cycles, restart, free hits and chase. Decimal ties|
|M3|20|17|50-client baseline and replay passed locally. No public proof, variable stress tail|
|M4|15|12|Correct tiers, server-owned settlement and concurrent lock. Orphan picks, incomplete tie coverage|
|M5|10|8|Chat delivery, limits and configured failure handling. Obfuscation and hosted abuse coverage|
|M6|18|11|Real Gemini commentary and friendly moderation, restricted facts. Hosted check failed, past innings and summary gaps|
|M7|15|11|Windows build, browser and offline journey, docs. Readiness and access gaps, no live hosting evidence|
|Mandatory|100|79|Provisional only|

## Contract map

Base /api/matches/demo. Existing E rows use original test names, independent A rows include expected HTTP status. Contract sampled against README, not an external validator.

- GET /api/health exact status ok, GET /api/matches demo and window. POST /api/auth/signup 201 and login 200 return user and token. Invalid schema 400, duplicates 409, invalid credentials 401.
- GET /snapshot state and recent data used by Chromium. GET /balls?since=N exclusive ascending balls. WS /ws?matchId=demo&since=N ball with integer seq, then state. Invalid cursor forms rejected. Unknown HTTP match 404. Invalid WS match check reviewed in hub.js. Raw malformed frames untested.
- POST /predictions 201 prediction, conflicts 409. GET /predictions personal records and /leaderboard cycleId and leaderboard exercised by browser. Sorting points descending, fewer plays then user ID in database.js. Explicit equal-score integration fixture outstanding.
- POST /chat 201 message, 422, 429, configured moderation failure 503. POST /ask 200 answer, seq, source or 429. POST /simulate 200 ball for admin, 403 fan. Notifications POST disabled 503 verified. Enabled POST and DELETE lifecycle unverified.
- Shared fan login worked. Admin supplied only in isolated fixtures. README documents local key file and deployment variables. No public endpoint or external evaluator account verified.

## Bonus eligibility without weights

Offline PWA has the strongest evidence. Chromium waited for service-worker readiness, reloaded offline, saw a warning and scorecard and returned live. Exact freshness and cached numeric equality not asserted. Three distinct highlights and cycle persistence tested with synthetic selections and fallback. No hosted summary evidence. Redis pub/sub, periodic Mongo catch-up and Mongo-backed limits reviewed only, no dedicated Redis executable or test URL. No leader election. Voice recognition fills editable text, with typed submission and error paths. Real microphone permissions untested. Push code persists subscriptions, uses VAPID and sends on wickets, with removal paths. No actual device delivery, expiry or unsubscribe demonstration. No points claimed for unverified bonus paths.

