# Deployment readiness

**NOT READY for an externally judged release.** Suitable for a supervised local demonstration with the documented limitations. No deployment, hosting purchase or public availability check.

## Verified locally

Windows Node 22.19.0 and npm 11.17.0 satisfy >=22.13. A clean npm ci succeeded in a fresh temporary project. Test.cmd built Vite and invoked tests. Its sandbox execution hit Mongo startup timeout. The standalone suite and Chromium workflow succeeded with loopback access. Configure-AI.cmd inspected only. It creates .env if absent and launches Notepad. The private file was left alone.

Start.cmd built and launched a copied release in production mode using a temporary existing local Mongo URI, cached lock marker and no AI. A preload sampled a positive sequence and emitted SIGTERM through Node. The process exited 0, and startup against the same database after overlay showed an advancing sequence. This tests the shutdown handler, not actual Windows console signal delivery. Missing production configuration and follower without Redis exited 1. Windows allowed a 127.0.0.1 listener alongside 0.0.0.0 on the same port. Stopped only the verified temporary child. A separate same-address test returned EADDRINUSE and exit 1. boot.mjs now uses the same wildcard address for the conflict probe. Temporary copy retained under the OS temp folder, without private settings.

Automatic replica-set creation with cached MongoDB 7.0.50 worked via localMongo(true). Default persistent .local/mongo on port 27181 and fresh binary download untested. Development-style start() on loopback verified. npm run dev builds then starts, without HMR. No full development main.js run on the user's data. Port validation relies on Node. No Atlas, Docker image, real Redis, reverse proxy or public TLS execution.

## Hosting runbook

Use krikbuzz-live as the service root. The actual Git root here is one level higher with a separate untracked package lock. Avoid automatic root detection. The Dockerfile assumes project-root context and Node 24. Commands for a clean host follow.

~~~sh
npm ci
npm run build
npm start
~~~

Set NODE_ENV=production, PORT from host, MONGODB_URI for an isolated database on a reachable replica set, stable high-entropy JWT_SECRET at least 32 characters. Pair ADMIN_EMAIL and ADMIN_PASSWORD or omit both. Enable one AI_PROVIDER and AI_API_KEY with optional AI_MODEL. Set matching VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY and PUSH_CONTACT for alerts. Use a secret manager. Configure REDIS_URL on all workers when scaling and SIMULATOR=false on every follower. Avoid overlapping active workers during rollout. No automatic failover.

Use an always-on process with WebSocket upgrades, HTTPS termination, WSS, idle timeout comfortably above 20 s heartbeat, and shutdown grace for in-flight jobs. Test actual client IP handling. Monitor /api/health plus independent sequence age, transaction latency, socket errors, provider outcomes and database growth. Current console diagnostics lack stage-level AI detail. Avoid a sleeping service. No defensible public resource minimum established. Measure DB size plus indexes with representative traffic. At 2.5 s per ball expect 34,560 documents per day and 1,451,520 in 42 days, excluding downtime. Plan backups and retention. README references 31 January 2027. Confirm the official date and fund uptime separately.

## Explorer updates

The temporary copy retained a synthetic .env and .local marker during a source overlay. Same external replica survived. Existing tests covered session and sequence after reopening Mongo. No live repository replacement, actual Explorer UI, existing account migration, .git copy or history rewrite performed. Git sits above this project, so preserve the parent as well. Do not distribute the whole working tree. Merge only vetted release files excluding .git, .local, .env and node_modules. Stop processes, back up the complete folder and database separately, compare exclusions, verify git check-ignore .env .local/keys.json and the previous commit ID, then Test.cmd and Start.cmd. Lock differences trigger npm ci. Retired files remain after merges. Future unique indexes, document shape changes, Mongo binary upgrades and incompatible Node requirements need explicit preflight, versioned migrations and tested restore.
