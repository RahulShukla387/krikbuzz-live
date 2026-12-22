# Krikbuzz Live V1 engineering audit

**NOT READY for public evaluation. Estimated mandatory score 79/100.** The core local demonstration works. Priority blockers are incorrect previous-innings answers, unclosed prediction windows after an early end, unreliable hosted routing, operational readiness and missing public evidence. No original competition brief was found. See [compliance](AI_OPEN_COMPLIANCE.md) for assumptions and [defects](BUG_REPORT.md) for severity, line references, reproduction and fixes.

## Evidence ledger

|Group|Executed|Passed|Failed|
|---|---:|---:|---:|
|Repository Node suite, unrestricted loopback retry|771|771|0|
|Independent audit|660|595|65|
|Unique executed cases|1431|1366|65|

[CSV](TEST_RESULTS.csv) also lists seven blocked and two skipped coverage checks with blank durations, outside executed totals. Existing optional Redis test was never registered. Repository Chromium journey passed separately. Boot, npm advisory lookup, live provider probes and ramp control are additional observations outside the counted suite. First Test.cmd reported 734 passes and 37 setup failures. Browser and independent sandbox runs encountered loopback EACCES. Counts use completed reruns, with no double counting. The earlier docs/test-cases.csv is historical Linux evidence only.

New tests combine 117 state transitions, 180 repeatable LCG match simulations, scoring and provider boundaries, API and transaction checks, WebSockets, browser and load. Failures group into 49 decimal half-up discrepancies verified by seed replay, ten dotted insults, three Q&A gaps, one orphan pick and two stretch load thresholds. Half-up is an audit convention. Failures are not 65 different defects. A records show harness wall time for each check, sometimes excluding fixture preparation. E records use TAP duration and assertion outcome. The full browser journey and live diagnostics are described here rather than counted as independent cases.

## Findings by subsystem

- **Design.** Appropriate modular monolith for a small team and 50-client demo. React 19 and Vite 7 same-origin assets, Express 5, ws, native Mongo driver 7, Redis 5 client, JWT, bcryptjs, Zod and web-push. HTTP auth and prediction writes stay server-side. AI is asynchronous for commentary. A process-local tick queue plus a snapshot transaction and majority commit protect state before fanout.
- **Storage.** matches holds one current demo document. balls unique by matchId/seq, users by email, predictions by match/cycle/innings/over/user, highlights by cycle/innings, subscriptions by endpoint. Chat indexed by match/time, limits by TTL. No schema validator observed on collection creation. No mutable points counter. A prediction increments the match revision, serializing with deliveries. Conditional updates assign absolute points. Standings aggregate up to 100. Snapshot and personal picks can scan unrelated rows because cycle or user/sort coverage is incomplete. Verify explain plans before adding indexes. Mongo reconnect after outage, transaction failover and archive restore remain untested.
- **Simulation.** Auto intervals near 2.5 seconds. Two deterministic full 240-ball games committed and read back in cycles 3 and 4, tie and defended total. Earlier accelerated cycles exercised wickets, wides and a chase. Full-cycle checks compare every stored sequence, innings and running total. Pure transitions cover free hits, boundaries, rotation, extras and terminal deliveries. Browser numerical parity on every tick was not independently proved. No live sports feed implied.
- **AI.** Actual configured Gemini default gemini-3.1-flash-lite generated factual four-run commentary. Overall check exited 1. Separate hosted routing attempt returned scorecard fallback, friendly moderation approved. No genuine abusive sample, hosted summary or cost benchmark. Groq and OpenRouter default openai/gpt-oss-20b, three adapters and custom models exercised with fake transports. 401/403/429 start 30 s cooldown. No immediate retries. Signal timeout 8.5 s, maximum 12 active per process, output budget 750 tokens. Actual timeout duration unmeasured. Commentary vocabulary constrains output. Existing delayed mock test passed. Ask uses verified facts, but wrong scope can still mislead. 34,560 potential commentary calls/day before questions and chat. Set external caps.
- **Browser.** Headless Chromium checked document overflow on Live match, Scorecard and Leaderboard at 320, 375, 390, 768, 1024, 1440 and 1920 CSS px, refresh login, first Tab focus and page exceptions. Existing workflow exercised demo sign-in, prediction, live leaderboard, chat rejection, Q&A, offline reload and return. No overflow or uncaught page errors in measured checks. Registration through API. No full registration UI, contrast, screen reader, all keyboard paths, overlap, CLS, full console log, render profiler, slow loading or exhaustive error-state certification.
- **Limits.** [Performance](PERFORMANCE_REPORT.md), [security](SECURITY_REPORT.md), [deployment](DEPLOYMENT_READINESS.md) and [V2](V2_RECOMMENDATIONS.md) detail remaining work. Static review is explicitly separate from observed results. No application source edits, live data writes, history changes, push or deployment requested by the harness.

## Reproduction

Run in Windows PowerShell from the directory containing krikbuzz-live. Use an isolated machine with Node >=22.13, installed project dependencies and Playwright Chromium, cached MongoDB or download access, and loopback permission. No TEST_REDIS_URL for the recorded baseline. A fresh checkout requires npm.cmd ci and npx.cmd playwright install chromium inside the application directory. Save current audit results before rerunning because generated evidence is overwritten.

~~~powershell
Set-Location krikbuzz-live
node -v
npm.cmd -v
npm.cmd ls --depth=0
npm.cmd audit --json --fetch-retries=0 | Set-Content audit/deps.json -Encoding UTF8
cmd.exe /c "Test.cmd <nul >audit\existing.log 2>&1"
node --test tests/*.test.js >audit/retry.log
node scripts/browser.js
node --expose-gc audit/run.mjs >audit/run.log
node audit/collect.mjs
node --expose-gc audit/ramp.mjs
node audit/boot.mjs
Import-Csv audit/TEST_RESULTS.csv | Group-Object status
~~~

collect.mjs expects 771 existing and 660 new rows. It replays rate differences and adds the fixed coverage register. Check the register when changing environments. boot.mjs uses a new temporary install and brief production wildcard binding, so run on a trusted isolated host. Browser and integration tests call localMongo(true). Fresh runs have random ports, UUIDs and auto outcomes. Load timings vary. Keep provider probes separate and cost-aware. Only run the following with an authorized local provider configuration.

~~~powershell
node scripts/check-ai.js
node audit/live.mjs
~~~
