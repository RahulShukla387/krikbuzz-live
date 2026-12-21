# Krikbuzz Live

A simulated India–Australia T20 with a persistent ball feed, predictions, standings, moderated fan chat and match questions. This is version 1.0.0 of the India AI Open Full Stack Developer Build project. All players and match events are fictional.

**Local build verified.** Before submitting, connect an actual model, deploy an always-on service and verify both the public link and the live AI responses. See [test evidence](docs/TEST-REPORT.md), [design and trade-offs](ARCHITECTURE.md), [update instructions](UPDATING.md) and the [walkthrough](docs/WALKTHROUGH.md).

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

**Budget warning.** While running, one simulator tries a commentary request every 2.5 seconds, about 34,560 requests per day before chat, questions and summaries. Set a provider spending cap and check rate limits before adding a live key. The test suite makes no hosted AI calls. The separate `npm run check:ai` command makes real requests for a sample ball, a question and moderation. It exits unsuccessfully if the provider does not return usable responses. Keep the key server-side. Never add keys to a `VITE_` variable, a screenshot, a commit or the example file.

**What goes to a provider.** Only ball facts and allowed phrases, match facts with the question, chat text for moderation, or a list of innings highlights. Avoid sending personal information in chat. No signup email, password, JWT or admin credential is included in a model request.

## Test logins and access

| Role | Email | Password |
| --- | --- | --- |
| Shared demo fan | `fan@example.com` | `DemoFan!2026` |
| Independent fan | Sign up in the app | Choose 8 or more characters within 72 UTF-8 bytes |
| Development admin | `admin@example.com` | Locally generated under `admin.password` in `.local/keys.json` |

The shared fan is a public test fixture. All people using it share the same pending picks, chat limits and ranking. Prefer distinct signups for testing. Production does not create a default administrator. Set both `ADMIN_EMAIL` and `ADMIN_PASSWORD` in hosting secrets before first boot if you need an admin. Reserve that email before opening registration. Never publish the admin login. Signup ignores client role claims. Admins have an additional simulate button.

## Feature status

| Area | V1 behaviour |
| --- | --- |
| M1 | Signup and sign-in, bcrypt, 12-hour bearer JWTs, server-loaded roles and fan/admin checks. |
| M2 | `demo` generates a ball every 2.5 s under normal operation. MongoDB persists scores and a globally increasing delivery sequence across loops. |
| M3 | Native WebSocket delivery, REST recovery and ordered reconnect. A separate state packet follows a live ball or a completed replay. |
| M4 | One prediction per fan and target over. First delivery locks it, including a wide. Settlement awards 10, 3 or 0. Live top 100 per match cycle. |
| M5 | Server-controlled rolling limit of five submissions in ten seconds, rule filter and model moderation. Abusive text returns 422. Rate limit returns 429. An unavailable configured moderator returns 503. |
| M6 | Immediate factual fallback for every ball. Background model composes one line from controlled phrases. Q&A routes to stored facts and refuses unsupported questions. Hosted responses need separate verification. |
| M7 | Mobile and desktop layouts, keyboard access, form labels, loading and offline states, automated tests. |
| G1 | Redis Pub/Sub between two hubs tested locally. Run exactly one automatic simulator across all instances. |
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

```sh
npm test
npx playwright install chromium
npm run test:browser
npm run load -- http://127.0.0.1:3000 60 10
npm run check:ai
```

The first two test suites boot isolated servers and use no real credentials. The load command needs a running service. Run it only on your own local or deployed URL. The last command requires the two AI values. To include the additional Redis integration case, set `TEST_REDIS_URL` in your shell to a dedicated local Redis instance before `npm test`. See [the test report](docs/TEST-REPORT.md).

## Deployment

1. Use a persistent Node host with HTTPS, WebSocket upgrades and an always-running process. A Dockerfile is included. With native Node hosting, run `npm ci && npm run build` and use `npm start`. Serve React, REST and WebSocket on the same origin.
2. Set `NODE_ENV=production`, a private `MONGODB_URI` including a database name on an Atlas cluster or replica set, and a stable, random `JWT_SECRET` of at least 32 characters. Generate one privately with `node -e "console.log(require('node:crypto').randomBytes(48).toString('base64url'))"`. Store values in the host's secrets panel. The host sets `PORT` or the app uses 3000.
3. Add `AI_PROVIDER` and `AI_API_KEY`, verify access and budget. Optionally generate deployment push keys with `npm run keys:push` and store both keys plus `PUSH_CONTACT` as an actual mailto address. Use the same keys on all instances.
4. For two hubs set the same `REDIS_URL`, database, credentials and secrets on both. Set `SIMULATOR=false` on the second service only. Place the instances behind a WebSocket-aware load balancer. The default one-process setup needs no Redis.
5. Confirm the demo advances from an incognito window, sign up two fans, test replay, check AI output and run the load script against the actual URL. Monitor disk growth, provider quota, downtime and logs through 31 January 2027. One match creates about 34,560 ball documents daily. Plan capacity for roughly 1.45 million deliveries over 42 days, plus indexes, chat and users.
6. Keep your own fresh public GitHub repository and real development history. Confirm every item in [the submission checklist](docs/WALKTHROUGH.md) before locking your links.

## Troubleshooting

- If MongoDB cannot download or the OS/CPU is unsupported, use a supported machine or set `MONGODB_URI` to an accessible replica set. The driver requires transactions. A standalone MongoDB service is insufficient.
- If port 3000 is busy, set `PORT=3100` in `.env` and use the printed address. Stop any previous local Krikbuzz process before starting another one against the same data folder.
- If Windows hides file extensions, use `Configure-AI.cmd` to avoid accidentally creating `.env.txt`. Keep `.env.example` free of real credentials.
- If AI checks fail, check the provider, key, credits, model access, quota and connectivity. After an authorization error or 429 response, the adapter pauses calls for 30 seconds. An unsupported response falls back to the stored ball line. Moderation fails closed when a configured provider fails.
- If the old interface is still visible after an update, reconnect, refresh and close older tabs. Browser site data can be cleared for the local URL if needed. That signs you out and removes the offline copy.

## AI usage log

On 21 December 2026, ChatGPT/Codex helped interpret the supplied brief, design the data model, implement the V1 client, server and tests, troubleshoot MongoDB startup, update the driver after a dependency audit and verify the local build. The participant must personally review, adapt and understand this work. The test transport simulated hosted model responses. No live API key was used. Runtime models are limited to language tasks. The server owns scorekeeping, authentication, prediction locks and points. Maintain the [usage log](docs/AI_USAGE.md) with real follow-up work and evidence.
