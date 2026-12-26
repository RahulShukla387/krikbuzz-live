# Krikbuzz Live 2.1

An always-running simulated India–Australia T20 match centre built for the **India AI Open** full-stack build. React, Vite, Express, Node, native WebSockets, the MongoDB native driver, and optional Redis serve a live scoreboard, over predictions, moderated fan chat, and grounded AI features.

**Live deployment:** [krikbuzz.helpothers.space](https://krikbuzz.helpothers.space)  
**Core design decision:** Deterministic cricket rules and transactional MongoDB state own the truth. AI communicates that truth (commentary, Q&A, moderation, and innings highlights) asynchronously without ever blocking the live score, assigning points, or granting access.

All players and match events are fictional. Review the [design](ARCHITECTURE.md), [updates](UPDATING.md), [V2 test results](docs/TEST_REPORT.md), [traceability](docs/REQUIREMENTS_TRACEABILITY.md), [deployment](docs/DEPLOYMENT.md), and [walkthrough](docs/WALKTHROUGH.md).

## What's new in V2.1

- **Fan engagement & celebrations:** Real-time detection of server-settled prediction transitions (`10` pts confetti celebration, `3` pts encouragement, `0` pts actual-runs feedback), a session notification centre (up to 30 entries), fan performance stats (points, exact accuracy, consecutive exact streak), and a top-3 leaderboard podium with personal rank.
- **Analytics & squads:** Deterministic innings comparison, completed-over run charts (common scale, excluding partial overs), interactive squad lists with simulated-match player profile modals, and a light/dark theme toggle.
- **OpenAI provider support:** Added `openai` (`gpt-4o-mini`) to the backend provider allowlist using native Node `fetch` (30 s timeout, no Python SDK required).
- **Production deployment:** Hosted on Oracle Cloud Infrastructure (OCI) with MongoDB Atlas and Let's Encrypt HTTPS/WSS.

## Start on Windows

1. Install [Node.js 24 LTS](https://nodejs.org/) (Node 22.13+ required) with npm. Extract the entire ZIP to a writable folder such as `Documents\krikbuzz-live`. Do not run files inside the ZIP.
2. Double-click `Configure-AI.cmd`. In the private `.env` file, fill in `AI_PROVIDER` and `AI_API_KEY`, save, and close. For a local tour without a key, leave both blank.
3. Double-click `Start.cmd`. It checks the lockfile, installs packages if needed, builds React, and starts Express. Allow time and internet access for the first MongoDB binary download. Open [the local match](http://127.0.0.1:3000) once the console says Krikbuzz Live. Leave that window open. Stop with `Ctrl+C`.
4. Select **Sign in** and create a fresh fan account for independent picks. Try the shared demo fan locally if you only want a quick look. Double-click `Test.cmd` to run a build and the tests.

The first run creates `.local/` for embedded single-node replica-set MongoDB data, cached binaries, a local JWT secret, local admin credentials, and push keys. Preserve it across updates. The test suite uses its own temporary database. Neither the Windows launcher nor the tests require an Atlas account. The local database listens on loopback without authentication—use it only on a trusted development machine.

## Start from a terminal

Run these commands from the directory containing `package.json` (in this repository, the app lives inside the nested `krikbuzz-live/` folder). The project uses one npm lockfile for both client and server. Node `22.13` or later is required (Node 24 used in verification).

```sh
cd krikbuzz-live
npm ci
npm run build
npm start
```

For model access, copy `.env.example` to `.env` first. Without that file, the app starts in local mode. After changing React code, run `npm run dev` to rebuild and start. Always restart the process after editing environment variables.

## Connect an AI provider

Use your own server-side key for one allowlisted provider. Never expose API keys to React, Git, or logs.

```dotenv
AI_PROVIDER=openai
AI_MODEL=gpt-4o-mini
AI_API_KEY=replace_with_your_own_key
```

| Value | Default model | Key and documentation |
| --- | --- | --- |
| `openai` | `gpt-4o-mini` | [OpenAI API keys](https://platform.openai.com/api-keys) · [API](https://platform.openai.com/docs/api-reference/chat) |
| `gemini` | `gemini-3.1-flash-lite` | [Google AI Studio](https://aistudio.google.com/apikey) · [API](https://ai.google.dev/gemini-api/docs/openai) |
| `groq` | `openai/gpt-oss-20b` | [Groq Console](https://console.groq.com/keys) · [Models](https://console.groq.com/docs/models) |
| `openrouter` | `openai/gpt-oss-20b` | [OpenRouter keys](https://openrouter.ai/keys) · [Model](https://openrouter.ai/openai/gpt-oss-20b) |

An optional `AI_MODEL` overrides the default for a compatible model. Remove an override before switching providers. Use `npm run check:ai` to run live smoke checks for commentary, Q&A, and moderation outside application budgets.

**Cadence & budget controls.** Set `SIM_INTERVAL_MS=2500` to meet the ≤3 s delivery target (24 balls/minute, **34,560 balls/day**). Automatic balls continue even with zero viewers; the server stores an immediate factual `scorecard` line and enqueues a durable background `aiJobs` entry (max 4 workers per process, 128-job cap, 3 retries, 120 s TTL) that patches the ball to `source: "ai"` after validation.

Shared MongoDB rate windows (`limits` collection) default to `AI_RPM=15` and `AI_RPD=500` across instances sharing a database (production can be tuned, e.g., `AI_RPM=60` and `AI_RPD=5000`, based on your plan). At 34,560 balls/day, `500 RPD` covers ~1.45% and `5,000 RPD` covers ~14.47% of all-day balls before Q&A, moderation, and summaries. Optional `AI_DAILY_CENTS` and `AI_MAX_CALL_CENTS` (must both be set) cap attempts using a conservative per-call estimate; always configure provider-side billing limits separately. Optional `AI_BACKUP_PROVIDER`, `AI_BACKUP_MODEL`, and `AI_BACKUP_KEY` enable failover using the same shared quota. Active provider requests are capped (12 concurrent) with automatic cooldown on HTTP `401`/`403`/`429`/`503`. When capacity is exhausted, commentary and Q&A keep verified factual fallbacks while configured chat moderation fails closed with HTTP `503`.

## Database and accounts

Use `Configure-Database.cmd` after `npm ci`, or set `MONGODB_URI` in `.env` to a replica-set URI (MongoDB Atlas or local replica set) including the database name. Multi-document ACID transactions require a replica set; standalone `mongod` is not supported. Run `npm run check:db` to verify connectivity.

- **Passwords & sessions:** `PASSWORD_MIN` defaults to **15 characters** in production (with common-password checks and a 72-byte bcrypt ceiling). Passwords are stored as salted `bcryptjs` hashes. Logout increments `user.version` in MongoDB to immediately revoke prior JWTs.
- **Optional email verification:** Setting both `RESEND_API_KEY` and `EMAIL_FROM` enables 6-digit OTP verification via Resend (stored as an HMAC digest with a 10-minute expiry and strict IP/user rate limits). Leaving both unset disables email verification cleanly.

## Test logins and access

| Role | Email | Password |
| --- | --- | --- |
| Shared demo fan (local) | `fan@example.com` | `DemoFan!2026` |
| Independent fan | Sign up in the app | **15+ characters** in production (within 72 UTF-8 bytes) |
| Development admin | `admin@example.com` | Locally generated under `admin.password` in `.local/keys.json` |

The shared demo fan is a local test fixture (`DEMO_FAN=false` by default in production); prefer distinct signups for testing. Production never creates a default administrator—set both `ADMIN_EMAIL` and `ADMIN_PASSWORD` (15+ chars) in server secrets before first boot if needed. Never publish admin credentials. Signup strictly assigns the `fan` role server-side and ignores client role claims. Only admins can invoke `POST /api/matches/demo/simulate`.

## Feature status

| Area | V2.1 behaviour |
| --- | --- |
| M1 Auth & roles | Signup/login, `bcryptjs` (15+ char prod default), bearer JWTs with version-based logout revocation, server-enforced `fan`/`admin` roles, and optional HMAC email OTP. |
| M2 Live feed | Always-live `demo` match (`SIM_INTERVAL_MS=2500` for ≤3 s target). Pure deterministic `engine.js` transitions committed atomically in MongoDB with server-clock (`$$NOW`) lease and monotonic fencing token. |
| M3 Realtime | Native WebSockets (`/ws` / `wss://`), REST snapshot + `/balls?since=N` recovery, ordered replay, duplicate suppression, jittered exponential reconnect backoff, and `1008` cursor reset. |
| M4 Predictions | One prediction (`0-5`, `6-10`, `11+`) per fan per over, locked on first delivery (including wides/no-balls) via transactional `matches.revision` contention. Absolute settlement (`10`/`3`/`0`), live top-100 leaderboard, V2.1 podium, and celebration banners. |
| M5 Fan chat | Shared MongoDB sliding-window rate limit (`429`), local obfuscation filter, and AI moderation (`422` on abuse). Fails closed (`503`) if configured AI moderation is unavailable. |
| M6 AI | Immediate factual `scorecard` fallback + durable `aiJobs` queue for per-ball commentary. Context-grounded "Ask the match" with temporal/innings scoping and unsupported-question refusal. OpenAI (`gpt-4o-mini`) local checks passed for commentary, Q&A, and moderation. |
| M7 UX & quality | Responsive mobile/desktop UI, light/dark themes, deterministic analytics, squad player modals, session notification centre, keyboard dialog support, loading/offline states, and automated test suites. |
| G1 Scale-out | Redis Pub/Sub cross-hub fanout tested locally; multi-instance coordination via MongoDB leases (`SIMULATOR=false` requires `REDIS_URL`). |
| G2 Highlights | Three unique factual highlights persisted per `cycleId + innings` at innings boundaries, with deterministic scorecard fallback. |
| Bonuses | Offline PWA (`/sw.js` + sanitized `localStorage` snapshot), Web Push wicket alerts (requires HTTPS + paired VAPID keys), and Voice Q&A via browser `SpeechRecognition`. |

With both AI settings empty, the UI shows **Local rules · AI off**. When configured, a sparkle icon beside a delivery indicates validated AI commentary.

## Contract

Public read APIs accept no token. Send `Authorization: Bearer <token>` on protected requests with JSON bodies. Common status codes: `400` invalid input, `401` unauthenticated, `403` forbidden, `409` conflict/late/duplicate, `422` moderation abuse, `429` rate limit, `503` service/moderation unavailable.

| Method and route | Body or result |
| --- | --- |
| `GET /api/health` | `{"status":"ok"}` liveness check |
| `GET /api/ready` | Readiness and live-feed freshness check |
| `POST /api/auth/signup` | `{email,password,name}` → `{token,user}` |
| `POST /api/auth/login` | `{email,password}` → `{token,user}` |
| `GET /api/auth/profile` | Current authenticated user profile and verification state |
| `POST /api/auth/resend`, `/verify`, `/logout` | Optional OTP delivery/verification; session token revocation |
| `GET /api/matches` | `{matches}` including `id: "demo"` and open prediction window |
| `GET /api/matches/demo/snapshot` | Initial state, recent balls, window, provider status, leaderboard, highlights, and public `pushKey` |
| `GET /api/matches/:id/balls?since=123` | `{balls}` in ascending order, strictly after `seq` 123 |
| `WS /ws?matchId=demo&since=123` | `type: "ball"` with monotonic `seq`, plus `state`, `commentary`, `highlights`, `leaderboard`, and `chat` packets |
| `GET / POST /api/matches/:id/predictions` | Own pick history / submit `{"innings":1,"over":2,"bucket":"6-10"}` (`0-5`, `6-10`, `11+`; optional `cycleId`) |
| `GET /api/matches/:id/leaderboard` | `{cycleId,leaderboard}` (top 100 settled non-void picks) |
| `POST /api/matches/:id/chat` | `{text}` (protected, rate-limited, moderated) |
| `POST /api/matches/:id/ask` | `{question}` → `{answer,seq,source}` |
| `POST /api/matches/:id/simulate` | Admin only. `{}` draws a random delivery; optional `outcome` (`0`, `1`, `2`, `3`, `4`, `6`, `W`, `Wd`, `Nb`) |
| `POST / DELETE /api/matches/demo/notifications` | Web Push subscription management |

Over and innings numbers are one-based in the API; the UI displays conventional cricket notation (e.g., first delivery of over 3 appears as `2.1`).

## Verification & load evidence

Run from `krikbuzz-live/` (Node `22.13+`; Chromium required for browser tests):

```sh
npm ci
npx playwright install chromium
npm run build
npm test
npm run test:unit
npm run test:integration
npm run test:browser
npm run test:audit
npm run check:db
npm run check:ai
```

**Recorded local baseline (V2):**
- Automated test suite: `1,779/1,779` passed locally (~39.26 s).
- Local WebSocket load tests:
  - 50 clients: `500/500` events delivered — avg `17 ms`, p95 `23 ms`, max `24 ms` (<1 s target).
  - 100 clients: `1,000/1,000` — max `32 ms`; 200 clients: `2,000/2,000` — max `37 ms`.
  - Known limitation: 500 simultaneous connection bursts had unready/refused sockets, while gradual/separate-server 500-client runs passed.

**Public acceptance commands (run against your live domain):**

```sh
curl -fsS [https://krikbuzz.helpothers.space/api/health](https://krikbuzz.helpothers.space/api/health)
curl -fsS [https://krikbuzz.helpothers.space/api/ready](https://krikbuzz.helpothers.space/api/ready)
curl -fsS [https://krikbuzz.helpothers.space/api/matches/demo/snapshot](https://krikbuzz.helpothers.space/api/matches/demo/snapshot)
npm run load -- [https://krikbuzz.helpothers.space](https://krikbuzz.helpothers.space) 50 10
```

## Production deployment (Oracle Cloud + Atlas + Let's Encrypt)

The production architecture runs as a single origin behind a TLS reverse proxy:

```text
Browser → DNS → OCI Public TLS Edge (:443, Nginx + Let's Encrypt)
              → Supervised Node App (:3000, PM2/systemd)
              → MongoDB Atlas (TLS) | OpenAI (HTTPS) | optional Redis / Resend / Web Push
```

1. **Network & TLS:** Expose only `443` (HTTPS/WSS) and `80` (HTTP redirect / ACME challenge) publicly, restrict SSH `22`, and keep app port `3000` and Redis `6379` private. Configure Nginx with `proxy_http_version 1.1` and `Upgrade`/`Connection` headers for `wss://`. Verify Let's Encrypt auto-renewal (`sudo certbot renew --dry-run`).
2. **Environment variables (`.env`, chmod `600`, never committed):**

```dotenv
NODE_ENV=production
PORT=3000
MONGODB_URI=mongodb+srv://<DB_USER>:<URL_ENCODED_PASSWORD>@<CLUSTER>/krikbuzz
JWT_SECRET=<32-byte-random-secret>
ADMIN_EMAIL=<private-admin-email>
ADMIN_PASSWORD=<15+-char-strong-password>
AI_PROVIDER=openai
AI_MODEL=gpt-4o-mini
AI_API_KEY=<server-side-key>
SIM_INTERVAL_MS=2500
AI_RPM=60
AI_RPD=5000
TRUST_PROXY_HOPS=1
# Optional Web Push (generate via: npx web-push generate-vapid-keys)
# VAPID_PUBLIC_KEY=<public-key>
# VAPID_PRIVATE_KEY=<private-key>
```

3. **Atlas capacity planning:** At 2.5 s per delivery (~34,560 events/day), running continuously for 36 days generates ~1.24 million ball documents (~622 MB to ~1.24 GB before indexes). Monitor Atlas storage daily—especially on a 512 MB free tier—and plan an upgrade or compliant retention policy before hitting write limits.

## Troubleshooting

- **`ENOENT` / `package.json` not found:** Ensure your terminal is inside the nested `krikbuzz-live/` app directory before running `npm` commands.
- **`DBPathInUse` / `ECONNREFUSED`:** Stop any previous local Krikbuzz/MongoDB process holding the `.local/` lock before restarting; do not delete lock files blindly.
- **OpenAI startup error:** Confirm `AI_PROVIDER=openai` and `AI_MODEL=gpt-4o-mini` are set in `.env` and restart the server. No Python `openai` package is required.
- **Chat returns `503`:** Configured AI moderation fails closed when the provider is unreachable, rate-limited, or out of budget. Check `AI_RPM`/`AI_RPD`, API credits, and provider status.
- **Wicket push notifications not firing:** Confirm `pushKey` is non-empty in `/api/matches/demo/snapshot` (requires paired `VAPID_PUBLIC_KEY` and `VAPID_PRIVATE_KEY` in `.env`), HTTPS is active, and browser notifications are allowed.
- **Stale UI after update:** Hard-refresh, close old tabs, or clear site data for the origin to update the service worker.

## AI usage log

ChatGPT/Codex assisted with interpreting the brief, scaffolding V1, hardening V2 (auth, leases, replay, tests), and iterating on V2.1 UI and documentation. The developer (Rahul Shukla) directed architecture choices, reviewed diffs, ran manual and automated verification, debugged provider/MongoDB startup issues, managed Git releases, and deployed the production stack on Oracle Cloud, MongoDB Atlas, and Let's Encrypt. Automated tests use mock transports; live model verification is performed separately via `npm run check:ai`. See [docs/AI_USAGE_LOG.md](docs/AI_USAGE_LOG.md) for the full record.
