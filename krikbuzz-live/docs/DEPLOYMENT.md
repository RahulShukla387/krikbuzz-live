# Always-on deployment

Use the directory containing package.json as the build context. In the existing checkout that is krikbuzz-live, one level below the Git root. Production needs a non-sleeping Node process or container, MongoDB replica set, persistent credentials, TLS ingress and WebSocket upgrades. No public deployment was performed.

## Windows and Atlas

1. Provision an isolated database and database user with access to that database, including writes, index creation and transactions. Restrict network access to the actual service egress addresses. Do not share a database across test and production. Keep the database name in the URI.
2. From PowerShell run the commands below. In the prompt select atlas, paste a percent-encoded URI privately and approve saving only after the connection check. Select local for a user-managed replica set or automatic for the embedded server. If execution policy blocks the wizard, edit MONGODB_URI privately in .env. Never put credentials into commands or tracked files.
3. Automatic Mongo uses a cached binary and .local/mongo. Do not open that directory from two processes. Automatic check:db uses a temporary database. External check:db verifies topology and ping. Startup creates indexes and applies the migration.

~~~powershell
Set-Location krikbuzz-live
npm ci
.\Configure-Database.cmd
npm run check:db
.\Configure-AI.cmd
npm run check:ai
.\Start.cmd
~~~

## Production host

On a dedicated Linux VM with Docker and an HTTPS reverse proxy, copy the source archive privately. Set real secrets in a private .env outside the image. Do not copy your development .local folder or commit .env. Set NODE_ENV=production, PORT=3000, MONGODB_URI, JWT_SECRET (use a password manager to generate at least 32 random bytes), DEMO_FAN=false, AI_PROVIDER and AI_API_KEY. Use matching ADMIN_EMAIL and ADMIN_PASSWORD on all workers if administrative access is needed. Set SIM_INTERVAL_MS=2500 for the stricter supplied timing target. A faster simulation will reach the AI budget sooner.

For one host with Docker and a prepared private .env, run these commands only after deployment approval.

~~~sh
cd krikbuzz-live
docker build -t krikbuzz-live:2.0.0 .
docker run -d --restart unless-stopped --name krikbuzz-live --env-file .env -p 127.0.0.1:3000:3000 krikbuzz-live:2.0.0
curl --fail http://127.0.0.1:3000/api/health
curl --fail http://127.0.0.1:3000/api/ready
~~~

Alternatively, run npm ci, npm run build and npm start with production environment injected by a managed always-on host. For two eligible workers use docker compose up -d --build instead of the single-container command. Compose expects an external Mongo replica set accessible from both containers. Ports 3000 and 3001 bind locally. Compose provides Redis on host loopback port 16439. For managed Redis set REDIS_URL in the hosting secret manager and use separate Node services. Set SIMULATOR=false only for a permanently passive gateway. Use a separate Redis namespace per environment and database. The Docker recipes were reviewed, not executed here.

Point a DNS name to the host. A minimal Caddy configuration for two local workers follows. Replace the hostname and omit the second upstream for a single process.

~~~text
match.example.org {
  reverse_proxy 127.0.0.1:3000 127.0.0.1:3001
}
~~~

Preserve Host and Origin, allow WSS on /ws, forward the correct client address, and use TRUST_PROXY_HOPS=1 only behind one trusted, non-bypassable proxy. Enable compression for static assets at ingress. Ensure idle timeouts exceed the 20 s heartbeat. Monitor /api/health, /api/ready, sequence delta, CPU, memory, disk, TLS expiry and the administrator-only /api/diagnostics. Readiness can return 503 until the first ball. Test actual restart and reconnect, hold capacity through 31 January 2027, and alert an operator on stale state. A public link, domain, TLS and availability are still unverified.

To verify a deployed endpoint after authorization, use npm run load -- https://match.example.org 50 10 from a time-synchronized machine. Replace the example domain. Check sign-up, verification mail, session logout, WSS replay, fan permissions and provider budget in an incognito browser. Generate production push keys with npm run keys:push in a private terminal, store both keys privately and set PUSH_CONTACT to an actual mailto address. Test on a real device before claiming push delivery.
