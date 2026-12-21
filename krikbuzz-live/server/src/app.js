import { createServer } from 'node:http';
import { once } from 'node:events';
import { resolve } from 'node:path';
import { randomUUID } from 'node:crypto';
import express from 'express';
import helmet from 'helmet';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { z } from 'zod';
import { Fault } from './database.js';
import { hub, sequence } from './hub.js';
import { buckets, draw, nextWindow, outcomes } from './engine.js';
import { commentary, ask, moderate, highlights } from './ai/match.js';
import { notify, subscription } from './push.js';

const password = z
  .string()
  .min(8)
  .refine((x) => Buffer.byteLength(x) <= 72);
const credentials = z.object({ email: z.string().trim().max(254).email().toLowerCase(), password });
const signup = credentials.extend({ name: z.string().trim().min(1).max(40) });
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
export async function seed(store, admin) {
  const list = [{ email: 'fan@example.com', password: 'DemoFan!2026', name: 'Demo Fan', role: 'fan' }];
  if (admin) list.push({ ...credentials.parse(admin), name: 'Match admin', role: 'admin' });
  for (const account of list) {
    const existing = await store.users.findOne({ email: account.email });
    if (existing && existing.role !== account.role)
      throw Error('Choose a different administrator email.');
    if (!existing)
      await makeUser(store, account, account.role).catch((e) => {
        if (e.code !== 11000) throw e;
      });
    else if (account.role === 'admin' && !(await bcrypt.compare(account.password, existing.hash)))
      await store.users.updateOne(
        { _id: existing._id },
        { $set: { hash: await bcrypt.hash(account.password, 10) } }
      );
  }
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
}) {
  if (!secret || secret.length < 32) throw Error('JWT_SECRET must contain at least 32 characters.');
  await seed(store, admin);
  const app = express(),
    server = createServer(app),
    bus = await hub(server, store, redisUrl);
  app.disable('x-powered-by');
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
  let tail = Promise.resolve();
  function tick(outcome = draw()) {
    const task = tail.then(async () => {
      const { value, event } = await store.deliver(outcome);
      bus.emit(event, value);
      if (event.overEnded)
        later(async () => {
          bus.emit({
            type: 'leaderboard',
            cycleId: value.cycleId,
            leaderboard: await store.leaderboard(value.cycleId),
          });
        });
      if (ai)
        later(async () => {
          const line = await commentary(event, ai);
          await store.balls.updateOne(
            { matchId: 'demo', seq: event.seq },
            { $set: { commentary: line, source: 'ai' } }
          );
          bus.emit({ type: 'commentary', seq: event.seq, commentary: line, source: 'ai' });
        });
      if (event.inningsEnded)
        later(async () => {
          const report = {
            cycleId: value.cycleId,
            innings: value.innings,
            ...(await highlights(value.frame, ai)),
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
    token: jwt.sign({ sub: user._id }, secret, { algorithm: 'HS256', expiresIn: '12h' }),
  });
  async function auth(req, res, next) {
    const token = req.get('authorization')?.match(/^Bearer (\S+)$/i)?.[1];
    let id;
    try {
      id = jwt.verify(token, secret, { algorithms: ['HS256'] }).sub;
    } catch {
      throw new Fault(401, 'Please sign in.');
    }
    const user = await store.users.findOne({ _id: id });
    if (!user) throw new Fault(401, 'Please sign in.');
    req.user = publicUser(user);
    next();
  }
  app.get('/api/health', async (req, res) => {
    await store.db.command({ ping: 1 });
    res.json({ status: 'ok' });
  });
  app.post('/api/auth/signup', async (req, res) => {
    const data = signup.parse(req.body);
    await store.consume('auth:' + req.ip, 60, 60000);
    res.status(201).json(sign(await makeUser(store, data)));
  });
  const dummy = await bcrypt.hash(randomUUID(), 10);
  app.post('/api/auth/login', async (req, res) => {
    const data = credentials.parse(req.body);
    await store.consume('auth:' + req.ip, 60, 60000);
    const u = await store.users.findOne({ email: data.email });
    const valid = await bcrypt.compare(data.password, u?.hash || dummy);
    if (!valid || !u) throw new Fault(401, 'Email or password incorrect.');
    res.json(sign(u));
  });
  app.get('/api/matches', async (req, res) => {
    const s = await store.current();
    res.json({
      matches: [{ ...s, matchId: s.id, score: s.frame, window: nextWindow(s), status: 'live' }],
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
      provider: ai?.id || null,
      pushKey: vapid?.publicKey || null,
    });
  });
  m.get('/balls', async (req, res) => {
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
    const { text } = chat.parse(req.body);
    await store.consume('chat:' + req.user.id, 5, 10000);
    let allowed;
    try {
      allowed = await moderate(text, ai);
    } catch {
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
    res.json({ ball: await tick(outcome) });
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
  server.listen(port, host);
  await once(server, 'listening');
  let ticking = false;
  const interval =
    auto &&
    setInterval(async () => {
      if (ticking) return;
      ticking = true;
      try {
        await tick();
      } catch {
        console.error('Simulator could not persist this delivery. Retrying on the next tick.');
      } finally {
        ticking = false;
      }
    }, 2500);
  return {
    server,
    tick,
    url: 'http://127.0.0.1:' + server.address().port,
    async close() {
      clearInterval(interval);
      const stopped = new Promise((resolve) => server.close(resolve));
      await bus.close();
      server.closeAllConnections();
      await stopped;
      await tail;
      await Promise.allSettled([...background]);
    },
  };
}
