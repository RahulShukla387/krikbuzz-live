# V2 test evidence · 23 December 2026

Windows, Node 22.19.0, npm 11.17.0, Playwright Chromium, MongoDB 7.0.50 disposable replica sets, Redis 8.0.5 from Ubuntu packages under WSL. The assistant ran tests without touching the developer database. V1 evidence remains under audit/ and docs/TEST-REPORT.md. V2 reports and generated data use different paths.

|Suite|Executed|Passed|Failed|
|---|---:|---:|---:|
|Original Node cases including one optional Redis case|772|772|0|
|New Node cases including 46 UI checks|1009|1009|0|
|Original independent audit plus three 414 px cases|663|662|1|
|Total|2444|2443|1|

99.96% of executed tests passed. Seven additional blocked checks cover Atlas, public WSS, physical microphone and push, Groq, OpenRouter and real email. Two skipped checks cover the private editor GUI and an extended slow-reader soak. Docker was unavailable. These are scenario counts including parameterized inputs. The first V1 audit ran 771 original cases without Redis. The optional Redis case is counted among originals once. Provider probes, the extra scripted Chromium journey, Windows launcher, CPU control and ramp observations are outside the total.

## Reproduce

Run from the directory containing package.json. Requires loopback and a writable temp directory. Test.cmd performs install checks, build, Chromium setup and tests. The optional real Redis checks require a dedicated local server without production traffic. Start just Redis with docker compose up -d redis if available and a private .env is present. The measured Redis run used WSL instead of Compose. Set TEST_REDIS_URL only for an isolated server. The interruption test proxies the local connection. Real AI is used only by the separate check:ai command.

~~~powershell
npm ci
npx playwright install chromium
npm run build
$env:TEST_REDIS_URL='redis://127.0.0.1:16439'
node --test --test-concurrency=1 tests/*.test.js >audit/release.log
node scripts/browser.js
node --expose-gc audit/run.mjs
node --expose-gc audit/ramp.mjs
node audit/split.mjs
node audit/collect.mjs
node audit/boot.mjs
npm audit
npm run check:ai
~~~

Without Redis omit the environment setting. For a new run collect.mjs combines TAP with the independent CSV into audit/results/ALL_RESULTS.csv, including IDs, inferred area tags, test name, expected, actual, status and ms. Generated logs and results are ignored. Node assertions use TAP ok and the test name, with full assertion details in release.log. Run IDs change with optional cases. See REQUIREMENTS_TRACEABILITY.md for stable mappings. The audit harness keeps its 2.5 s baseline explicitly, tests the revised 503 cooldown, and adds 414 px. The standalone Windows smoke uses the 4.5 s default value. No release tests were weakened to hide the remaining failure.

## Local real-time measurements

Latency in milliseconds from event timestamp to receive. Ten ticks per client. The first eight runs share client and server in one process. CPU is user and system time as a percentage of one core. RSS is a point sample in MiB. The separate run uses the automatic 2.5 s schedule, measuring only the server process for resource usage. Burst and ramp drivers issue manual ticks with 150 ms pauses. Different workloads make direct capacity extrapolation unsafe.

|Mode|Ready|Received / expected|min|mean|median|p95|p99|max|CPU %|RSS|
|---|---|---|---:|---:|---:|---:|---:|---:|---:|---:|
|Burst 50|50|500/500|13|17.39|16|23|24|24|8.96|143.56|
|Burst 100|100|1000/1000|13|21.74|21|30|31|32|17.46|144.09|
|Burst 200|200|2000/2000|21|27.31|27|34|36|37|24.41|145.93|
|Burst 500|232|2320/5000|15|41.53|28|137|142|143|9.81|146.93|
|Ramp 50|50|500/500|14|21.40|20|35|39|40|19.02|103.32|
|Ramp 100|100|1000/1000|16|23.76|22|34|36|36|16.18|104.07|
|Ramp 200|200|2000/2000|18|31.13|24|93|98|100|18.44|106.12|
|Ramp 500|500|5000/5000|31|44.95|45|60|71|73|29.12|111.59|
|Separate server 500|500|5000/5000|10|32.10|29|70|126|151|4.37|79.91|

A635 remains failed. 268 of 500 simultaneous connection attempts returned ECONNREFUSED (53.6%), leaving 2,680 planned events missing. Latencies in that row cover only connected clients. A bare ws control reproduced the exact refusal count. Two independent runs using a separate server process delivered all events, maximum 59 and 151 ms. This supports driver scheduling or local accept pressure as a factor but does not isolate an OS cause. No missing events in other groups, no observed duplicates or inversions. The 50-client baseline passed on loopback. No public performance claim.

## Evidence boundaries

- Two full accelerated 240-delivery games persisted. Independent property checks used seeds 1–180. Cadence samples at configured 2,500 ms were 2,528 and 2,533 ms. Wire replay, disconnect recovery and terminal settlement passed.
- Real Redis ran two app instances in one Node process sharing MongoDB. A temporary TCP relay interrupted one connection path. An early harness bug routed the relay to itself, causing local port exhaustion. Stopped the test and separated upstream and listener addresses. Final checks passed for recovery, chat after reconnection, distributed throttling, shared picks, ordered events and leader shutdown. A separate test invalidated the lease without handing it off.
- Chromium covered 320, 375, 390, 414, 768, 1024, 1440 and 1920 px. Registration, profile, keyboard dismissal, chat, prediction, voice preview via mock, offline reload and live catch-up passed. No measured page exceptions. No exhaustive contrast, screen reader or layout-shift audit.
- npm audit returned zero advisories. Windows clean install, missing production configuration, same-address conflict, automatic replica check, source overlay and process restart passed. The shutdown probe injects a Node signal handler event. Docker and real Atlas were not exercised.
- Live Gemini evidence is recorded in AI_USAGE_LOG.md. Provider outage, budget, token expiry and email verification used controlled fixtures. Push lifecycle used real storage and a mock sender.
