# Krikbuzz Live 2.0.0

An always-running simulated India–Australia T20 match centre. React, Vite, Express, Node, native WebSockets, the MongoDB driver and optional Redis serve a live scoreboard, over predictions, moderated chat and grounded AI questions.

**Release candidate.** See [V2 results](docs/TEST_REPORT.md), [traceability](docs/REQUIREMENTS_TRACEABILITY.md) and [deployment](docs/DEPLOYMENT.md). The original dashboard images are absent from this checkout. The supplied requirements disagree on cadence. U04 defaults to 4,500 ms. Set SIM_INTERVAL_MS=2500 to aim for the stricter three-second target.

All players and match events are fictional. Review the [design](ARCHITECTURE.md), [updates](UPDATING.md) and [walkthrough](docs/WALKTHROUGH.md).

## Start on Windows

1. Install [Node.js 24 LTS](https://nodejs.org/) with npm. Extract the entire ZIP to a writable folder such as `Documents\krikbuzz-live`. Do not run files inside the ZIP.
2. Double-click `Configure-AI.cmd`. In the private `.env` file, fill in `AI_PROVIDER` and `AI_API_KEY`, save and close. For a local tour without a key, leave both blank.
3. Double-click `Start.cmd`. It checks the lockfile, installs packages if needed, builds React and starts Express. Allow time and internet access for the first MongoDB binary download. Open [the local match](http://127.0.0.1:3000) once the console says Krikbuzz Live. Leave that window open. Stop with Ctrl+C.
4. Select **Sign in** and create a fresh fan account for independent picks. Try the shared demo fan if you only want a quick look. Double-click `Test.cmd` to run a build and the tests.

The first run creates `.local/` for MongoDB data, cached binaries, a local JWT secret, local admin credentials and push keys. Preserve it across updates. The test suite uses its own temporary database. Neither the Windows launcher nor the tests require an Atlas account. The local database listens on loopback without authentication. Use it only on a trusted development machine.

## Start from a terminal

Run these commands from the folder containing `package.json`. The project uses one npm lockfile for both client and server. Node 22.13 or later is required. Version 24 was used in verification.

```sh
npm ci
npm run build
npm start
```

For model access, copy `.env.example` to `.env` first. Without that file the app starts in local mode. After changing React code, run `npm run dev` to rebuild and start. Restart the process after editing environment variables.

## Connect an AI provider

Use your own key for one provider. These are the only two settings needed to turn on hosted AI locally.

```dotenv
AI_PROVIDER=gemini
AI_API_KEY=replace_with_your_own_key
```

| Value | Default model | Key and documentation |
| --- | --- | --- |
| `gemini` | `gemini-3.1-flash-lite` | [Google AI Studio](https://aistudio.google.com/apikey) · [API](https://ai.google.dev/gemini-api/docs/openai) |
| `groq` | `openai/gpt-oss-20b` | [Groq Console](https://console.groq.com/keys) · [Models](https://console.groq.com/docs/models) |
| `openrouter` | `openai/gpt-oss-20b` | [OpenRouter keys](https://openrouter.ai/keys) · [Model](https://openrouter.ai/openai/gpt-oss-20b) |

An optional `AI_MODEL` overrides the default for a compatible account model. For example, Groq also lists `openai/gpt-oss-120b`. Remove an override before switching providers. Account availability, quotas and prices vary.

**Budget controls.** Leave AI_PROVIDER and AI_API_KEY blank for local mode. AI_MODEL can select gemini-3.5-flash-lite on Gemini. Use npm run check:ai for three real calls outside application budgets. The test suite uses fake transports. Run it against no live accounts. Production secrets belong in the hosting secret manager.

Automatic balls continue even with zero viewers. The server stores factual templates and local highlights when idle. Live commentary at 4,500 ms averages 13.33 calls/minute, up to 14 in a rolling minute, before chat and Q&A. At 500 requests, constant viewing can exhaust a daily allowance in about 37.5 minutes. Configure AI_RPM and AI_RPD for your actual plan. Defaults are 15 and 500 across servers sharing a database. AI_DAILY_CENTS and AI_MAX_CALL_CENTS together cap attempts by a conservative per-call estimate. Set provider billing limits separately. Optional AI_BACKUP_PROVIDER, AI_BACKUP_KEY and AI_BACKUP_MODEL enable failover. If capacity runs out, commentary and Q&A keep verified text and configured moderation defers with HTTP 503.

## Database and accounts

Use Configure-Database.cmd after npm ci, or set MONGODB_URI in .env to a local replica-set URI or Atlas URI including a database name. Remove it to use automatic MongoDB. Run npm run check:db. Configure-AI.cmd opens the private settings file. Never commit it. PASSWORD_MIN defaults to 15 with a 72-byte bcrypt ceiling. Optional RESEND_API_KEY and EMAIL_FROM enable supplementary ownership checks in Profile. Registration returns a token immediately.

## Test logins and access

| Role | Email | Password |
| --- | --- | --- |
| Shared demo fan | `fan@example.com` | `DemoFan!2026` |
| Independent fan | Sign up in the app | Choose 8 or more characters within 72 UTF-8 bytes |
| Development admin | `admin@example.com` | Locally generated under `admin.password` in `.local/keys.json` |

The shared fan is a public test fixture. All people using it share the same pending picks, chat limits and ranking. Prefer distinct signups for testing. Production does not create a default administrator. Set both `ADMIN_EMAIL` and `ADMIN_PASSWORD` in hosting secrets before first boot if you need an admin. Reserve that email before opening registration. Never publish the admin login. Signup ignores client role claims. Admins have an additional simulate button.

The public demo credentials apply locally. Production defaults to DEMO_FAN=false. Prefer independent signups. Only the configured administrator retains privileges. Keep admin settings consistent across workers.

## Feature status

| Area | V1 behaviour |
| --- | --- |
| M1 | Signup and sign-in, bcrypt, 12-hour bearer JWTs, server-loaded roles and fan/admin checks. |
| M2 | `demo` generates a ball every 4.5 s under normal operation. MongoDB persists scores and a globally increasing delivery sequence across loops. |
| M3 | Native WebSocket delivery, REST recovery and ordered reconnect. A separate state packet follows a live ball or a completed replay. |
| M4 | One prediction per fan and target over. First delivery locks it, including a wide. Settlement awards 10, 3 or 0. Live top 100 per match cycle. |
| M5 | Server-controlled rolling limit of five submissions in ten seconds, rule filter and model moderation. Abusive text returns 422. Rate limit returns 429. An unavailable configured moderator returns 503. |
| M6 | Immediate factual fallback for every ball. Background model composes one line from controlled phrases. Q&A routes to stored facts and refuses unsupported questions. Gemini smoke checks passed locally. |
| M7 | Mobile and desktop layouts, keyboard access, form labels, loading and offline states, automated tests. |
| G1 | Redis Pub/Sub between two hubs tested locally. Eligible workers coordinate using a MongoDB lease. |
| G2 | Three highlights per completed innings. The model selects and orders verified statements. Without AI the scorecard supplies three highlights. |
| Bonuses | Offline scorecard reload verified in Chromium. Voice input depends on browser speech recognition. Web Push needs a supported browser, permission and a working push service. Real microphone and background delivery remain unverified. |

With both AI settings empty the fan panel says **Local rules · AI off**. This is useful for development. It does not satisfy the live LLM requirement. When a model is configured, a sparkle beside a delivery indicates validated AI commentary. The provider name means configured, not proof of a successful request.

## Contract

Public read APIs accept no token. Send `Authorization: Bearer <token>` on protected requests with JSON bodies. Extra fields outside signup's allowlist cannot assign a role.

| Method and route | Body or result |
| --- | --- |
| `GET /api/health` | `{"status":"ok"}` if Mongo responds |
| `POST /api/auth/signup` | `{email,password,name}` → `{token,user}` |
| `POST /api/auth/login` | `{email,password}` → `{token,user}` |
| `GET /api/matches` | `{matches}` including `id: "demo"` and the open prediction window |
| `GET /api/matches/:id/balls?since=123` | `{balls}` in ascending order, strictly later than 123 |
| `WS /ws?matchId=demo&since=123` | `type: "ball"` with integer `seq`. Also sends state, commentary, highlights, leaderboard and chat packets |
| `POST /api/matches/:id/predictions` | Fan sends `{"innings":1,"over":2,"bucket":"6-10"}`. Buckets are `0-5`, `6-10`, `11+`. Optional `cycleId` guards against stale tabs. |
| `GET /api/matches/:id/leaderboard` | `{cycleId,leaderboard}` |
| `POST /api/matches/:id/chat` | Fan sends `{text}` |
| `POST /api/matches/:id/ask` | Fan sends `{question}` → `{answer,seq,source}` |
| `POST /api/matches/:id/simulate` | Admin only. `{}` draws a random delivery. An optional `outcome` accepts 0, 1, 2, 3, 4, 6, W, Wd or Nb. |

Additional helpers are `GET /api/matches/demo/snapshot` for first paint, `GET /api/matches/demo/predictions` for personal picks and `POST` or `DELETE /api/matches/demo/notifications` for push subscriptions. Over and innings numbers are one-based. Read `window` for the current target. The feed shows conventional cricket notation, so the first delivery of over 3 appears as 2.1.

## Verification

Run from krikbuzz-live in PowerShell or CMD. Node 22.13 or later required. Chromium is needed for the full UI suite.

~~~powershell
npm ci
npx playwright install chromium
npm run build
npm test
npm run test:unit
npm run test:integration
npm run test:browser
npm run test:audit
npm run check:ai
npm run check:db
~~~

For a running local instance use npm run load -- http://127.0.0.1:3000 50 10. See [test report](docs/TEST_REPORT.md) for the optional Redis environment and detailed results.

## Deployment

Use npm ci, npm run build and npm start on an always-on host. NODE_ENV=production requires a replica-set MONGODB_URI and stable JWT_SECRET. Configure the hosting root to the folder containing this file. See [deployment steps](docs/DEPLOYMENT.md).

## Troubleshooting

- If MongoDB cannot download or the OS/CPU is unsupported, use a supported machine or set `MONGODB_URI` to an accessible replica set. The driver requires transactions. A standalone MongoDB service is insufficient.
- If port 3000 is busy, set `PORT=3100` in `.env` and use the printed address. Stop any previous local Krikbuzz process before starting another one against the same data folder.
- If Windows hides file extensions, use `Configure-AI.cmd` to avoid accidentally creating `.env.txt`. Keep `.env.example` free of real credentials.
- If AI checks fail, check the provider, key, credits, model access, quota and connectivity. After an authorization error or 429 response, the adapter pauses calls for 30 seconds. An unsupported response falls back to the stored ball line. Moderation fails closed when a configured provider fails.
- If the old interface is still visible after an update, reconnect, refresh and close older tabs. Browser site data can be cleared for the local URL if needed. That signs you out and removes the offline copy.

## AI usage log

ChatGPT/Codex assisted with V1 and the V2 changes, code, testing and documentation. See the [AI assistance record](docs/AI_USAGE_LOG.md). The participant should review and explain the submitted work.
Historical note: On 21 December 2026, ChatGPT/Codex helped interpret the supplied brief, design the data model, implement the V1 client, server and tests, troubleshoot MongoDB startup, update the driver after a dependency audit and verify the local build. The participant must personally review, adapt and understand this work. The test transport simulated hosted model responses. No live API key was used. Runtime models are limited to language tasks. The server owns scorekeeping, authentication, prediction locks and points. Maintain the [usage log](docs/AI_USAGE.md) with real follow-up work and evidence.
