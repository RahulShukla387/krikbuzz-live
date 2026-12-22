import { before, after, test } from 'node:test';
import { once } from 'node:events';
import assert from 'node:assert/strict';
import { setTimeout as sleep } from 'node:timers/promises';
import WebSocket from 'ws';
import { localMongo, openDatabase } from '../server/src/database.js';
import { start } from '../server/src/app.js';
import { fresh } from '../server/src/engine.js';
const secret = 'x'.repeat(48),
  admin = { email: 'test-admin@example.com', password: 'admin-in-tests-only' };
const user = { name: 'Alice', email: 'alice@krikbuzz.example', password: 'fan-in-tests-only' };
const path = '/api/matches/demo';
let mongo,
  store,
  app,
  fan,
  root,
  second,
  mode = 'ok',
  release;
const ai = {
  id: 'mock',
  async request(task, d) {
    if (d.leads) {
      if (mode === 'slow') await new Promise((r) => (release = r));
      return { lead: d.leads[0], detail: d.details[0] };
    }
    if (d.question) return { intent: 'top', answer: '4567' };
    if (d.text === 'unavailable') throw Error();
    return { allowed: d.text !== 'moderator veto', picks: [0, 1, 2] };
  },
};
async function call(url, body, token, base = app.url) {
  const r = await fetch(base + url, {
    method: body === undefined ? 'GET' : 'POST',
    headers: {
      'content-type': 'application/json',
      ...(token ? { authorization: 'Bearer ' + token } : {}),
    },
    body: JSON.stringify(body),
  });
  return { status: r.status, data: await r.json() };
}
function socket(since = 0, base = app.url) {
  const ws = new WebSocket(base.replace('http', 'ws') + '/ws?matchId=demo&since=' + since);
  const messages = [];
  ws.on('message', (b) => messages.push(JSON.parse(b)));
  return { ws, messages, seq: () => messages.filter((m) => m.type === 'ball').map((e) => e.seq) };
}
async function until(check) {
  for (let i = 0; i < 200; i++) {
    if (check()) return;
    await sleep(15);
  }
  assert.fail('Timed out waiting for a broadcast');
}
async function reset() {
  await Promise.all(
    ['aiJobs', 'predictions', 'balls', 'limits', 'chat', 'highlights'].map((n) =>
      store.db.collection(n).deleteMany({})
    )
  );
  await store.db.collection('matches').updateOne({ _id: 'demo' }, { $set: { value: fresh() } });
}
before(async () => {
  mongo = await localMongo(true);
  store = await openDatabase(mongo.uri);
  app = await start({ store, secret, admin, ai });
  const signup = await call('/api/auth/signup', { ...user, role: 'admin' });
  assert.equal(signup.status, 201);
  assert.equal(signup.data.user.role, 'fan');
  fan = signup.data.token;
  root = (await call('/api/auth/login', admin)).data.token;
  second = (await call('/api/auth/signup', { ...user, name: 'Bob', email: 'bob@example.com' })).data
    .token;
});
after(async () => {
  release?.();
  await app?.close();
  await store?.close();
  await mongo?.stop();
});
test('exact health contract', async () =>
  assert.deepEqual(await call('/api/health'), { status: 200, data: { status: 'ok' } }));
test('demo discovery', async () =>
  assert.equal((await call('/api/matches')).data.matches[0].id, 'demo'));
test('unknown match', async () => assert.equal((await call('/api/matches/other/balls')).status, 404));
test('duplicate email insensitive to case', async () =>
  assert.equal(
    (await call('/api/auth/signup', { ...user, email: user.email.toUpperCase() })).status,
    409
  ));
test('sign in omits hashes and enforces fan role', async () => {
  const { data } = await call('/api/auth/login', user);
  assert.deepEqual(Object.keys(data.user).sort(), ['id', 'name', 'role']);
  assert.equal(data.user.role, 'fan');
});
test('bad login', async () =>
  assert.equal((await call('/api/auth/login', { ...user, password: 'no-match-password' })).status, 401));
for (const route of ['ask', 'simulate', 'chat', 'predictions', 'notifications'])
  test('bearer required for ' + route, async () => {
    assert.equal((await call(path + '/' + route, {})).status, 401);
    assert.equal((await call(path + '/' + route, {}, 'bad')).status, 401);
  });
test('forged signup role cannot simulate', async () =>
  assert.equal((await call(path + '/simulate', {}, fan)).status, 403));
test('admin can simulate an extra', async () => {
  const r = await call(path + '/simulate', { outcome: 'Wd' }, root);
  assert.equal(r.status, 200);
  assert.equal(r.data.ball.score.runs, 1);
  assert.equal(r.data.ball.score.legalBalls, 0);
});
test('simulator rejects impossible runs', async () =>
  assert.equal((await call(path + '/simulate', { outcome: 99 }, root)).status, 400));
test('negative history cursor', async () =>
  assert.equal((await call(path + '/balls?since=-1')).status, 400));
for (const [key, value] of [
  ['over', 0],
  ['over', 21],
  ['innings', 0],
  ['innings', 3],
  ['cycleId', 0],
  ['bucket', '0–5'],
  ['bucket', '6+'],
  ['over', '2'],
])
  test('reject invalid prediction ' + key + '=' + value, async () => {
    const r = await call(
      path + '/predictions',
      { innings: 1, over: 2, bucket: '0-5', [key]: value },
      fan
    );
    assert.equal(r.status, 400);
  });
const pick = (token, bucket = '6-10', over = 1) =>
  call(path + '/predictions', { bucket, over, innings: 1 }, token);
test('concurrent duplicate predictions accepted exactly once', async () => {
  await reset();
  const statuses = (await Promise.all([pick(fan), pick(fan), pick(fan)])).map((r) => r.status).sort();
  assert.deepEqual(statuses, [201, 409, 409]);
  assert.equal(await store.picks.countDocuments(), 1);
});
test('first illegal delivery locks the over', async () => {
  await reset();
  await app.tick('Nb');
  assert.equal((await pick(fan)).status, 409);
  assert.equal((await pick(fan, '11+', 2)).status, 201);
});
test('racing first ball and prediction produce an ordered result', async () => {
  await reset();
  const [r] = await Promise.all([pick(fan), app.tick(1)]);
  assert.ok([409, 201].includes(r.status));
  assert.equal(await store.picks.countDocuments(), Number(r.status === 201));
  assert.equal((await pick(second)).status, 409);
});
test('settle once across retries and ordered live standings', async () => {
  await reset();
  await pick(fan);
  await pick(second, '0-5');
  const peer = socket();
  for (const x of [1, 2, 0, 'Wd', 2, 0, 0]) await app.tick(x);
  await until(() => peer.messages.some((m) => m.type === 'leaderboard'));
  const scores = async () => (await call(path + '/leaderboard')).data.leaderboard.map((x) => x.points);
  assert.deepEqual(await scores(), [10, 3]);
  for (let i = 0; i < 6; i++) await app.tick(0);
  assert.deepEqual(await scores(), [10, 3]);
  peer.ws.close();
});
test('chat moderation 422 and failure 503, neither published nor stored', async () => {
  await reset();
  for (const [text, status] of [
    ['you idiot', 422],
    ['moderator veto', 422],
    ['unavailable', 503],
  ])
    assert.equal((await call(path + '/chat', { text }, fan)).status, status);
  assert.equal(await store.chat.countDocuments(), 0);
});
test('5 allowed per rolling ten seconds, fan isolation and broadcast', async () => {
  await reset();
  const p = socket();
  await once(p.ws, 'open');
  const list = await Promise.all(
    Array.from({ length: 6 }, (_, i) => call(path + '/chat', { text: 'Nice ' + i }, fan))
  );
  assert.deepEqual(list.map((r) => r.status).sort(), [201, 201, 201, 201, 201, 429]);
  assert.equal((await call(path + '/chat', { text: 'Good' }, second)).status, 201);
  await until(() => p.messages.filter((e) => e.type === 'chat').length === 6);
  p.ws.close();
});
test('rolling window reopens exactly at 10 s', async () => {
  const now = Date.now();
  for (let i = 0; i < 5; i++) await store.consume('boundary', 5, 10000, now + i);
  await assert.rejects(() => store.consume('boundary', 5, 10000, now + 9999), { status: 429 });
  await store.consume('boundary', 5, 10000, now + 10000);
  await assert.rejects(() => store.consume('boundary', 5, 10000, now + 10000), { status: 429 });
});
test('ask reads the committed scorecard only', async () => {
  await reset();
  await app.tick(4);
  const { data } = await call(path + '/ask', { question: 'Who is the top scorer?' }, fan);
  assert.match(data.answer, /Aarav Rao.*4 runs/);
  assert.doesNotMatch(data.answer, /4567/);
});
test('slow AI cannot block a delivery or later overwrite the wrong line', async () => {
  await reset();
  mode = 'slow';
  const p = socket();
  await once(p.ws, 'open');
  try {
    await app.tick(4);
    await until(() => !!release && p.seq().length === 1);
    mode = 'ok';
    await app.tick(2);
    await until(() => p.seq().length === 2);
    release();
    await until(() => p.messages.some((e) => e.type === 'commentary' && e.seq === 1));
    const { data } = await call(path + '/balls?since=0');
    assert.equal(data.balls[0].source, 'ai');
    assert.match(data.balls[0].commentary, /Four/);
  } finally {
    mode = 'ok';
    release?.();
    p.ws.close();
  }
});
test('HTTP replay is exclusive and sorted', async () => {
  await reset();
  for (let i = 0; i < 5; i++) await app.tick(1);
  const { data } = await call(path + '/balls?since=2');
  assert.deepEqual(
    data.balls.map((x) => x.seq),
    [3, 4, 5]
  );
});
test('reconnect buffers concurrent delivery during a deliberately paused replay', async () => {
  await reset();
  for (let i = 0; i < 8; i++) await app.tick(1);
  const history = store.history;
  let pause,
    started = false;
  store.history = async function* (...args) {
    for await (const b of history(...args)) {
      if (!started) {
        started = true;
        await new Promise((resolve) => (pause = resolve));
      }
      yield b;
    }
  };
  const peer = socket(4);
  try {
    await until(() => started);
    await app.tick(0);
    await app.tick(1);
    pause();
    await until(() => peer.seq().length === 6);
    await app.tick(4);
    await until(() => peer.seq().length === 7);
    assert.deepEqual(peer.seq(), [5, 6, 7, 8, 9, 10, 11]);
  } finally {
    pause?.();
    store.history = history;
    peer.ws.close();
  }
});
test('50 real clients receive all deliveries in order within 1 second locally', async () => {
  await reset();
  const clients = Array.from({ length: 50 }, () => socket());
  try {
    await until(() => clients.every((c) => c.messages.some((m) => m.type === 'state')));
    for (let i = 1; i <= 5; i++) {
      const t = performance.now();
      await app.tick(i % 3);
      await until(() => clients.every((c) => c.seq().length >= i));
      assert.ok(performance.now() - t < 1000);
    }
    for (const p of clients) assert.deepEqual(p.seq(), [1, 2, 3, 4, 5]);
  } finally {
    clients.forEach((c) => c.ws.close());
  }
});
test('restart HTTP server and Mongo connection without losing sequence or session', async () => {
  await reset();
  await app.tick(2);
  await app.close();
  await store.close();
  store = await openDatabase(mongo.uri);
  app = await start({ store, secret, admin, ai });
  assert.equal((await app.tick(0)).seq, 2);
  assert.equal((await call(path + '/predictions', undefined, fan)).status, 200);
});
test('idle deliveries and highlights stay factual, connected viewers enable AI', async () => {
  const calls = [];
  const isolated = await start({
    store,
    secret,
    admin,
    ai: {
      request(...args) {
        calls.push(args);
        return ai.request(...args);
      },
    },
  });
  const p = socket(0, isolated.url);
  try {
    await once(p.ws, 'open');
    p.ws.close();
    await once(p.ws, 'close');
    await reset();
    for (let i = 0; i < 10; i++) await isolated.tick('W');

    const live = socket(0, isolated.url);
    try {
      await until(() => live.seq().length === 10);
      assert.equal(calls.length, 0);
      assert.ok(
        live.messages
          .filter((m) => m.type === 'ball')
          .every((m) => m.source === 'scorecard' && m.commentary)
      );
      assert.equal((await store.reports.findOne({ cycleId: 1, innings: 1 })).source, 'scorecard');
      await isolated.tick(0);
      await until(() => live.messages.some((m) => m.type === 'commentary' && m.seq === 11));
      assert.equal(calls.length, 1);
    } finally {
      live.ws.terminate();
    }
  } finally {
    await isolated.close();
  }
});
test('end-of-innings highlights and continuous sequence after a new match', async () => {
  await reset();
  for (let i = 0; i < 10; i++) await app.tick('W', { forceAI: true });
  await app.tick(1);
  await app.tick(2);
  const snap = (await call(path + '/snapshot')).data;
  assert.equal(snap.state.cycleId, 2);
  assert.equal(snap.state.seq, 12);
  const report = await store.reports.findOne({ cycleId: 1, innings: 1 });
  assert.equal(report.lines.length, 3);
  assert.equal(report.source, 'ai');
});
if (process.env.TEST_REDIS_URL)
  test('Redis delivers across two hubs, one writer, ordered catch-up', async () => {
    const a = await start({ store, secret, redisUrl: process.env.TEST_REDIS_URL });
    const b = await start({ store, secret, redisUrl: process.env.TEST_REDIS_URL });
    const cursor = (await store.current()).seq;
    const p = socket(cursor, b.url),
      q = socket(cursor, a.url);
    try {
      await until(() => p.messages.length && q.messages.length);
      for (let i = 0; i < 4; i++) await a.tick(1);
      await until(() => p.seq().length === 4 && q.seq().length === 4);
      assert.deepEqual(p.seq(), q.seq());
      assert.deepEqual(
        p.seq(),
        [1, 2, 3, 4].map((i) => i + cursor)
      );
    } finally {
      p.ws.close();
      q.ws.close();
      await a.close();
      await b.close();
    }
  });
