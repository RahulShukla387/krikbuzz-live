import { randomBytes } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { generateVAPIDKeys } from 'web-push';
import { localMongo, openDatabase } from './database.js';
import { start } from './app.js';
import { provider } from './ai/provider.js';

if (existsSync('.env')) process.loadEnvFile();
const env = process.env,
  prod = env.NODE_ENV === 'production',
  ai = provider();
if (prod && (!env.MONGODB_URI || !env.JWT_SECRET))
  throw Error('Production requires MONGODB_URI and JWT_SECRET.');
if (Boolean(env.ADMIN_EMAIL) !== Boolean(env.ADMIN_PASSWORD))
  throw Error('Provide both admin settings or neither.');
if (env.SIMULATOR === 'false' && !env.REDIS_URL)
  throw Error('A follower needs REDIS_URL and a running leader.');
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
  app = await start({
    store,
    secret,
    admin,
    ai,
    vapid,
    host: prod ? '0.0.0.0' : '127.0.0.1',
    port: Number(env.PORT || 3000),
    auto: env.SIMULATOR !== 'false',
    redisUrl: env.REDIS_URL,
  });
  console.log(
    'Krikbuzz Live • ' + app.url + ' • ' + (ai ? ai.id + ' / ' + ai.model : 'local rules, AI off')
  );
  process.once('SIGINT', shutdown);
  process.once('SIGTERM', shutdown);
} catch (err) {
  console.error(
    'Startup failed. Check MongoDB, port, secrets and configuration.',
    err.name,
    err.code || ''
  );
  await shutdown();
  process.exit(1);
}
