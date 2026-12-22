import { mailer } from './auth.js';
import { randomBytes } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { generateVAPIDKeys } from 'web-push';
import { localMongo, openDatabase } from './database.js';
import { start, simulatorInterval } from './app.js';
import { configuredAI } from './ai/budget.js';

if (existsSync('.env')) process.loadEnvFile();
const env = process.env,
  prod = env.NODE_ENV === 'production',
  intervalMs = simulatorInterval(env.SIM_INTERVAL_MS);
if (prod && (!env.MONGODB_URI || !env.JWT_SECRET))
  throw Error('Production requires MONGODB_URI and JWT_SECRET.');
if (Boolean(env.ADMIN_EMAIL) !== Boolean(env.ADMIN_PASSWORD))
  throw Error('Provide both admin settings or neither.');
if (env.SIMULATOR === 'false' && !env.REDIS_URL)
  throw Error('A follower needs REDIS_URL and a running leader.');
if (Boolean(env.VAPID_PUBLIC_KEY) !== Boolean(env.VAPID_PRIVATE_KEY))
  throw Error('Set both VAPID keys together.');
if (!Number.isInteger(Number(env.PORT || 3000)) || Number(env.PORT) < 0 || Number(env.PORT) > 65535)
  throw Error('Invalid PORT');
if (prod && env.ADMIN_PASSWORD && env.ADMIN_PASSWORD.length < 15)
  throw Error('Use a longer administrator password.');
const random = () => randomBytes(32).toString('base64url');
function localKeys() {
  const path = '.local/keys.json';
  mkdirSync('.local', { recursive: true });
  if (!existsSync(path))
    writeFileSync(
      path,
      JSON.stringify(
        {
          secret: random(),
          admin: { email: 'admin@example.com', password: random() },
          ...generateVAPIDKeys(),
        },
        null,
        2
      ),
      { mode: 0o600, flag: 'wx' }
    );
  return JSON.parse(readFileSync(path, 'utf8'));
}
const sendMail = mailer(env);
const local = prod ? {} : localKeys();
const secret = env.JWT_SECRET || local.secret;
const admin = env.ADMIN_EMAIL ? { email: env.ADMIN_EMAIL, password: env.ADMIN_PASSWORD } : local.admin;
const publicKey = env.VAPID_PUBLIC_KEY || local.publicKey,
  privateKey = env.VAPID_PRIVATE_KEY || local.privateKey;
const vapid =
  publicKey && privateKey
    ? { subject: env.PUSH_CONTACT || 'mailto:demo@example.com', publicKey, privateKey }
    : null;
const embedded = env.MONGODB_URI ? null : await localMongo();
let store,
  app,
  closing = false;
async function shutdown() {
  if (closing) return;
  closing = true;
  await app?.close();
  await store?.close();
  await embedded?.stop();
}
try {
  store = await openDatabase(env.MONGODB_URI || embedded.uri);
  const ai = configuredAI(env, store);
  app = await start({
    store,
    secret,
    admin,
    ai,
    vapid,
    host: prod ? '0.0.0.0' : '127.0.0.1',
    port: Number(env.PORT || 3000),
    auto: env.SIMULATOR !== 'false',
    intervalMs,
    sendMail,
    minimum: Number(env.PASSWORD_MIN || 15),
    demo: env.DEMO_FAN === 'true' || (!prod && env.DEMO_FAN !== 'false'),
    proxyHops: Number(env.TRUST_PROXY_HOPS || 0),
    redisUrl: env.REDIS_URL,
  });
  console.log('Krikbuzz Live • ' + app.url + ' • ' + (ai ? ai.id : 'local rules, AI off'));
  process.once('SIGINT', shutdown);
  process.once('SIGTERM', shutdown);
} catch (err) {
  if (err.code === 'EADDRINUSE')
    console.error('Port already in use. Stop the other instance or change PORT.');
  console.error(
    'Startup failed. Check MongoDB, port, secrets and configuration.',
    err.name,
    err.code || ''
  );
  await shutdown();
  process.exit(1);
}
