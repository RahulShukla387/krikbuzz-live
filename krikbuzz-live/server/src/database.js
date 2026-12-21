import { MongoClient } from 'mongodb';
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { fresh, advance, bucketFor, pointsFor, buckets, nextWindow, permits } from './engine.js';
import { basicLine } from './ai/match.js';

export class Fault extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}
export async function localMongo(test = false) {
  const { MongoMemoryReplSet } = await import('mongodb-memory-server-core');
  const dbPath = resolve('.local/mongo');
  if (!test) mkdirSync(dbPath, { recursive: true });
  // Keep the binary cache outside node_modules so npm ci preserves it during updates.
  const cacheDir = resolve('.local/binaries');
  mkdirSync(cacheDir, { recursive: true });
  const args = process.platform === 'win32' ? [] : ['--nounixsocket'];
  const repl = await MongoMemoryReplSet.create({
    binary: {
      downloadDir: process.env.MONGOMS_DOWNLOAD_DIR || cacheDir,
      version: process.env.MONGOMS_VERSION || '7.0.50',
    },
    replSet: { count: 1, storageEngine: 'wiredTiger', args },
    instanceOpts: test ? [] : [{ dbPath, port: 27181 }],
  });
  return { uri: repl.getUri('krikbuzz'), stop: () => repl.stop({ doCleanup: test, force: false }) };
}
export async function openDatabase(uri) {
  const client = await MongoClient.connect(uri, { serverSelectionTimeoutMS: 8000 });
  const db = client.db();
  const { setName, msg } = await db.admin().command({ hello: 1 });
  if (!setName && msg !== 'isdbgrid') {
    await client.close();
    throw Error('A MongoDB replica set is required for transactions.');
  }
  const state = db.collection('matches'),
    balls = db.collection('balls'),
    picks = db.collection('predictions');
  const users = db.collection('users'),
    chat = db.collection('chat'),
    reports = db.collection('highlights');
  const limits = db.collection('limits'),
    subscriptions = db.collection('subscriptions');
  await Promise.all([
    users.createIndex({ email: 1 }, { unique: true }),
    balls.createIndex({ matchId: 1, seq: 1 }, { unique: true }),
    picks.createIndex({ matchId: 1, cycleId: 1, innings: 1, over: 1, userId: 1 }, { unique: true }),
    chat.createIndex({ matchId: 1, at: -1 }),
    reports.createIndex({ cycleId: 1, innings: 1 }, { unique: true }),
    limits.createIndex({ expires: 1 }, { expireAfterSeconds: 0 }),
    subscriptions.createIndex({ endpoint: 1 }, { unique: true }),
    state.updateOne({ _id: 'demo' }, { $setOnInsert: { value: fresh() } }, { upsert: true }),
  ]);
  const transaction = (fn) =>
    client.withSession((session) =>
      session.withTransaction(() => fn(session), {
        readConcern: { level: 'snapshot' },
        writeConcern: { w: 'majority' },
        maxCommitTimeMS: 4000,
      })
    );
  const current = async (session) => (await state.findOne({ _id: 'demo' }, { session })).value;
  const history = (seq, to = Number.MAX_SAFE_INTEGER) =>
    balls
      .find({ matchId: 'demo', seq: { $gt: seq, $lte: to } }, { projection: { _id: 0 } })
      .sort({ seq: 1 });
  async function deliver(outcome) {
    return transaction(async (session) => {
      const before = await current(session);
      const { state: value, event: e } = advance(before, outcome);
      await state.updateOne({ _id: 'demo' }, { $set: { value } }, { session });
      e.commentary = basicLine(e);
      e.source = 'scorecard';
      await balls.insertOne({ ...e }, { session });
      if (e.overEnded) {
        const { matchId, cycleId, innings, over, overRuns } = e;
        // Store the absolute outcome once. Standings are a sum, never a repeated increment.
        for (const bucket of buckets) {
          await picks.updateMany(
            { matchId, cycleId, innings, over, bucket, points: null },
            {
              $set: { points: pointsFor(bucket, overRuns), actual: bucketFor(overRuns), runs: overRuns },
            },
            { session }
          );
        }
      }
      return { value, event: e };
    });
  }
  async function predict(user, p) {
    return transaction(async (session) => {
      // Contend on the same document as the first delivery, including a wide.
      const row = await state.findOneAndUpdate(
        { _id: 'demo' },
        { $inc: { revision: 1 } },
        { session, returnDocument: 'after' }
      );
      const w = nextWindow(row.value);
      const choice = { cycleId: w.cycleId, ...p };
      if (!permits(row.value, choice))
        throw new Fault(409, 'That over is locked. Check the next window.');
      const pick = {
        matchId: 'demo',
        ...choice,
        userId: user.id,
        name: user.name,
        points: null,
        at: Date.now(),
      };
      await picks.insertOne({ ...pick }, { session });
      return pick;
    });
  }
  async function leaderboard(cycleId) {
    return picks
      .aggregate([
        { $match: { matchId: 'demo', cycleId, points: { $ne: null } } },
        {
          $group: {
            _id: '$userId',
            name: { $first: '$name' },
            points: { $sum: '$points' },
            played: { $sum: 1 },
          },
        },
        { $sort: { points: -1, played: 1, _id: 1 } },
        { $limit: 100 },
        { $project: { _id: 0, userId: '$_id', name: 1, points: 1, played: 1 } },
      ])
      .toArray();
  }
  // One atomic sliding window per user, shared by all HTTP instances.
  async function consume(key, n, ms, now = Date.now()) {
    const op = [
      {
        $set: {
          recent: {
            $filter: { input: { $ifNull: ['$times', []] }, as: 't', cond: { $gt: ['$$t', now - ms] } },
          },
        },
      },
      { $set: { allowed: { $lt: [{ $size: '$recent' }, n] }, expires: new Date(now + ms) } },
      { $set: { times: { $cond: ['$allowed', { $concatArrays: ['$recent', [now]] }, '$recent'] } } },
      { $unset: 'recent' },
    ];
    const update = () =>
      limits.findOneAndUpdate({ _id: key }, op, { upsert: true, returnDocument: 'after' });
    const r = await update().catch((err) => {
      if (err.code === 11000) return update();
      throw err;
    });
    if (!r.allowed) throw new Fault(429, 'Too many requests. Try again shortly.');
  }
  return {
    db,
    users,
    balls,
    picks,
    chat,
    reports,
    subscriptions,
    current,
    history,
    deliver,
    predict,
    leaderboard,
    consume,
    close: () => client.close(),
  };
}
