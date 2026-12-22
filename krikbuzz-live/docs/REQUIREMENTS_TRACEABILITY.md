# Release traceability

The supplied V2 instructions and U03/U04 are the reference. No independent official screenshot or signed evaluator rubric was available. No public checks have been completed. Points remain for the evaluator to assign. E numbers in the generated CSV depend on Redis selection. Stable test identifiers below use suite and test name or A number.

|Area|Implementation and principal files|Local evidence|Open external gate|
|---|---|---|---|
|M1 · 10|app.js, auth.js, password.js, Fans.jsx, main.jsx. Normalized signup, JWT, current roles, optional verification|API, profile and registration journey passed|Deliver a real OTP and test proxy trust|
|M2 · 12|engine.js, database.js, migrate.js. Persistent continuous demo with leased simulation|Two 240-ball cycles, cadence, stale lease, restart|Confirm three versus five seconds and Atlas|
|M3 · 20|hub.js, client/src/match.js. Native WS, cursor, bounded recovery|50 local clients passed, 500 control caveat|Public WSS and latency|
|M4 · 15|database.js and Score.jsx. Unique windows, 10/3/0, void policy|Race, partial over, tie order, A627|Hosted fan journey|
|M5 · 10|app.js, hub.js and ai/match.js. Shared windows, rule and model moderation|429, 422, 503, obfuscation, genuine Gemini rejection|Evaluate broader language samples|
|M6 · 18|ai/provider.js, budget.js, jobs.js and match.js|Live Gemini checks, mocked fault matrix, job recovery|Plan capacity and hosting budgets. Templates remain possible|
|M7 · 15|React components, Windows scripts, Dockerfile, tests|Build, Windows smoke, Chromium at eight widths|Hosting through 31 January 2027|
|G1|Two eligible hubs and shared Redis|Real WSL Redis, takeover, relay interruption and recovery|Production Redis and load balancer|
|G2|Validated three-line reports|Live synthetic Gemini highlights and persistence tests|Live hosted innings|
|B1|push.js, main.jsx, sw.js|Mock send, dedup, unsubscribe and 410 cleanup|Physical browser push|
|B2|sw.js and match.js|Chromium cached reload and recovery|Device install and update|
|B3|Fans.jsx|Mock speech and explicit submission|Microphone permissions and speech engine|

## V1 and manual issues

All server paths are relative to server/src. Client files live under client/src.

|Issue|Cause and implementation|Regression identifier and status|
|---|---|---|
|K01 orphan pending picks|Settlement touched only the delivered over. database.js and migrate.js void later picks|A627 and integration M4 void passed|
|K02 wrong innings|Generic score won over time scope. ai/match.js selects frame and roster|A443, M6 named batter passed|
|K03 target and summary|Missing facts added in ai/match.js|A452–453 passed|
|K04 dotted insults|Separators escaped rules. ai/match.js normalizes variants|A463–508 and M5 matrix passed|
|K05 decimal ties|Binary toFixed replaced with scaled rounding in engine.js and Score.jsx|180 LCG seeds passed|
|K06 winning extras|Future phrase allowed. ai/match.js narrows terminal vocabulary|M6 terminal Wd/Nb passed|
|K07 parallel writers and stale health|Independent timers lacked fencing. database.js lease and app.js readiness|M2 stale and expired lease plus G1 takeover passed|
|K08 replay cost|Unbounded simultaneous reads. hub.js shared high-water reads, queue, batch, cap and app.js request limits|A631, paused replay passed. Prolonged slow clients untested|
|K09 shared identity and proxy limits|Production demo defaults off, explicit trusted hop count in main.js and app.js|M1 demo disabled and M7 settings passed. Public proxy pending|
|K10 stale admins|Seed only added roles. app.js reconciles configured admin and increments versions|M1 retired administrator passed|
|K11 / U03 silent fallback|Gemini returned the sentence as intent. ID-only prompt, validated parser, strict diagnostic and redacted errors|quota.test.js, real check:ai passed|
|K12 stale panels|Only balls replayed. match.js reloads snapshot metadata on reconnect|M3 reconnect without reload passed|
|K13 burst failures|Shared process stalled accepts. hub.js coalesces reads and client retries have jitter|A632–634 passed. A635 still fails in same-process Windows burst. Separate server and staggered controls passed|
|K14 / U02 weak passwords|Length alone allowed blank and common strings. password.js used in signup and UI|M1 compromised and password boundaries passed|
|K15 / U04 idle requests|Unconditional commentary and no budgets. main.js interval, hub.js presence, budget.js and jobs.js|Idle API test, cooldown, quota and backup tests passed|
|U01 email ownership|No verification step. auth.js adds supplementary single-use challenges|M1 expiry and replay passed with injected sender. Real mail pending|
