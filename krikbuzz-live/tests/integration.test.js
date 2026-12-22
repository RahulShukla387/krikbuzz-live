import { before, after, test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { setTimeout as wait } from 'node:timers/promises';
import { once } from 'node:events';
import net from 'node:net';
import WS from 'ws';
import { localMongo, openDatabase } from '../server/src/database.js';
import { start, seed } from '../server/src/app.js';
import { notify } from '../server/src/push.js';
import { workers } from '../server/src/ai/jobs.js';
import { configuredAI } from '../server/src/ai/budget.js';
let mongo, store, app, code, fan, token;
const admin = { email: 'control@example.org', password: randomUUID() };
const opts = {
  secret: randomUUID(),
  demo: false,
  admin,
  sendMail: async (_, value) => {
    code = value;
  },
};
const user = { email: 'test@v2.example', password: randomUUID(), name: 'V2 Fan' };
async function call(route, body, key = token, base = app.url, method) {
  const r = await fetch(base + '/api/' + route, {
    method: method || (body ? 'POST' : 'GET'),
    headers: { 'content-type': 'application/json', authorization: 'Bearer ' + key },
    body: JSON.stringify(body),
  });
  return { status: r.status, ...(await r.json()) };
}
async function until(fn) {
  for (let n = 0; n < 180; n++) {
    if (await fn()) return;
    await wait(30);
  }
  assert.fail('timeout');
}
before(async () => {
  mongo = await localMongo(true);
  store = await openDatabase(mongo.uri);
  opts.store = store;
  app = await start(opts);
  fan = await call('auth/signup', { ...user, role: 'admin' });
  token = fan.token;
});
after(async () => {
  await app?.close();
  await store?.close();
  await mongo?.stop();
});
test('M1 signup retains API shape with supplementary verification', async () => {
  assert.equal(fan.status, 201);
  assert.equal(fan.user.role, 'fan');
  assert.ok(token);
  assert.equal((await call('auth/profile')).verified, false);
  assert.equal((await call('auth/resend', {})).status, 200);
  assert.equal((await call('auth/resend', {})).status, 429);
  const dbUser = await store.users.findOne({ _id: fan.user.id });
  assert.notEqual(dbUser.verification.hash, code);
  assert.equal((await call('auth/verify', { code: '000000' })).status, 400);
  assert.equal((await call('auth/verify', { code })).status, 200);
  assert.equal((await call('auth/verify', { code })).status, 400);
  assert.equal((await call('auth/profile')).verified, true);
});
test('M1 expired email challenge rejected and attempts capped', async () => {
  const u = await call('auth/signup', { ...user, email: 'expiry@example.com' });
  await call('auth/resend', {}, u.token);
  await store.users.updateOne({ _id: u.user.id }, { $set: { 'verification.expires': new Date(0) } });
  for (let i = 0; i < 5; i++) assert.equal((await call('auth/verify', { code }, u.token)).status, 400);
  assert.equal((await call('auth/verify', { code }, u.token)).status, 429);
});
test('M1 logout revokes bearer and login restores access', async () => {
  assert.equal((await call('auth/logout', {})).status, 200);
  assert.equal((await call('auth/profile')).status, 401);
  token = (await call('auth/login', user)).token;
  assert.equal((await call('auth/profile')).status, 200);
});
test('M1 demo disabled', async () =>
  assert.equal(await store.users.countDocuments({ email: 'fan@example.com' }), 0));
test('M1 retired administrator cannot simulate', async () => {
  const old = await call('auth/login', admin);
  await seed(store, null, false);
  assert.equal((await call('matches/demo/simulate', {}, old.token)).status, 401);
  await seed(store, admin, false);
  assert.equal((await call('matches/demo/simulate', {}, old.token)).status, 401);
});
test('M2 stale lease fenced after expiry and same sequence continuity', async () => {
  assert.equal((await call('ready')).status, 503);
  const a = await store.acquire('A', 75);
  assert.equal(await store.acquire('B', 75), undefined);
  assert.ok(await store.deliver(4, { lease: a, period: 75 }));
  await store.release('A');
  await wait(100);
  const b = await store.acquire('B', 75);
  assert.ok(b.fence > a.fence);
  assert.equal(await store.deliver(6, { lease: a, period: 75 }), null);
  assert.equal((await store.deliver(1, { lease: b, period: 75 })).event.seq, 2);
  assert.equal((await call('ready')).status, 200);
  await store.release('B');
});
test('M2 migration idempotent and preserves orphaned record', async () => {
  await store.picks.insertOne({
    matchId: 'demo',
    cycleId: 0,
    innings: 1,
    over: 19,
    userId: 'old',
    points: null,
  });
  await store.db.collection('migrations').deleteOne({ _id: '2.0.0-void-unplayed' });
  for (let n = 0; n < 2; n++) {
    const other = await openDatabase(mongo.uri);
    await other.close();
  }
  assert.equal((await store.picks.findOne({ userId: 'old' })).status, 'void');
  assert.deepEqual(await store.leaderboard(0), []);
});
test('M4 void later over on all out, settle partial and exclude void', async () => {
  await app.tick('W');
  for (let n = 1; n < 9; n++) await app.tick('W');
  const p = await call('matches/demo/predictions', { innings: 1, over: 3, bucket: '0-5' });
  assert.equal(p.status, 201);
  await app.tick('W');
  assert.equal((await call('matches/demo/predictions')).predictions[0].status, 'void');
  assert.deepEqual((await call('matches/demo/leaderboard')).leaderboard, []);
});
test('M4 ties by played then user ID', async () => {
  for (const [id, over, points] of [
    ['c', 1, 10],
    ['b', 1, 10],
    ['a', 1, 0],
    ['a', 2, 10],
  ])
    await store.picks.insertOne({ matchId: 'demo', cycleId: 77, innings: 1, over, userId: id, points });
  assert.deepEqual(
    (await store.leaderboard(77)).map((p) => p.userId),
    ['b', 'c', 'a']
  );
});
test('M6 shared budget across two adapters with cost ceiling', async () => {
  const env = { AI_PROVIDER: 'gemini', AI_API_KEY: 'test', AI_DAILY_CENTS: '3', AI_MAX_CALL_CENTS: '2' };
  let calls = 0;
  const create = () =>
    configuredAI(env, store, async () => {
      calls++;
      return Response.json({ choices: [{ message: { content: '{}' } }] });
    });
  await create().request('', {});
  await assert.rejects(create().request('', {}), /budget/);
  assert.equal(calls, 1);
});
test('B1 enabled subscription, at-most-once mock send, expiry and unsubscribe', async () => {
  const push = await start({ ...opts, vapid: { publicKey: 'test' } });
  const sub = {
    endpoint: 'https://fcm.googleapis.com/mock',
    keys: { auth: 'a'.repeat(22), p256dh: 'b'.repeat(87) },
  };
  const route = 'matches/demo/notifications';
  try {
    assert.equal((await call(route, sub, token, push.url)).status, 201);
    const event = { seq: 91, isWicket: true, score: { runs: 2, wickets: 1 } };
    let count = 0;
    await Promise.all(
      [1, 2].map(() =>
        notify(store, event, {}, async () => {
          count++;
        })
      )
    );
    assert.equal(count, 1);
    await notify(store, { ...event, seq: 92 }, {}, async () => {
      throw { statusCode: 410 };
    });
    assert.equal(await store.subscriptions.countDocuments(), 0);
    await call(route, sub, token, push.url);
    assert.equal((await call(route, sub, token, push.url, 'DELETE')).status, 200);
    assert.equal(await store.subscriptions.countDocuments(), 0);
  } finally {
    await push.close();
  }
});
test('M2 expired lease rejects delayed delivery with no replacement', async () => {
  const lease = await store.acquire('stale', 50);
  await store.db
    .collection('matches')
    .updateOne({ _id: 'demo' }, { $set: { 'lease.until': new Date(0) } });
  assert.equal(await store.deliver(6, { lease, period: 50 }), null);
});
test('M6 durable commentary recovers across worker restart and concurrent claims', async () => {
  const { event } = await store.deliver(2, { queue: true });
  const bus = { emit() {}, hasViewers: () => false };
  const failed = workers(
    store,
    {
      request: async () => {
        throw Error();
      },
    },
    bus,
    () => {}
  );
  try {
    await failed.run(event.seq);
  } finally {
    failed.stop();
  }
  const job = await store.jobs.findOne({ _id: event.seq });
  assert.equal(job.attempts, 1);
  assert.equal((await store.balls.findOne({ seq: event.seq })).source, 'scorecard');
  await store.jobs.updateOne({ _id: event.seq }, { $set: { next: new Date(0) } });
  let n = 0;
  const ready = workers(
    store,
    {
      request: async (_, d) => {
        n++;
        return { lead: d.leads[0], detail: d.details[0] };
      },
    },
    bus,
    () => {}
  );
  try {
    await Promise.all([ready.run(), ready.run(event.seq)]);
  } finally {
    ready.stop();
  }
  assert.equal(n, 1);
  assert.equal((await store.balls.findOne({ seq: event.seq })).source, 'ai');
  assert.equal(await store.jobs.countDocuments({ _id: event.seq }), 0);
});
test('M6 backup handles transient rejection within configured quota', async () => {
  const cfg = {
    AI_PROVIDER: 'gemini',
    AI_API_KEY: 'test',
    AI_BACKUP_PROVIDER: 'groq',
    AI_BACKUP_KEY: 'backup',
  };
  const ai = configuredAI(cfg, store, async (url) =>
    url.includes('googleapis')
      ? new Response(null, { status: 503 })
      : Response.json({ choices: [{ message: { content: '{"intent":"score"}' } }] })
  );
  assert.deepEqual(await ai.request('', {}), { intent: 'score' });
  assert.equal(ai.stats.attempts, 2);
});
test('M7 proxy trust validation and password settings', async () => {
  for (const args of [
    { proxyHops: -1 },
    { proxyHops: 9 },
    { minimum: 7 },
    { minimum: 73 },
    { secret: 'short' },
  ])
    await assert.rejects(start({ ...opts, ...args }));
});
if (process.env.TEST_REDIS_URL)
  test('G1 real hubs, takeover, Redis interruption, chat and lock races', async () => {
    const redisUrl = process.env.TEST_REDIS_URL;
    const target = new URL(redisUrl),
      url = new URL(redisUrl);
    const streams = new Set();
    let offline = false;
    const relay = net.createServer((socket) => {
      if (offline) return socket.destroy();
      const out = net.connect(Number(target.port || 6379), target.hostname);
      for (const stream of [socket, out]) {
        streams.add(stream);
        stream.on('error', () => {});
        stream.on('close', () => streams.delete(stream));
      }
      socket.pipe(out).pipe(socket);
    });
    relay.listen(0, '127.0.0.1');
    await once(relay, 'listening');
    const config = { ...opts, redisUrl, auto: true, intervalMs: 1000 };
    const a = await start(config);
    url.hostname = '127.0.0.1';
    url.port = String(relay.address().port);
    const b = await start({ ...config, redisUrl: url.href });
    const cursor = (await store.current()).seq;
    const seen = [],
      messages = [];
    const ws = new WS(b.url.replace('http', 'ws') + '/ws?matchId=demo&since=' + cursor);
    ws.on('message', (data) => {
      const e = JSON.parse(data);
      if (e.type === 'ball') seen.push(e.seq);
      if (e.type === 'chat') messages.push(e.message.id);
    });
    let leader, other;
    try {
      await once(ws, 'open');
      const window = (await call('matches')).matches[0].window;
      const picks = await Promise.all(
        [a, b].map((x) => call('matches/demo/predictions', { ...window, bucket: '6-10' }, token, x.url))
      );
      assert.deepEqual(picks.map((p) => p.status).sort(), [201, 409]);
      const chat = await Promise.all(
        Array.from({ length: 6 }, (_, i) =>
          call('matches/demo/chat', { text: 'shot ' + i }, token, i % 2 ? a.url : b.url)
        )
      );
      assert.deepEqual(chat.map((p) => p.status).sort(), [201, 201, 201, 201, 201, 429]);
      await until(() => messages.length === 5 && seen.length >= 2);
      const row = await store.db.collection('matches').findOne({ _id: 'demo' });
      leader = a.owner === row.lease.owner ? a : b;
      other = leader === a ? b : a;
      offline = true;
      for (const s of streams) s.destroy();
      const n = seen.length;
      await until(() => seen.length >= n + 2);
      offline = false;
      await wait(2500);
      const newUser = await call('auth/signup', { ...user, email: 'return@example.org' });
      const restored = await call('matches/demo/chat', { text: 'reconnected' }, newUser.token, a.url);
      assert.equal(restored.status, 201);
      await until(() => messages.includes(restored.message.id));
      assert.deepEqual(
        seen,
        seen.map((_, j) => cursor + j + 1)
      );
      await leader.close();
      const seq = (await store.current()).seq;
      await until(async () => (await store.current()).seq > seq);
      assert.equal(
        (await store.db.collection('matches').findOne({ _id: 'demo' })).lease.owner,
        other.owner
      );
    } finally {
      ws.terminate();
      if (!other) await a.close();
      await (other || b).close();
      for (const s of streams) s.destroy();
      relay.close();
    }
  });
