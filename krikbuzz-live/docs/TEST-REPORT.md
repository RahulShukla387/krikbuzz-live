# Verification record for Krikbuzz Live 1.0.0

Local checks on 21 December 2026 used Linux, Node 24.24.0, MongoDB 7.0.50 in a real single-member replica set, Redis 7.2.12 and headless Chromium. See [all 772 test names, results and timings](test-cases.csv). Durations are observations from one run and can vary by machine.

## Automated cases

| Test module | Passed | Scope |
| --- | ---: | --- |
| `engine.test.js` | 648 | Legal-ball positions 1–120, all prediction buckets across 0–40 runs, ordered pairs of nine outcomes at three positions, over locking, 40 seeded T20 cycles, invalid inputs and ties |
| `ai.test.js` | 81 | Provider request format, refusal and grounded answers, unsupported fields, moderation, commentary, highlights, push endpoint validation |
| `api.test.js` | 38 | Real HTTP, JWT roles, MongoDB transactions, concurrent picks, chat limits, missed balls, restart, 50-client delivery and two WebSocket hubs using Redis |
| `client.test.js` | 5 | Delayed commentary, old-cycle rankings, deduplication and bounded feed state |
| **Total** | **772** | **0 failed, 0 cancelled, 0 skipped** |

The count includes parameterized cases with distinct inputs and expected results. This is not a count of 772 separate browser journeys. The standard run without `TEST_REDIS_URL` registers 771 tests. The Redis case is added only when a dedicated test instance is configured. The full set ran in 4.85 seconds with cached binaries. Initial downloads may take much longer.

## Independent checks

| Check | Observed result |
| --- | --- |
| Clean ZIP install | `npm ci`, production Vite build and all 771 default tests passed. |
| Browser workflow | Layout checked at 1280, 945, 780, 600, 390, 360 and 320 CSS pixels. At 390 px, signed in, locked a prediction, sent chat, rejected an insult, queried the top scorer, checked the scorecard and live standings, reloaded offline and restored connectivity. No page exceptions. |
| Real-time, first local run | 60 clients × 10 automated deliveries. 600 received, 0 failed clients, 16 ms p95, 20 ms maximum. |
| Real-time, clean extraction | 60 clients × 10 automated deliveries. 600 received, 0 failed clients, 32 ms p95, 34 ms maximum and 5 ms maximum spread across fans for one delivery. |
| Recovery | A socket resumed from sequence 4. Database replay paused during two additional deliveries. The receiver saw 5 through 11 once each in order. |
| Persistence | A stopped Node process and local Mongo restarted at sequence 188. Clean extraction was stopped, overlaid with the same release and restarted at sequence 10 with its generated keys intact. |
| Update safety | Simulated file merge retained `.git` metadata, `.env`, `.local` and an unrelated notes file. Both sensitive paths were ignored by Git. |
| Dependency check | `npm audit` reported 0 known vulnerabilities after upgrading the driver and MongoDB helper. This is a dependency scan only. |

The load script compares each delivery's server timestamp at scoring time with the client's receipt timestamp. Both ends shared one machine in these runs. There was no public internet hop, no TLS termination, and no paid language model traffic. A remote run requires synchronized clocks. Maximum spread compares the first and last client arrivals for a single ball.

## Reproduce

1. Install and build from the project root with `npm ci` and `npm run build`.
2. Run `npm test`. To include Redis, first start a dedicated local Redis service and set `TEST_REDIS_URL` to its connection URI in the terminal environment. On PowerShell, `$env:TEST_REDIS_URL = "redis://127.0.0.1:6379"`.
3. Run `npx playwright install chromium` once and `npm run test:browser`. A local Chromium binary can be selected via `CHROME_PATH`.
4. Start the application with `npm start`. In another terminal, run `npm run load -- http://127.0.0.1:3000 60 10`.
5. Before submission, repeat against your own deployed HTTPS URL using at least 50 clients. Record the observed maximum, missed deliveries and reconnect behaviour. Confirm actual AI output with `npm run check:ai` and in the hosted app.

## Limits of this evidence

The three hosted provider adapters were tested with simulated responses. No provider key or account quota was available. Device push delivery, real speech recognition, Windows shell execution, the Docker build, hosted uptime, production MongoDB Atlas, public-link performance and organizer tests were not verified. A Redis test used two HTTP/WebSocket servers in one Node test process connected to a separate Redis daemon. No 100,000-fan capacity claim is made.

