import { commentary } from './match.js';
import { randomUUID } from 'node:crypto';
// The delivery transaction enqueues one job per eligible sequence. Expired jobs retain the template.
export function workers(store, ai, bus, later) {
  let active = 0;
  async function run(seq) {
    if (!ai || active >= 4) return;
    active++;
    const claim = randomUUID();
    try {
      const job = await store.jobs.findOneAndUpdate(
        {
          ...(seq ? { _id: seq } : {}),
          next: { $lte: new Date() },
          expires: { $gt: new Date() },
          attempts: { $lt: 3 },
        },
        { $set: { claim, next: new Date(Date.now() + 30000) }, $inc: { attempts: 1 } },
        { sort: { next: 1 }, returnDocument: 'after' }
      );
      if (!job) return;
      const key = { _id: job._id, claim };
      const filter = { matchId: 'demo', seq: job._id, cycleId: job.cycleId, source: 'scorecard' };
      const ball = await store.balls.findOne(filter);
      if (ball) {
        try {
          const line = await commentary(ball, ai);
          const saved = await store.balls.updateOne(filter, {
            $set: { commentary: line, source: 'ai' },
          });
          if (saved.modifiedCount)
            bus.emit({
              type: 'commentary',
              seq: job._id,
              cycleId: job.cycleId,
              commentary: line,
              source: 'ai',
            });
        } catch {
          await store.jobs.updateOne(key, {
            $set: { next: new Date(Date.now() + 30000 * job.attempts) },
          });
          return;
        }
      }
      await store.jobs.deleteOne(key);
    } finally {
      active--;
    }
  }
  const timer =
    ai &&
    setInterval(() => {
      if (bus.hasViewers() && active < 4) later(() => run());
    }, 3000);
  return { run, stop: () => clearInterval(timer), active: () => active };
}
