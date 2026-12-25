import { verification, validatePassword } from './auth.js';

import { createServer } from 'node:http';
import { once } from 'node:events';
import { resolve } from 'node:path';
import { randomUUID, createHash } from 'node:crypto';
import express from 'express';
import helmet from 'helmet';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { z } from 'zod';
import { Fault } from './database.js';
import { hub, sequence } from './hub.js';
import { buckets, draw, nextWindow, outcomes } from './engine.js';
import { workers } from './ai/jobs.js';
import { ask, moderate, highlights } from './ai/match.js';
import { notify, subscription } from './push.js';

const password = z
  .string()
  .min(8)
  .refine((x) => Buffer.byteLength(x) <= 72);
const credentials = z.object({ email: z.string().trim().max(254).email().toLowerCase(), password });
export const signup = credentials.extend({
  name: z
    .string()
    .trim()
    .min(1)
    .max(40)
    .regex(/^[^<>\p{Cc}\p{Cf}]+$/u),
});
const prediction = z.object({
  innings: z.number().int().min(1).max(2),
  over: z.number().int().min(1).max(20),
  bucket: z.enum(buckets),
  cycleId: z.number().int().positive().optional(),
});
const chat = z.object({ text: z.string().trim().min(1).max(300) });
const question = z.object({ question: z.string().trim().min(1).max(280) });
const simulation = z.object({
  outcome: z
    .union([z.number(), z.string()])
    .refine((v) => outcomes.includes(v))
    .optional(),
});
const publicUser = (u) => ({ id: u._id, name: u.name, role: u.role });
const pickFields = { _id: 0 };
async function makeUser(store, { email, password, name }, role = 'fan') {
  const user = { _id: randomUUID(), email, name, role, hash: await bcrypt.hash(password, 10) };
  await store.users.insertOne(user);
  return user;
}
export async function seed(store, admin, demo) {
  const list = demo
    ? [{ email: 'fan@example.com', password: 'DemoFan!2026', name: 'Demo Fan', role: 'fan' }]
    : [];
  const selected = admin ? credentials.parse(admin).email : null;
  if (selected === 'fan@example.com') throw Error('Admin email is reserved.');
  if (
    selected &&
    (await store.users.findOne({ email: selected, role: 'fan', retiredAdmin: { $ne: true } }))
  )
    throw Error('Choose a different administrator email.');
  await store.users.updateMany(
    { role: 'admin', email: { $ne: selected } },
    { $set: { role: 'fan', retiredAdmin: true }, $inc: { version: 1 } }
  );
  if (admin) list.push({ ...credentials.parse(admin), name: 'Match admin', role: 'admin' });
  for (const account of list) {
    const existing = await store.users.findOne({ email: account.email });
    if (existing?.retiredAdmin && account.role === 'admin') {
      await store.users.updateOne(
        { _id: existing._id },
        {
          $set: { role: 'admin', hash: await bcrypt.hash(account.password, 10) },
          $inc: { version: 1 },
          $unset: { retiredAdmin: '' },
        }
      );
      continue;
    }
    if (existing && existing.role !== account.role)
      throw Error('Choose a different administrator email.');
    if (!existing)
      await makeUser(store, account, account.role).catch((e) => {
        if (e.code !== 11000) throw e;
      });
    else if (account.role === 'admin' && !(await bcrypt.compare(account.password, existing.hash)))
      await store.users.updateOne(
        { _id: existing._id },
        { $set: { hash: await bcrypt.hash(account.password, 10) }, $inc: { version: 1 } }
      );
  }
}

export function simulatorInterval(raw = 4500) {
  const ms = Number(raw);
  if (!Number.isInteger(ms) || ms < 1 || ms > 2147483647)
    throw Error('SIM_INTERVAL_MS must be a positive integer within the Node timer range.');
  return ms;
}
export async function start({
  store,
  secret,
  ai = null,
  admin = null,
  redisUrl,
  vapid = null,
  port = 0,
  host = '127.0.0.1',
  auto = false,
  intervalMs,
  demo = true,
  minimum = 15,
  sendMail = null,
  proxyHops = 0,
}) {
  const period = simulatorInterval(intervalMs);
  if (!secret || secret.length < 32) throw Error('JWT_SECRET must contain at least 32 characters.');
  if (!Number.isInteger(minimum) || minimum < 8 || minimum > 72)
    throw Error('PASSWORD_MIN must be 8 to 72');
  if (!Number.isInteger(proxyHops) || proxyHops < 0 || proxyHops > 8)
    throw Error('Invalid TRUST_PROXY_HOPS');
  await seed(store, admin, demo);
  const app = express(),
    server = createServer(app),
    bus = await hub(server, store, redisUrl);
  app.disable('x-powered-by');
  if (proxyHops) app.set('trust proxy', proxyHops);
  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: { 'connect-src': ["'self'", 'ws:', 'wss:'], 'upgrade-insecure-requests': null },
      },
      strictTransportSecurity: host === '127.0.0.1' ? false : undefined,
    })
  );
  app.use(express.json({ limit: '12kb' }));
  app.use('/api', (_req, res, next) => {
    res.set('Cache-Control', 'no-store');
    next();
  });
  const background = new Set();
  function later(fn) {
    const task = Promise.resolve()
      .then(fn)
      .catch(() => console.warn('Background task unavailable. Using stored data.'))
      .finally(() => background.delete(task));
    background.add(task);
  }
  const jobs = workers(store, ai, bus, later);
  let tail = Promise.resolve();
  function tick(outcome = draw(), { forceAI = false, lease } = {}) {
    const task = tail.then(async () => {
      const liveAI = ai && (forceAI || bus.hasViewers()) ? ai : null;
      const result = await store.deliver(outcome, { lease, period, queue: !!liveAI });
      if (!result) return null;
      const { value, event } = result;
      bus.emit(event, value);
      if (event.overEnded)
        later(async () => {
          bus.emit({
            type: 'leaderboard',
            cycleId: value.cycleId,
            leaderboard: await store.leaderboard(value.cycleId),
          });
        });
      if (liveAI) later(() => jobs.run(event.seq));
      if (event.inningsEnded)
        later(async () => {
          const report = {
            cycleId: value.cycleId,
            innings: value.innings,
            ...(await highlights(value.frame, liveAI)),
          };
          await store.reports.insertOne({ ...report });
          bus.emit({ type: 'highlights', report });
        });
      if (event.isWicket) later(() => notify(store, event, vapid));
      return event;
    });
    tail = task.catch(() => {});
    return task;
  }
  const sign = (user) => ({
    user: publicUser(user),
    token: jwt.sign({ sub: user._id, v: user.version ?? 0 }, secret, {
      algorithm: 'HS256',
      expiresIn: '12h',
    }),
  });
  async function auth(req, res, next) {
    const token = req.get('authorization')?.match(/^Bearer (\S+)$/i)?.[1];
    let id, version;
    try {
      const claims = jwt.verify(token, secret, { algorithms: ['HS256'] });
      id = claims.sub;
      version = claims.v ?? 0;
      if (typeof id !== 'string') throw Error();
    } catch {
      throw new Fault(401, 'Please sign in.');
    }
    const user = await store.users.findOne({ _id: id });
    if (!user || (user.version ?? 0) !== version || (!demo && user.email === 'fan@example.com'))
      throw new Fault(401, 'Please sign in.');
    req.user = publicUser(user);
    next();
  }
  verification(app, store, auth, secret, sendMail);
  app.get('/api/diagnostics', auth, async (req, res) => {
    if (req.user.role !== 'admin') throw new Fault(403, 'Administrator access required.');
    res.json({
      ai: ai?.stats ?? null,
      workers: jobs.active(),
      queued: await store.jobs.countDocuments({ expires: { $gt: new Date() }, attempts: { $lt: 3 } }),
    });
  });
  app.get('/api/ready', async (req, res) => {
    const row = await store.db
      .collection('matches')
      .findOne({ _id: 'demo' }, { projection: { lastAt: 1 } });
    const ageMs = row?.lastAt ? Date.now() - row.lastAt.getTime() : null;
    const ready = ageMs !== null && ageMs < Math.max(period * 3, 5000);
    res.status(ready ? 200 : 503).json({ ready, ageMs });
  });
  app.get('/api/health', async (req, res) => {
    await store.db.command({ ping: 1 });
    res.json({ status: 'ok' });
  });
  app.post('/api/auth/signup', async (req, res) => {
    const data = signup.parse(req.body);
    validatePassword(data.password, minimum);
    if (!demo && data.email === 'fan@example.com') throw new Fault(409, 'Reserved demo account.');
    await store.consume('auth:' + req.ip, 60, 60000);
    res.status(201).json(sign(await makeUser(store, data)));
  });
  const dummy = await bcrypt.hash(randomUUID(), 10);
  app.post('/api/auth/login', async (req, res) => {
    const data = credentials.parse(req.body);
    await store.consume('auth:' + req.ip, 60, 60000);
    const account = createHash('sha256').update(data.email).digest('hex');
    await store.consume('login:' + account, 15, 60000);
    const u = await store.users.findOne({ email: data.email });
    const valid = await bcrypt.compare(data.password, u?.hash || dummy);
    if (!valid || !u || (!demo && u.email === 'fan@example.com')) {
      const count = await store.consume('failed:' + account, 8, 60000);
      await new Promise((resolve) => setTimeout(resolve, Math.min(count * 100, 800)));
      throw new Fault(401, 'Email or password incorrect.');
    }
    res.json(sign(u));
  });
  app.get('/api/matches', async (req, res) => {
    const { value: s, lastAt } = await store.db.collection('matches').findOne({ _id: 'demo' });
    const status =
      lastAt && Date.now() - lastAt.getTime() >= Math.max(period * 3, 5000) ? 'stalled' : 'live';
    res.json({
      matches: [{ ...s, matchId: s.id, score: s.frame, window: nextWindow(s), status }],
    });
  });
  const m = express.Router({ mergeParams: true });
  app.use(
    '/api/matches/:id',
    (req, res, next) => {
      if (req.params.id !== 'demo') throw new Fault(404, 'Match not found.');
      next();
    },
    m
  );
  m.get('/snapshot', async (req, res) => {
    const state = await store.current();
    const [recent, messages, leaderboard, reports] = await Promise.all([
      store.balls
        .find(
          { matchId: 'demo', cycleId: state.cycleId, seq: { $lte: state.seq } },
          { projection: pickFields }
        )
        .sort({ seq: -1 })
        .limit(100)
        .toArray(),
      store.chat
        .find({ matchId: 'demo' }, { projection: pickFields })
        .sort({ at: -1 })
        .limit(40)
        .toArray(),
      store.leaderboard(state.cycleId),
      store.reports.find({ cycleId: state.cycleId }, { projection: pickFields }).toArray(),
    ]);
    res.json({
      state,
      recent,
      messages: messages.reverse(),
      leaderboard,
      reports,
      window: nextWindow(state),
      demo,
      minimum,
      provider: ai?.id || null,
      pushKey: vapid?.publicKey || null,
    });
  });
  let readers = 0;
  m.get('/balls', async (req, res) => {
    if (readers >= 32) throw new Fault(503, 'Replay busy. Try again shortly.');
    await store.consume('history:' + req.ip, 120, 60000);
    readers++;
    res.once('close', () => readers--);
    const from = sequence(req.query.since);
    if (from === null) throw new Fault(400, 'Invalid sequence.');
    const value = await store.current();
    res.type('json').write('{"balls":[');
    let first = true;
    for await (const ball of store.history(from, value.seq)) {
      if (res.destroyed) return;
      if (!res.write((first ? '' : ',') + JSON.stringify(ball))) {
        await new Promise((resolve) => {
          function ready() {
            res.off('drain', ready);
            res.off('close', ready);
            resolve();
          }
          res.once('drain', ready);
          res.once('close', ready);
        });
      }
      first = false;
    }
    res.end(']}');
  });
  m.get('/leaderboard', async (req, res) => {
    const { cycleId } = await store.current();
    res.json({ cycleId, leaderboard: await store.leaderboard(cycleId) });
  });
  m.post('/predictions', auth, async (req, res) => {
    const p = prediction.parse(req.body);
    await store.consume('pick:' + req.user.id, 20, 10000);
    res.status(201).json({ prediction: await store.predict(req.user, p) });
  });
  m.get('/predictions', auth, async (req, res) => {
    const { cycleId } = await store.current();
    const predictions = await store.picks
      .find(
        { matchId: 'demo', userId: req.user.id, cycleId: { $gte: cycleId - 1 } },
        { projection: pickFields }
      )
      .sort({ at: -1 })
      .limit(42)
      .toArray();
    res.json({ predictions });
  });
  m.post('/chat', auth, async (req, res) => {
    const { text } = chat.parse({
      text:
        typeof req.body?.text === 'string'
          ? req.body.text.normalize('NFKC').replace(/\p{Cf}/gu, '')
          : null,
    });
    if (!(await bus.chatLimit(req.user.id)))
      throw new Fault(429, 'Too many requests. Try again shortly.');
    await store.consume('chat:' + req.user.id, 5, 10000);
    let allowed;
    try {
      allowed = await moderate(text, ai);
    } catch (err) {
  console.error('Moderation error:', err);
  throw new Fault(503, 'Moderation unavailable. Message was not sent.');
}
    if (!allowed) throw new Fault(422, 'Keep the conversation respectful.');
    const message = {
      id: randomUUID(),
      matchId: 'demo',
      name: req.user.name,
      userId: req.user.id,
      text,
      at: Date.now(),
    };
    await store.chat.insertOne({ ...message });
    bus.emit({ type: 'chat', message });
    res.status(201).json({ message });
  });
  m.post('/ask', auth, async (req, res) => {
    const { question: q } = question.parse(req.body);
    await store.consume('ask:' + req.user.id, 12, 30000);
    res.json(await ask(await store.current(), q, ai));
  });
  m.post('/simulate', auth, async (req, res) => {
    if (req.user.role !== 'admin') throw new Fault(403, 'Administrator access required.');
    await store.consume('simulate:' + req.user.id, 10, 10000);
    const { outcome } = simulation.parse(req.body || {});
    res.json({ ball: await tick(outcome, { forceAI: true }) });
  });
  m.post('/notifications', auth, async (req, res) => {
    if (!vapid) throw new Fault(503, 'Notifications disabled.');
    const data = subscription.parse(req.body);
    await store.consume('push:' + req.user.id, 5, 60000);
    await store.subscriptions.updateOne(
      { endpoint: data.endpoint },
      { $set: { ...data, userId: req.user.id } },
      { upsert: true }
    );
    res.status(201).json({ ok: true });
  });
  m.delete('/notifications', auth, async (req, res) => {
    await store.subscriptions.deleteOne({
      endpoint: z.string().parse(req.body?.endpoint),
      userId: req.user.id,
    });
    res.json({ ok: true });
  });
  app.use('/api', (req, res) => res.status(404).json({ error: 'Unknown route.' }));
  app.use(
    '/assets',
    express.static(resolve('client/dist/assets'), { maxAge: '1y', immutable: true, dotfiles: 'deny' })
  );
  app.use(express.static(resolve('client/dist'), { dotfiles: 'deny' }));
  app.use((err, req, res, next) => {
    if (res.headersSent) return res.destroy();
    if (err instanceof Fault) return res.status(err.status).json({ error: err.message });
    if (err instanceof z.ZodError || err.status === 400)
      return res.status(400).json({ error: 'Check your input and try again.' });
    if (err.status === 413) return res.status(413).json({ error: 'Request too large.' });
    if (err.code === 11000)
      return res.status(409).json({ error: 'That email or prediction already exists.' });
    console.error('Request error', err.name, err.code || '');
    res.status(500).json({ error: 'Something went wrong. Please retry.' });
  });
  try {
    server.listen(port, host, 1024);
    await once(server, 'listening');
  } catch (error) {
    jobs.stop();
    await bus.close();
    throw error;
  }
  let ticking = false,
    stopping = false;
  const owner = randomUUID();
  let interval;
  async function schedule() {
    if (stopping || ticking) return;
    ticking = true;
    let delay = Math.min(500, period);
    try {
      const lease = await store.acquire(owner, period);
      if (lease && !stopping) {
        const ball = await tick(draw(), { lease });
        if (ball) delay = Math.max(1, period - (Date.now() - ball.at) + 5);
      }
    } catch {
      console.error(JSON.stringify({ event: 'simulator_retry' }));
    } finally {
      ticking = false;
      if (!stopping) interval = setTimeout(schedule, delay);
    }
  }
  if (auto) interval = setTimeout(schedule, period);
  return {
    server,
    owner,
    tick,
    url: 'http://127.0.0.1:' + server.address().port,
    async close() {
      jobs.stop();
      stopping = true;
      clearTimeout(interval);
      const stopped = new Promise((resolve) => server.close(resolve));
      await bus.close();
      server.closeAllConnections();
      await stopped;
      await tail;
      if (auto) await store.release(owner);
      await Promise.allSettled([...background]);
    },
  };
}
